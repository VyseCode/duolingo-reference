import type { UserDoc } from "./models";
import { accuracyOf, leagueForXp, weekKeyOf } from "./grading";

export interface PublicUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  avatarColor: string;
  ownedOutfits: string[];
  activeCourseId: string | null;
  xp: number;
  weeklyXp: number;
  gems: number;
  hearts: number;
  streak: number;
  streakFreezes: number;
  lessonsCompleted: number;
  accuracy: number;
  dailyGoal: number;
  soundEnabled: boolean;
  league: string;
}

export function publicUser(u: UserDoc & { _id: unknown }): PublicUser {
  const wk = weekKeyOf(new Date());
  const weekly = u.weekKey === wk ? u.weeklyXp : 0;
  return {
    id: String(u._id),
    email: u.email,
    username: u.username,
    displayName: u.displayName,
    avatarColor: u.avatarColor,
    ownedOutfits: u.ownedOutfits ?? [],
    activeCourseId: u.activeCourseId ? String(u.activeCourseId) : null,
    xp: u.xp,
    weeklyXp: weekly,
    gems: u.gems,
    hearts: u.hearts,
    streak: u.streak,
    streakFreezes: u.streakFreezes,
    lessonsCompleted: u.lessonsCompleted,
    accuracy: accuracyOf(u.totalCorrect, u.totalAnswered),
    dailyGoal: u.dailyGoal,
    soundEnabled: u.soundEnabled,
    league: leagueForXp(weekly),
  };
}
