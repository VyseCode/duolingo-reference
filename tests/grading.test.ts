import { test } from "node:test";
import assert from "node:assert/strict";
import { gradeAnswer, normalizeAnswer, computeStreak, weekKeyOf, leagueForXp, computeRefilledHearts, accuracyOf, dayKeyOf, addDays, SPEAKING_WELL, SPEAKING_PRACTICE } from "../src/lib/grading";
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

test("gradeAnswer speaking: self-rating only (issue #1)", () => {
  const ex = { type: "speaking" as const, correctAnswer: SPEAKING_WELL };
  assert.equal(gradeAnswer(ex, SPEAKING_WELL), true);
  assert.equal(gradeAnswer(ex, SPEAKING_PRACTICE), false);
  // Invalid payloads are never correct: free text, the phrase itself, arrays, empty string.
  assert.equal(gradeAnswer(ex, "Buenos días"), false);
  assert.equal(gradeAnswer(ex, ""), false);
  assert.equal(gradeAnswer(ex, [SPEAKING_WELL]), false);
  assert.equal(gradeAnswer(ex, "SAID-IT-WELL"), false);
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

test("answerSchema accepts speaking self-rating tokens, rejects non-string payloads", () => {
  const id = "507f1f77bcf86cd799439011";
  assert.equal(answerSchema.safeParse({ exerciseId: id, answer: "said-it-well" }).success, true);
  assert.equal(answerSchema.safeParse({ exerciseId: id, answer: "need-practice" }).success, true);
  assert.equal(answerSchema.safeParse({ exerciseId: id, answer: 42 }).success, false);
  assert.equal(answerSchema.safeParse({ exerciseId: id, answer: null }).success, false);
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
