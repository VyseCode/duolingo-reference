import { connectDB } from "../db";
import { Exercise, Lesson, LessonAttempt, LessonProgress, User } from "../models";
import { badRequest, forbidden, notFound } from "../errors";
import {
  COMPLETION_BONUS_LEARN, COMPLETION_BONUS_PRACTICE, GEMS_PER_LESSON, PERFECT_BONUS,
  XP_PER_CORRECT, accuracyOf, computeRefilledHearts, computeStreak, dayKeyOf, gradeAnswer, weekKeyOf,
} from "../grading";
import { publish } from "../events";

export interface PublicExercise {
  id: string; type: string; prompt: string; promptTranslation: string;
  options: string[]; pairs: { left: string; right: string }[]; transcript: string; order: number;
  targetPhrase: string; pronunciationHint: string;
}

function toPublicExercise(e: { _id: unknown; type: string; prompt: string; promptTranslation: string; options: string[]; pairs: { left: string; right: string }[]; transcript: string; order: number; targetPhrase?: string; pronunciationHint?: string }): PublicExercise {
  return {
    id: String(e._id), type: e.type, prompt: e.prompt, promptTranslation: e.promptTranslation,
    options: e.options ?? [], pairs: (e.pairs ?? []).map((p) => ({ left: p.left, right: p.right })),
    transcript: e.transcript ?? "", order: e.order,
    // Speaking (issue #1): the phrase + hint are the prompt itself and safe to show before answering.
    // correctAnswer (the self-rating token) is never included — same rule as every other type.
    targetPhrase: e.targetPhrase ?? "", pronunciationHint: e.pronunciationHint ?? "",
  };
}

async function refillHearts(userId: string) {
  const u = await User.findById(userId).select("hearts heartsUpdatedAt").lean();
  if (!u) return;
  const r = computeRefilledHearts(u.hearts, new Date(u.heartsUpdatedAt).getTime(), Date.now());
  if (r.hearts !== u.hearts || r.updatedAtMs !== new Date(u.heartsUpdatedAt).getTime()) {
    await User.updateOne({ _id: userId }, { $set: { hearts: r.hearts, heartsUpdatedAt: new Date(r.updatedAtMs) } });
  }
}

export async function isLessonUnlocked(userId: string, lessonId: string): Promise<boolean> {
  const lesson = await Lesson.findById(lessonId).select("courseId order unitId").lean();
  if (!lesson) return false;
  const all = await Lesson.find({ courseId: lesson.courseId }).select("_id order").lean();
  const sorted = [...all].sort((a, b) => a.order - b.order);
  const idx = sorted.findIndex((l) => String(l._id) === lessonId);
  if (idx <= 0) return true;
  const prev = sorted[idx - 1];
  const p = await LessonProgress.findOne({ userId, lessonId: prev._id }).select("completed").lean();
  return Boolean(p?.completed);
}

export async function startLesson(userId: string, lessonId: string, mode: "learn" | "practice") {
  await connectDB();
  const lesson = await Lesson.findById(lessonId).lean();
  if (!lesson) throw notFound("Lesson not found");
  const progress = await LessonProgress.findOne({ userId, lessonId: lesson._id }).lean();
  const alreadyDone = Boolean(progress?.completed);
  const effectiveMode = alreadyDone ? "practice" : mode === "practice" && !alreadyDone ? "learn" : mode;
  if (effectiveMode === "learn") {
    const unlocked = await isLessonUnlocked(userId, lessonId);
    if (!unlocked) throw forbidden("Lesson is locked. Complete the previous lesson first.");
    await refillHearts(userId);
    const u = await User.findById(userId).select("hearts").lean();
    if (!u || u.hearts <= 0) throw forbidden("You are out of hearts. Refill in the Shop.");
  }
  const existing = await LessonAttempt.findOne({ userId, lessonId: lesson._id, status: "in-progress" }).sort({ createdAt: -1 }).lean();
  if (existing) {
    const exercises = await Exercise.find({ lessonId: lesson._id }).sort({ order: 1 }).lean();
    return {
      attemptId: String(existing._id), lessonId, lessonTitle: lesson.title, mode: existing.mode,
      exercises: exercises.map((e) => toPublicExercise(e as never)),
      currentIndex: existing.currentIndex, correctCount: existing.correctCount,
      answeredCount: existing.answeredCount, xpEarned: existing.xpEarned, resumed: true,
    };
  }
  const attempt = await LessonAttempt.create({
    userId, lessonId: lesson._id, courseId: lesson.courseId, mode: effectiveMode, status: "in-progress",
  });
  const exercises = await Exercise.find({ lessonId: lesson._id }).sort({ order: 1 }).lean();
  return {
    attemptId: String(attempt._id), lessonId, lessonTitle: lesson.title, mode: effectiveMode,
    exercises: exercises.map((e) => toPublicExercise(e as never)),
    currentIndex: 0, correctCount: 0, answeredCount: 0, xpEarned: 0, resumed: false,
  };
}

