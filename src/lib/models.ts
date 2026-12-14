import { models, model, Schema, type InferSchemaType, type Model } from "mongoose";

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    username: { type: String, required: true, unique: true, trim: true, minlength: 3, maxlength: 24 },
    displayName: { type: String, required: true, trim: true, maxlength: 40 },
    passwordHash: { type: String, required: true, select: false },
    avatarColor: { type: String, default: "#58cc02" },
    ownedOutfits: { type: [String], default: [] },
    activeCourseId: { type: Schema.Types.ObjectId, ref: "Course", default: null },
    xp: { type: Number, default: 0, min: 0 },
    weeklyXp: { type: Number, default: 0, min: 0 },
    weekKey: { type: String, default: "" },
    gems: { type: Number, default: 100, min: 0 },
    hearts: { type: Number, default: 5, min: 0, max: 5 },
    heartsUpdatedAt: { type: Date, default: () => new Date() },
    streak: { type: Number, default: 0, min: 0 },
    streakFreezes: { type: Number, default: 0, min: 0 },
    lastLessonDay: { type: String, default: "" },
    lessonsCompleted: { type: Number, default: 0, min: 0 },
    totalCorrect: { type: Number, default: 0, min: 0 },
    totalAnswered: { type: Number, default: 0, min: 0 },
    // Lifetime achievement counters (issue #8) — server-maintained only, never client-writable.
    gemsEarnedTotal: { type: Number, default: 0, min: 0 },
    perfectLessons: { type: Number, default: 0, min: 0 },
    dailyGoal: { type: Number, default: 10, enum: [5, 10, 20, 30, 50] },
    soundEnabled: { type: Boolean, default: true },
    questClaims: { type: Map, of: String, default: {} },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);
userSchema.index({ weeklyXp: -1 });

const courseSchema = new Schema(
  {
    seedKey: { type: String, required: true, unique: true },
    slug: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    nativeName: { type: String, required: true },
    flagBadge: { type: String, required: true },
    flagColor: { type: String, required: true },
    description: { type: String, required: true },
    learners: { type: Number, default: 0 },
  },
  { timestamps: true, strict: true },
);

const unitSchema = new Schema(
  {
    seedKey: { type: String, required: true, unique: true },
    courseId: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    title: { type: String, required: true },
    guideText: { type: String, required: true },
    color: { type: String, required: true },
    order: { type: Number, required: true },
  },
  { timestamps: true, strict: true },
);
unitSchema.index({ courseId: 1, order: 1 });

const exerciseSchema = new Schema(
  {
    seedKey: { type: String, required: true, unique: true },
    lessonId: { type: Schema.Types.ObjectId, ref: "Lesson", required: true },
    type: { type: String, required: true, enum: ["multiple-choice", "fill-blank", "matching", "translate", "listening"] },
    prompt: { type: String, required: true },
    promptTranslation: { type: String, default: "" },
    options: { type: [String], default: [] },
    correctAnswer: { type: String, required: true },
    pairs: { type: [{ left: String, right: String, _id: false }], default: [] },
    transcript: { type: String, default: "" },
    order: { type: Number, required: true },
  },
  { timestamps: true, strict: true },
);
exerciseSchema.index({ lessonId: 1, order: 1 });

const lessonSchema = new Schema(
  {
    seedKey: { type: String, required: true, unique: true },
    unitId: { type: Schema.Types.ObjectId, ref: "Unit", required: true },
    courseId: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    title: { type: String, required: true },
    order: { type: Number, required: true },
  },
  { timestamps: true, strict: true },
);
lessonSchema.index({ unitId: 1, order: 1 });
lessonSchema.index({ courseId: 1 });

const progressSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    lessonId: { type: Schema.Types.ObjectId, ref: "Lesson", required: true },
    completed: { type: Boolean, default: false },
    crownLevel: { type: Number, default: 0, min: 0, max: 5 },
    bestAccuracy: { type: Number, default: 0 },
    completions: { type: Number, default: 0 },
  },
  { timestamps: true, strict: true },
);
progressSchema.index({ userId: 1, lessonId: 1 }, { unique: true });

const attemptSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    lessonId: { type: Schema.Types.ObjectId, ref: "Lesson", required: true },
    courseId: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    mode: { type: String, enum: ["learn", "practice"], default: "learn" },
    status: { type: String, enum: ["in-progress", "completed", "failed"], default: "in-progress" },
    currentIndex: { type: Number, default: 0 },
    correctCount: { type: Number, default: 0 },
    answeredCount: { type: Number, default: 0 },
    mistakes: { type: Number, default: 0 },
    xpEarned: { type: Number, default: 0 },
    startedAt: { type: Date, default: () => new Date() },
    completedAt: { type: Date, default: null },
    answers: { type: [{ exerciseId: String, given: String, correct: Boolean, _id: false }], default: [] },
  },
  { timestamps: true, strict: true },
);
attemptSchema.index({ userId: 1, status: 1, createdAt: -1 });

const userAchievementSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    achievementId: { type: String, required: true },
    unlockedAt: { type: Date, default: () => new Date() },
  },
  { timestamps: true, strict: true },
);
userAchievementSchema.index({ userId: 1, achievementId: 1 }, { unique: true });

export type UserDoc = InferSchemaType<typeof userSchema>;
export type CourseDoc = InferSchemaType<typeof courseSchema>;
export type UnitDoc = InferSchemaType<typeof unitSchema>;
export type LessonDoc = InferSchemaType<typeof lessonSchema>;
export type ExerciseDoc = InferSchemaType<typeof exerciseSchema>;
export type ProgressDoc = InferSchemaType<typeof progressSchema>;
export type AttemptDoc = InferSchemaType<typeof attemptSchema>;
export type UserAchievementDoc = InferSchemaType<typeof userAchievementSchema>;

export const User = ((models.User as Model<UserDoc>) ?? model<UserDoc>("User", userSchema)) as Model<UserDoc>;
export const Course = ((models.Course as Model<CourseDoc>) ?? model<CourseDoc>("Course", courseSchema)) as Model<CourseDoc>;
export const Unit = ((models.Unit as Model<UnitDoc>) ?? model<UnitDoc>("Unit", unitSchema)) as Model<UnitDoc>;
export const Lesson = ((models.Lesson as Model<LessonDoc>) ?? model<LessonDoc>("Lesson", lessonSchema)) as Model<LessonDoc>;
export const Exercise = ((models.Exercise as Model<ExerciseDoc>) ?? model<ExerciseDoc>("Exercise", exerciseSchema)) as Model<ExerciseDoc>;
export const LessonProgress = ((models.LessonProgress as Model<ProgressDoc>) ?? model<ProgressDoc>("LessonProgress", progressSchema)) as Model<ProgressDoc>;
export const LessonAttempt = ((models.LessonAttempt as Model<AttemptDoc>) ?? model<AttemptDoc>("LessonAttempt", attemptSchema)) as Model<AttemptDoc>;
export const UserAchievement = ((models.UserAchievement as Model<UserAchievementDoc>) ?? model<UserAchievementDoc>("UserAchievement", userAchievementSchema)) as Model<UserAchievementDoc>;
