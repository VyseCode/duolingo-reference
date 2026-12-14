export interface ApiUser {
  id: string; email: string; username: string; displayName: string; avatarColor: string;
  ownedOutfits: string[]; activeCourseId: string | null; xp: number; weeklyXp: number;
  gems: number; hearts: number; streak: number; streakFreezes: number;
  lessonsCompleted: number; accuracy: number; dailyGoal: number; soundEnabled: boolean; league: string;
}

export interface Course { id: string; slug: string; name: string; nativeName: string; flagBadge: string; flagColor: string; description: string; learners: number; unitCount: number; lessonCount: number }
export interface PathLesson { id: string; title: string; order: number; state: "completed" | "current" | "locked"; crownLevel: number }
export interface PathUnit { id: string; title: string; guideText: string; color: string; order: number; lessons: PathLesson[] }
export interface PathData { course: Course; units: PathUnit[]; completedCount: number; totalLessons: number }
export interface PublicExercise { id: string; type: string; prompt: string; promptTranslation: string; options: string[]; pairs: { left: string; right: string }[]; transcript: string; order: number }
export interface StartData { attemptId: string; lessonId: string; lessonTitle: string; mode: string; exercises: PublicExercise[]; currentIndex: number; correctCount: number; answeredCount: number; xpEarned: number; resumed: boolean }
export interface AnswerData { correct: boolean; correctAnswer: string; xpEarned: number; hearts: number; currentIndex: number; totalExercises: number; finished: boolean; completion?: { xpEarned: number; accuracy: number; correctCount: number; total: number; mistakes: number; durationSec: number; gemsEarned: number; streak: number; crownLevel: number; newAchievements?: { id: string; title: string; rewardGems: number }[] } }
export interface Achievement { id: string; title: string; description: string; rewardGems: number; unlocked: boolean; unlockedAt: string | null; progress: number; target: number }
export interface LeaderboardEntry { rank: number; userId: string; displayName: string; username: string; avatarColor: string; weeklyXp: number; xp: number; streak: number; league: string; isYou: boolean }
export interface Quest { id: string; title: string; target: number; progress: number; rewardGems: number; claimed: boolean; claimable: boolean }
export interface ShopItem { id: string; name: string; description: string; priceGems: number; kind: string; owned: boolean }

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  const body = (await res.json().catch(() => ({}))) as { ok?: boolean; data?: T; error?: { message?: string } };
  if (!res.ok || body.ok === false) {
    throw new Error(body.error?.message ?? `Request failed (${res.status})`);
  }
  return body.data as T;
}

export const apiGet = <T>(path: string) => api<T>(path);
export const apiPost = <T>(path: string, payload?: unknown) =>
  api<T>(path, { method: "POST", body: JSON.stringify(payload ?? {}) });
export const apiPatch = <T>(path: string, payload: unknown) =>
  api<T>(path, { method: "PATCH", body: JSON.stringify(payload) });
