/** Pure domain logic: grading, XP, streaks, weeks, hearts refill. Unit-tested without DB. */

export type ExerciseType = "multiple-choice" | "fill-blank" | "matching" | "translate" | "listening";

export interface GradeableExercise {
  type: ExerciseType;
  correctAnswer: string;
  pairs?: { left: string; right: string }[];
}

export const XP_PER_CORRECT = 2;
export const COMPLETION_BONUS_LEARN = 5;
export const COMPLETION_BONUS_PRACTICE = 2;
export const PERFECT_BONUS = 3;
export const GEMS_PER_LESSON = 5;
export const MAX_HEARTS = 5;
export const HEART_REFILL_MS = 10 * 60 * 1000;

export function normalizeAnswer(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[.!?,;:¡¿"]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function gradeAnswer(ex: GradeableExercise, answer: string | string[]): boolean {
  if (ex.type === "matching") {
    if (!Array.isArray(answer) || !ex.pairs || ex.pairs.length === 0) return false;
    const expected = new Set(ex.pairs.map((p) => `${normalizeAnswer(p.left)}=${normalizeAnswer(p.right)}`));
    const given = new Set(answer.map((a) => {
      const [l, r] = a.split("=");
      return `${normalizeAnswer(l ?? "")}=${normalizeAnswer(r ?? "")}`;
    }));
    if (given.size !== expected.size) return false;
    for (const e of expected) if (!given.has(e)) return false;
    return true;
  }
  if (Array.isArray(answer)) return false;
  return normalizeAnswer(answer) === normalizeAnswer(ex.correctAnswer);
}

export function dayKeyOf(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(dayKey: string, n: number): string {
  const d = new Date(`${dayKey}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function weekKeyOf(d: Date): string {
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
  const fDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - fDayNum + 3);
  const week = 1 + Math.round((date.getTime() - firstThursday.getTime()) / (7 * 86400000));
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export type League = "Bronze" | "Silver" | "Gold";

export function leagueForXp(weeklyXp: number): League {
  if (weeklyXp >= 350) return "Gold";
  if (weeklyXp >= 150) return "Silver";
  return "Bronze";
}

export interface StreakInput { streak: number; lastDay: string; freezes: number }
export interface StreakResult { streak: number; freezes: number; incremented: boolean; usedFreeze: boolean }

export function computeStreak(input: StreakInput, today: string): StreakResult {
  const { streak, lastDay, freezes } = input;
  if (!lastDay) return { streak: 1, freezes, incremented: true, usedFreeze: false };
  if (lastDay === today) return { streak: Math.max(streak, 1), freezes, incremented: false, usedFreeze: false };
  if (lastDay === addDays(today, -1)) return { streak: streak + 1, freezes, incremented: true, usedFreeze: false };
  if (freezes > 0) return { streak: streak + 1, freezes: freezes - 1, incremented: true, usedFreeze: true };
  return { streak: 1, freezes, incremented: true, usedFreeze: false };
}

export function computeRefilledHearts(hearts: number, updatedAtMs: number, nowMs: number): { hearts: number; updatedAtMs: number } {
  if (hearts >= MAX_HEARTS) return { hearts: MAX_HEARTS, updatedAtMs: nowMs };
  const elapsed = nowMs - updatedAtMs;
  if (elapsed < HEART_REFILL_MS) return { hearts, updatedAtMs };
  const gained = Math.floor(elapsed / HEART_REFILL_MS);
  const next = Math.min(MAX_HEARTS, hearts + gained);
  return { hearts: next, updatedAtMs: next >= MAX_HEARTS ? nowMs : updatedAtMs + gained * HEART_REFILL_MS };
}

export function accuracyOf(correct: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((correct / total) * 100);
}

/** Lifetime achievements (issue #8): static defs + a pure evaluator over authoritative user counters. */
export interface AchievementStats {
  lessonsCompleted: number;
  streak: number;
  xp: number;
  gemsEarnedTotal: number;
  perfectLessons: number;
  maxCrownLevel: number;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  metric: keyof AchievementStats;
  target: number;
  rewardGems: number;
}

export const ACHIEVEMENT_DEFS: AchievementDef[] = [
  { id: "first-steps", title: "First Steps", description: "Complete your first lesson", metric: "lessonsCompleted", target: 1, rewardGems: 10 },
  { id: "bookworm", title: "Bookworm", description: "Complete 10 lessons", metric: "lessonsCompleted", target: 10, rewardGems: 10 },
  { id: "scholar", title: "Scholar", description: "Complete 50 lessons", metric: "lessonsCompleted", target: 50, rewardGems: 10 },
  { id: "on-fire", title: "On Fire", description: "Reach a 7-day streak", metric: "streak", target: 7, rewardGems: 10 },
  { id: "unstoppable", title: "Unstoppable", description: "Reach a 30-day streak", metric: "streak", target: 30, rewardGems: 10 },
  { id: "century", title: "Century", description: "Earn 1,000 total XP", metric: "xp", target: 1000, rewardGems: 10 },
  { id: "perfectionist", title: "Perfectionist", description: "Finish a lesson with no mistakes", metric: "perfectLessons", target: 1, rewardGems: 10 },
  { id: "crowned", title: "Crowned", description: "Reach crown level 5 on a lesson", metric: "maxCrownLevel", target: 5, rewardGems: 10 },
  { id: "rich", title: "Rich", description: "Earn 500 gems over your lifetime", metric: "gemsEarnedTotal", target: 500, rewardGems: 10 },
];

/** Pure: which not-yet-unlocked achievements do these stats satisfy? Boundary is inclusive (>= target). */
export function evaluateAchievements(stats: AchievementStats, alreadyUnlocked: ReadonlySet<string>): AchievementDef[] {
  return ACHIEVEMENT_DEFS.filter((d) => !alreadyUnlocked.has(d.id) && stats[d.metric] >= d.target);
}