export async function getAttempt(userId: string, attemptId: string) {
  await connectDB();
  const attempt = await LessonAttempt.findOne({ _id: attemptId, userId }).lean();
  if (!attempt) throw notFound("Attempt not found");
  const lesson = await Lesson.findById(attempt.lessonId).select("title").lean();
  const exercises = await Exercise.find({ lessonId: attempt.lessonId }).sort({ order: 1 }).lean();
  return {
    attemptId: String(attempt._id), lessonId: String(attempt.lessonId), lessonTitle: lesson?.title ?? "",
    mode: attempt.mode, status: attempt.status, currentIndex: attempt.currentIndex,
    correctCount: attempt.correctCount, answeredCount: attempt.answeredCount,
    mistakes: attempt.mistakes, xpEarned: attempt.xpEarned,
    exercises: exercises.map((e) => toPublicExercise(e as never)),
    startedAt: attempt.startedAt, completedAt: attempt.completedAt,
  };
}

export interface AnswerResult {
  correct: boolean; correctAnswer: string; xpEarned: number; hearts: number;
  currentIndex: number; totalExercises: number; finished: boolean;
  completion?: { xpEarned: number; accuracy: number; correctCount: number; total: number; mistakes: number; durationSec: number; gemsEarned: number; streak: number; crownLevel: number };
}

