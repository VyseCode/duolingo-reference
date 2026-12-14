import { connectDB } from "../db";
import { LessonProgress, User, UserAchievement } from "../models";
import { notFound } from "../errors";
import { ACHIEVEMENT_DEFS, evaluateAchievements, type AchievementStats } from "../grading";
import { publish } from "../events";

export interface AchievementView {
  id: string;
  title: string;
  description: string;
  rewardGems: number;
  unlocked: boolean;
  unlockedAt: string | null;
  progress: number;
  target: number;
}

export interface NewAchievement {
  id: string;
  title: string;
  rewardGems: number;
}

async function loadStats(userId: string): Promise<AchievementStats> {
  const u = await User.findById(userId)
    .select("lessonsCompleted streak xp gemsEarnedTotal perfectLessons")
    .lean();
  if (!u) throw notFound("User not found");
  const top = await LessonProgress.find({ userId }).select("crownLevel").lean();
  const maxCrownLevel = top.reduce((m, p) => Math.max(m, p.crownLevel ?? 0), 0);
  return {
    lessonsCompleted: u.lessonsCompleted,
    streak: u.streak,
    xp: u.xp,
    gemsEarnedTotal: u.gemsEarnedTotal ?? 0,
    perfectLessons: u.perfectLessons ?? 0,
    maxCrownLevel,
  };
}

/**
 * Evaluate lifetime achievements from authoritative counters and unlock any newly earned ones.
 * Each unlock is inserted once (unique {userId, achievementId} index) and awards its gem reward
 * exactly once. Returns the achievements unlocked by this call (for toasts/celebrations).
 */
export async function evaluateAndUnlockAchievements(userId: string): Promise<NewAchievement[]> {
  await connectDB();
  const stats = await loadStats(userId);
  const existing = await UserAchievement.find({ userId }).select("achievementId").lean();
  const already = new Set(existing.map((e) => e.achievementId));
  const due = evaluateAchievements(stats, already);
  const unlocked: NewAchievement[] = [];
  let rewardTotal = 0;
  for (const def of due) {
    try {
      await UserAchievement.create({ userId, achievementId: def.id, unlockedAt: new Date() });
    } catch (err) {
      // Duplicate key (11000): a concurrent evaluation already unlocked it — never double-award.
      if ((err as { code?: number })?.code === 11000) continue;
      throw err;
    }
    rewardTotal += def.rewardGems;
    unlocked.push({ id: def.id, title: def.title, rewardGems: def.rewardGems });
    publish({
      type: "achievement.unlocked", entity: "user", entityId: userId,
      occurredAt: new Date().toISOString(), payload: { achievementId: def.id },
    });
  }
  if (rewardTotal > 0) {
    await User.updateOne(
      { _id: userId },
      { $inc: { gems: rewardTotal, gemsEarnedTotal: rewardTotal } },
    );
  }
  return unlocked;
}

export async function getAchievements(userId: string): Promise<{ achievements: AchievementView[]; unlockedCount: number }> {
  await connectDB();
  // Backfill on read: seeded/existing users earn any already-satisfied badges here.
  await evaluateAndUnlockAchievements(userId);
  const stats = await loadStats(userId);
  const rows = await UserAchievement.find({ userId }).lean();
  const byId = new Map(rows.map((r) => [r.achievementId, r]));
  const achievements: AchievementView[] = ACHIEVEMENT_DEFS.map((d) => {
    const row = byId.get(d.id);
    return {
      id: d.id,
      title: d.title,
      description: d.description,
      rewardGems: d.rewardGems,
      unlocked: Boolean(row),
      unlockedAt: row ? new Date(row.unlockedAt).toISOString() : null,
      progress: Math.min(stats[d.metric], d.target),
      target: d.target,
    };
  });
  return { achievements, unlockedCount: achievements.filter((a) => a.unlocked).length };
}
