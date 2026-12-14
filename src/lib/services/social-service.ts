import { connectDB } from "../db";
import { User } from "../models";
import { badRequest, conflict, notFound } from "../errors";
import { leagueForXp, weekKeyOf } from "../grading";
import { FREE_AVATAR_COLORS } from "../schemas";
import { publish } from "../events";
import { evaluateAndUnlockAchievements, type NewAchievement } from "./achievement-service";

export interface LeaderboardEntry {
  rank: number; userId: string; displayName: string; username: string;
  avatarColor: string; weeklyXp: number; xp: number; streak: number; league: string; isYou: boolean;
}

export async function getLeaderboard(userId: string, limit = 15): Promise<{ entries: LeaderboardEntry[]; league: string; yourRank: number | null }> {
  await connectDB();
  const wk = weekKeyOf(new Date());
  const users = await User.find({}).select("displayName username avatarColor weeklyXp weekKey xp streak").lean();
  const rows = users.map((u) => ({
    userId: String(u._id), displayName: u.displayName, username: u.username, avatarColor: u.avatarColor,
    weeklyXp: u.weekKey === wk ? u.weeklyXp : 0, xp: u.xp, streak: u.streak,
  }));
  rows.sort((a, b) => b.weeklyXp - a.weeklyXp || b.xp - a.xp);
  const yourIdx = rows.findIndex((r) => r.userId === userId);
  const entries: LeaderboardEntry[] = rows.slice(0, limit).map((r, i) => ({
    rank: i + 1, ...r, league: leagueForXp(r.weeklyXp), isYou: r.userId === userId,
  }));
  if (yourIdx >= limit && yourIdx >= 0) {
    const me = rows[yourIdx];
    entries.push({ rank: yourIdx + 1, ...me, league: leagueForXp(me.weeklyXp), isYou: true });
  }
  const me = rows[yourIdx];
  return { entries, league: me ? leagueForXp(me.weeklyXp) : "Bronze", yourRank: yourIdx >= 0 ? yourIdx + 1 : null };
}

export interface QuestView {
  id: string; title: string; target: number; progress: number; rewardGems: number; claimed: boolean; claimable: boolean;
}

export const QUEST_DEFS = [
  { id: "daily-10", title: "Earn 10 XP today", target: 10, rewardGems: 10 },
  { id: "daily-30", title: "Earn 30 XP today", target: 30, rewardGems: 25 },
  { id: "daily-50", title: "Earn 50 XP today", target: 50, rewardGems: 50 },
] as const;

export async function getQuests(userId: string): Promise<QuestView[]> {
  await connectDB();
  const u = await User.findById(userId).select("weeklyXp weekKey questClaims").lean();
  if (!u) throw notFound("User not found");
  const wk = weekKeyOf(new Date());
  const progress = u.weekKey === wk ? u.weeklyXp : 0;
  const rawClaims = (u.questClaims as unknown as Record<string, string> | Map<string, string> | undefined) ?? {};
  const claims: Record<string, string> = rawClaims instanceof Map ? Object.fromEntries(rawClaims) : { ...rawClaims };
  const today = new Date().toISOString().slice(0, 10);
  return QUEST_DEFS.map((q) => {
    const claimed = claims[q.id] === today;
    return { id: q.id, title: q.title, target: q.target, progress: Math.min(progress, q.target), rewardGems: q.rewardGems, claimed, claimable: !claimed && progress >= q.target };
  });
}

export async function claimQuest(userId: string, questId: string): Promise<{ gems: number; rewardGems: number; newAchievements: NewAchievement[] }> {
  await connectDB();
  const def = QUEST_DEFS.find((q) => q.id === questId);
  if (!def) throw notFound("Quest not found");
  const u = await User.findById(userId).lean();
  if (!u) throw notFound("User not found");
  const wk = weekKeyOf(new Date());
  const progress = u.weekKey === wk ? u.weeklyXp : 0;
  if (progress < def.target) throw badRequest("Quest goal not reached yet");
  const today = new Date().toISOString().slice(0, 10);
  const claims = new Map<string, string>(Object.entries((u.questClaims as unknown as Record<string, string>) ?? {}));
  if (claims.get(questId) === today) throw conflict("Quest reward already claimed today");
  claims.set(questId, today);
  await User.updateOne(
    { _id: userId },
    { $set: { questClaims: Object.fromEntries(claims) }, $inc: { gems: def.rewardGems, gemsEarnedTotal: def.rewardGems } },
  );
  publish({ type: "quest.claimed", entity: "user", entityId: userId, occurredAt: new Date().toISOString(), payload: { questId } });
  // Lifetime achievements (issue #8): quest gems count toward the lifetime "Rich" counter.
  const newAchievements = await evaluateAndUnlockAchievements(userId);
  const fresh = await User.findById(userId).select("gems").lean();
  return { gems: fresh?.gems ?? u.gems + def.rewardGems, rewardGems: def.rewardGems, newAchievements };
}

