import { test } from "node:test";
import assert from "node:assert/strict";
import { gradeAnswer, normalizeAnswer, computeStreak, weekKeyOf, leagueForXp, computeRefilledHearts, accuracyOf, dayKeyOf, addDays, ACHIEVEMENT_DEFS, evaluateAchievements, type AchievementStats } from "../src/lib/grading";
import { registerSchema, loginSchema, profilePatchSchema, settingsPatchSchema, answerSchema } from "../src/lib/schemas";
import { clampLimit, escapeRegex } from "../src/lib/pagination";

test("normalizeAnswer strips accents, case, punctuation", () => {
  assert.equal(normalizeAnswer("  ¡Hola!  "), "hola");
  assert.equal(normalizeAnswer("Buenos DÍAS."), "buenos dias");
  assert.equal(normalizeAnswer("Café"), "cafe");
});

test("gradeAnswer multiple-choice", () => {
  const ex = { type: "multiple-choice" as const, correctAnswer: "Hola" };
  assert.equal(gradeAnswer(ex, "hola"), true);
  assert.equal(gradeAnswer(ex, "Adiós"), false);
  assert.equal(gradeAnswer(ex, ["Hola"]), false);
});

test("gradeAnswer translate accent-insensitive", () => {
  const ex = { type: "translate" as const, correctAnswer: "Buenos días" };
  assert.equal(gradeAnswer(ex, "buenos dias"), true);
  assert.equal(gradeAnswer(ex, "Buenas tardes"), false);
});

test("gradeAnswer matching all-or-nothing", () => {
  const ex = { type: "matching" as const, correctAnswer: "x", pairs: [{ left: "Hola", right: "Hello" }, { left: "Adiós", right: "Goodbye" }] };
  assert.equal(gradeAnswer(ex, ["Hola=Hello", "Adiós=Goodbye"]), true);
  assert.equal(gradeAnswer(ex, ["Adiós=Goodbye", "Hola=Hello"]), true);
  assert.equal(gradeAnswer(ex, ["Hola=Hello"]), false);
  assert.equal(gradeAnswer(ex, ["Hola=Goodbye", "Adiós=Hello"]), false);
});

test("computeStreak first day, consecutive, same day, gap with/without freeze", () => {
  assert.deepEqual(computeStreak({ streak: 0, lastDay: "", freezes: 0 }, "2026-01-10"), { streak: 1, freezes: 0, incremented: true, usedFreeze: false });
  assert.equal(computeStreak({ streak: 5, lastDay: "2026-01-09", freezes: 0 }, "2026-01-10").streak, 6);
  assert.equal(computeStreak({ streak: 5, lastDay: "2026-01-10", freezes: 0 }, "2026-01-10").incremented, false);
  const gapFreeze = computeStreak({ streak: 5, lastDay: "2026-01-07", freezes: 1 }, "2026-01-10");
  assert.equal(gapFreeze.streak, 6); assert.equal(gapFreeze.freezes, 0); assert.equal(gapFreeze.usedFreeze, true);
  const gapReset = computeStreak({ streak: 5, lastDay: "2026-01-07", freezes: 0 }, "2026-01-10");
  assert.equal(gapReset.streak, 1);
});

test("weekKeyOf is stable within a week", () => {
  const a = weekKeyOf(new Date("2026-01-05T10:00:00Z"));
  const b = weekKeyOf(new Date("2026-01-11T23:00:00Z"));
  assert.equal(a, b);
  assert.match(a, /^\d{4}-W\d{2}$/);
});

test("leagueForXp bands", () => {
  assert.equal(leagueForXp(0), "Bronze");
  assert.equal(leagueForXp(149), "Bronze");
  assert.equal(leagueForXp(150), "Silver");
  assert.equal(leagueForXp(349), "Silver");
  assert.equal(leagueForXp(350), "Gold");
});

test("computeRefilledHearts caps and steps", () => {
  const now = 1_000_000_000_000;
  assert.equal(computeRefilledHearts(5, now - 999999, now).hearts, 5);
  assert.equal(computeRefilledHearts(3, now - 10 * 60 * 1000, now).hearts, 4);
  assert.equal(computeRefilledHearts(3, now - 25 * 60 * 1000, now).hearts, 5);
  assert.equal(computeRefilledHearts(3, now - 1000, now).hearts, 3);
});

test("accuracyOf", () => {
  assert.equal(accuracyOf(0, 0), 0);
  assert.equal(accuracyOf(7, 8), 88);
  assert.equal(accuracyOf(8, 8), 100);
});

test("dayKeyOf and addDays", () => {
  assert.equal(dayKeyOf(new Date("2026-02-28T12:00:00Z")), "2026-02-28");
  assert.equal(addDays("2026-02-28", 1), "2026-03-01");
  assert.equal(addDays("2026-01-01", -1), "2025-12-31");
});