export async function submitAnswer(userId: string, attemptId: string, exerciseId: string, answer: string | string[]): Promise<AnswerResult> {
  await connectDB();
  const attempt = await LessonAttempt.findOne({ _id: attemptId, userId }).lean();
  if (!attempt) throw notFound("Attempt not found");
  if (attempt.status !== "in-progress") throw badRequest("Attempt is already finished");
  const exercises = await Exercise.find({ lessonId: attempt.lessonId }).sort({ order: 1 }).lean();
  const ex = exercises.find((e) => String(e._id) === exerciseId);
  if (!ex) throw notFound("Exercise not found");
  const expectedIndex = exercises.findIndex((e) => String(e._id) === exerciseId);
  if (expectedIndex !== attempt.currentIndex) throw badRequest("Exercises must be answered in order");
  // Speaking (issue #1): only the two self-rating tokens are valid payloads; anything else is a 400,
  // never silently graded. "need-practice" flows through the normal mistake path (heart loss in learn mode).
  if (ex.type === "speaking" && answer !== "said-it-well" && answer !== "need-practice") {
    throw badRequest("Speaking answers must be a self-rating: 'said-it-well' or 'need-practice'");
  }
  const correct = gradeAnswer({ type: ex.type as never, correctAnswer: ex.correctAnswer, pairs: (ex.pairs ?? []).map((p) => ({ left: p.left ?? "", right: p.right ?? "" })) }, answer);
  const isPractice = attempt.mode === "practice";
  const xpGain = correct ? XP_PER_CORRECT : 0;
  const newCorrect = attempt.correctCount + (correct ? 1 : 0);
  const newAnswered = attempt.answeredCount + 1;
  const newMistakes = attempt.mistakes + (correct ? 0 : 1);
  const newXp = attempt.xpEarned + xpGain;
  const newIndex = attempt.currentIndex + 1;
  const finished = newIndex >= exercises.length;
  const givenStr = Array.isArray(answer) ? answer.join(" | ") : answer;

  await LessonAttempt.updateOne(
    { _id: attempt._id },
    {
      $set: {
        currentIndex: newIndex, correctCount: newCorrect, answeredCount: newAnswered,
        mistakes: newMistakes, xpEarned: newXp,
        ...(finished ? { status: "completed", completedAt: new Date() } : {}),
      },
      $push: { answers: { exerciseId, given: givenStr, correct } },
    },
  );

  let heartsNow = 5;
  const user = await User.findById(userId).lean();
  if (!user) throw notFound("User not found");
  heartsNow = user.hearts;
  if (!correct && !isPractice) {
    heartsNow = Math.max(0, user.hearts - 1);
    await User.updateOne({ _id: userId }, { $set: { hearts: heartsNow, heartsUpdatedAt: new Date() } });
  }

  let completion: AnswerResult["completion"];
  if (finished) {
    const accuracy = accuracyOf(newCorrect, exercises.length);
    const perfect = newCorrect === exercises.length;
    const bonus = (isPractice ? COMPLETION_BONUS_PRACTICE : COMPLETION_BONUS_LEARN) + (perfect ? PERFECT_BONUS : 0);
    const totalXp = newXp + bonus;
    await LessonAttempt.updateOne({ _id: attempt._id }, { $set: { xpEarned: totalXp } });
    const today = dayKeyOf(new Date());
    const wk = weekKeyOf(new Date());
    const streakRes = computeStreak({ streak: user.streak, lastDay: user.lastLessonDay, freezes: user.streakFreezes }, today);
    const firstCompletion = !isPractice;
    await User.updateOne(
      { _id: userId },
      {
        $inc: {
          xp: totalXp, weeklyXp: totalXp, gems: GEMS_PER_LESSON,
          totalCorrect: newCorrect, totalAnswered: exercises.length,
          ...(firstCompletion ? { lessonsCompleted: 1 } : {}),
        },
        $set: {
          weekKey: wk,
          ...(firstCompletion ? { streak: streakRes.streak, streakFreezes: streakRes.freezes, lastLessonDay: today } : {}),
        },
      },
    );
    if (user.weekKey !== wk) {
      await User.updateOne({ _id: userId }, { $set: { weeklyXp: totalXp } });
    }
    let crown = 0;
    if (!isPractice) {
      const prev = await LessonProgress.findOne({ userId, lessonId: attempt.lessonId }).lean();
      crown = prev?.completed ? Math.min(5, (prev.crownLevel || 1) + 1) : 1;
      await LessonProgress.updateOne(
        { userId, lessonId: attempt.lessonId },
        { $set: { completed: true, crownLevel: crown, bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, accuracy) }, $inc: { completions: 1 } },
        { upsert: true },
      );
    } else {
      const prev = await LessonProgress.findOne({ userId, lessonId: attempt.lessonId }).lean();
      crown = prev?.crownLevel ?? 0;
      if (prev) {
        await LessonProgress.updateOne(
          { _id: prev._id },
          { $set: { crownLevel: Math.min(5, crown + 1), bestAccuracy: Math.max(prev.bestAccuracy, accuracy) }, $inc: { completions: 1 } },
        );
        crown = Math.min(5, crown + 1);
      }
    }
    const durationSec = Math.max(1, Math.round((Date.now() - new Date(attempt.startedAt).getTime()) / 1000));
    completion = {
      xpEarned: totalXp, accuracy, correctCount: newCorrect, total: exercises.length,
      mistakes: newMistakes, durationSec, gemsEarned: GEMS_PER_LESSON,
      streak: firstCompletion ? streakRes.streak : user.streak, crownLevel: crown,
    };
    publish({ type: "lesson.completed", entity: "attempt", entityId: String(attempt._id), occurredAt: new Date().toISOString(), payload: { userId, xp: totalXp } });
  } else {
    await User.updateOne(
      { _id: userId },
      { $inc: { totalCorrect: correct ? 1 : 0, totalAnswered: 1 } },
    );
  }

  return {
    // Speaking: never echo the self-rating token back as the "correct answer" — show the phrase to practise instead.
    correct, correctAnswer: ex.type === "speaking" ? (ex.targetPhrase || ex.correctAnswer) : ex.correctAnswer,
    xpEarned: completion ? completion.xpEarned : newXp,
    hearts: heartsNow, currentIndex: newIndex, totalExercises: exercises.length, finished, completion,
  };
}