export interface ShopItem { id: string; name: string; description: string; priceGems: number; kind: string; owned: boolean }

export const SHOP_ITEMS: { id: string; name: string; description: string; priceGems: number; kind: string; color?: string }[] = [
  { id: "heart-refill", name: "Full Heart Refill", description: "Restore all 5 hearts instantly.", priceGems: 350, kind: "hearts" },
  { id: "streak-freeze", name: "Streak Freeze", description: "Protects your streak for one missed day.", priceGems: 200, kind: "freeze" },
  { id: "outfit-coral", name: "Coral Outfit", description: "Coral avatar color.", priceGems: 150, kind: "outfit", color: "#ff4b4b" },
  { id: "outfit-gold", name: "Golden Outfit", description: "Golden avatar color.", priceGems: 300, kind: "outfit", color: "#ffc800" },
  { id: "outfit-teal", name: "Teal Outfit", description: "Teal avatar color.", priceGems: 150, kind: "outfit", color: "#14b8a6" },
  { id: "outfit-pink", name: "Pink Outfit", description: "Pink avatar color.", priceGems: 150, kind: "outfit", color: "#f472b6" },
];

export async function getShop(userId: string): Promise<{ items: ShopItem[]; gems: number }> {
  await connectDB();
  const u = await User.findById(userId).select("gems ownedOutfits avatarColor").lean();
  if (!u) throw notFound("User not found");
  const owned = new Set(u.ownedOutfits ?? []);
  return {
    gems: u.gems,
    items: SHOP_ITEMS.map((i) => ({ id: i.id, name: i.name, description: i.description, priceGems: i.priceGems, kind: i.kind, owned: owned.has(i.id) })),
  };
}

export async function buyItem(userId: string, itemId: string): Promise<{ gems: number; hearts: number; streakFreezes: number; avatarColor: string; itemId: string }> {
  await connectDB();
  const item = SHOP_ITEMS.find((i) => i.id === itemId);
  if (!item) throw notFound("Shop item not found");
  const u = await User.findById(userId).lean();
  if (!u) throw notFound("User not found");
  if ((u.ownedOutfits ?? []).includes(itemId)) throw conflict("Item already owned");
  if (u.gems < item.priceGems) throw badRequest("Not enough gems");
  const gems = u.gems - item.priceGems;
  let hearts = u.hearts;
  let freezes = u.streakFreezes;
  let avatarColor = u.avatarColor;
  const set: Record<string, unknown> = { gems };
  if (item.kind === "hearts") { hearts = 5; set.hearts = 5; set.heartsUpdatedAt = new Date(); }
  if (item.kind === "freeze") { freezes = u.streakFreezes + 1; set.streakFreezes = freezes; }
  if (item.kind === "outfit" && item.color) {
    avatarColor = item.color;
    set.avatarColor = item.color;
    set.ownedOutfits = [...(u.ownedOutfits ?? []), itemId];
  }
  await User.updateOne({ _id: userId }, { $set: set });
  publish({ type: "shop.purchase", entity: "user", entityId: userId, occurredAt: new Date().toISOString(), payload: { itemId } });
  return { gems, hearts, streakFreezes: freezes, avatarColor, itemId };
}

export async function updateProfile(userId: string, patch: { displayName?: string; avatarColor?: string }) {
  await connectDB();
  const u = await User.findById(userId).lean();
  if (!u) throw notFound("User not found");
  const set: Record<string, unknown> = {};
  if (patch.displayName !== undefined) set.displayName = patch.displayName;
  if (patch.avatarColor !== undefined) {
    const ownedColors = SHOP_ITEMS.filter((i) => i.kind === "outfit").map((i) => i.color);
    const ownedIds = new Set(u.ownedOutfits ?? []);
    const allowed = FREE_AVATAR_COLORS.includes(patch.avatarColor)
      || SHOP_ITEMS.some((i) => i.color === patch.avatarColor && ownedIds.has(i.id))
      || ownedColors.includes(patch.avatarColor) && u.avatarColor === patch.avatarColor;
    if (!allowed) throw badRequest("Avatar color is locked. Buy the matching outfit in the Shop.");
    set.avatarColor = patch.avatarColor;
  }
  await User.updateOne({ _id: userId }, { $set: set });
  return { ...patch };
}

export async function updateSettings(userId: string, patch: { dailyGoal?: number; soundEnabled?: boolean; courseId?: string }) {
  await connectDB();
  const set: Record<string, unknown> = {};
  if (patch.dailyGoal !== undefined) set.dailyGoal = patch.dailyGoal;
  if (patch.soundEnabled !== undefined) set.soundEnabled = patch.soundEnabled;
  if (patch.courseId !== undefined) {
    const { Course } = await import("../models");
    const c = await Course.findById(patch.courseId).select("_id").lean();
    if (!c) throw notFound("Course not found");
    set.activeCourseId = patch.courseId;
  }
  await User.updateOne({ _id: userId }, { $set: set });
  return { ...patch };
}