test("registerSchema valid + rejects unknown fields and weak password", () => {
  const ok = registerSchema.safeParse({ email: "A@Test.COM", username: "alex_1", displayName: "Alex", password: "Demo1234!" });
  assert.equal(ok.success, true);
  if (ok.success) assert.equal(ok.data.email, "a@test.com");
  assert.equal(registerSchema.safeParse({ email: "a@test.com", username: "alex", displayName: "Alex", password: "short" }).success, false);
  assert.equal(registerSchema.safeParse({ email: "a@test.com", username: "alex", displayName: "Alex", password: "Demo1234!", xp: 9999 }).success, false);
  assert.equal(registerSchema.safeParse({ email: "not-an-email", username: "alex", displayName: "Alex", password: "Demo1234!" }).success, false);
});

test("loginSchema strict", () => {
  assert.equal(loginSchema.safeParse({ email: "a@test.com", password: "x" }).success, true);
  assert.equal(loginSchema.safeParse({ email: "a@test.com", password: "x", userId: "1" }).success, false);
});

test("profilePatchSchema locks identity fields and rejects empty", () => {
  assert.equal(profilePatchSchema.safeParse({ displayName: "New" }).success, true);
  assert.equal(profilePatchSchema.safeParse({}).success, false);
  assert.equal(profilePatchSchema.safeParse({ xp: 100 }).success, false);
  assert.equal(profilePatchSchema.safeParse({ _id: "abc" }).success, false);
  assert.equal(profilePatchSchema.safeParse({ avatarColor: "red" }).success, false);
});

test("settingsPatchSchema daily goal enum", () => {
  assert.equal(settingsPatchSchema.safeParse({ dailyGoal: 20 }).success, true);
  assert.equal(settingsPatchSchema.safeParse({ dailyGoal: 15 }).success, false);
  assert.equal(settingsPatchSchema.safeParse({ soundEnabled: true }).success, true);
  assert.equal(settingsPatchSchema.safeParse({}).success, false);
});

test("answerSchema accepts string or string array, rejects others", () => {
  const id = "507f1f77bcf86cd799439011";
  assert.equal(answerSchema.safeParse({ exerciseId: id, answer: "Hola" }).success, true);
  assert.equal(answerSchema.safeParse({ exerciseId: id, answer: ["a=b"] }).success, true);
  assert.equal(answerSchema.safeParse({ exerciseId: id, answer: 42 }).success, false);
  assert.equal(answerSchema.safeParse({ exerciseId: "bad", answer: "x" }).success, false);
});

test("evaluateAchievements boundaries for every def (issue #8)", () => {
  const zero: AchievementStats = { lessonsCompleted: 0, streak: 0, xp: 0, gemsEarnedTotal: 0, perfectLessons: 0, maxCrownLevel: 0 };
  assert.deepEqual(evaluateAchievements(zero, new Set()), []);
  for (const def of ACHIEVEMENT_DEFS) {
    const below = { ...zero, [def.metric]: def.target - 1 };
    assert.equal(evaluateAchievements(below, new Set()).some((d) => d.id === def.id), false, `${def.id} locked below target`);
    const at = { ...zero, [def.metric]: def.target };
    assert.equal(evaluateAchievements(at, new Set()).some((d) => d.id === def.id), true, `${def.id} unlocks at target`);
    // Already-unlocked defs are never re-reported (exactly-once awarding).
    assert.equal(evaluateAchievements(at, new Set([def.id])).some((d) => d.id === def.id), false, `${def.id} not re-reported`);
  }
});

test("evaluateAchievements streak/XP boundary examples from the issue", () => {
  const base: AchievementStats = { lessonsCompleted: 0, streak: 6, xp: 999, gemsEarnedTotal: 0, perfectLessons: 0, maxCrownLevel: 0 };
  assert.deepEqual(evaluateAchievements(base, new Set()), []);
  const ids = evaluateAchievements({ ...base, streak: 7, xp: 1000 }, new Set()).map((d) => d.id);
  assert.ok(ids.includes("on-fire"));
  assert.ok(ids.includes("century"));
});

test("clampLimit clamps to 1..100", () => {
  assert.equal(clampLimit("9999"), 100);
  assert.equal(clampLimit("0"), 1);
  assert.equal(clampLimit("-5"), 1);
  assert.equal(clampLimit("abc"), 20);
  assert.equal(clampLimit(null), 20);
  assert.equal(clampLimit("7"), 7);
});

test("escapeRegex neutralizes wildcards", () => {
  assert.equal(escapeRegex(".*"), "\\.\\*");
  assert.equal(escapeRegex("a+b"), "a\\+b");
});
