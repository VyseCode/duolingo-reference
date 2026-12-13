import { z } from "zod";

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");

export const registerSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(120),
    username: z.string().trim().min(3).max(24).regex(/^[a-zA-Z0-9_.-]+$/, "Username may contain letters, numbers, _ . -"),
    displayName: z.string().trim().min(1).max(40),
    password: z.string().min(8).max(72),
    avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(120),
    password: z.string().min(1).max(72),
  })
  .strict();

export const startLessonSchema = z.object({ mode: z.enum(["learn", "practice"]).default("learn") }).strict();

export const answerSchema = z
  .object({
    exerciseId: objectId,
    answer: z.union([z.string().max(500), z.array(z.string().max(200)).max(12)]),
  })
  .strict();

export const profilePatchSchema = z
  .object({
    displayName: z.string().trim().min(1).max(40).optional(),
    avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "At least one field is required" });

export const settingsPatchSchema = z
  .object({
    dailyGoal: z.union([z.literal(5), z.literal(10), z.literal(20), z.literal(30), z.literal(50)]).optional(),
    soundEnabled: z.boolean().optional(),
    courseId: objectId.optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "At least one field is required" });

export const buySchema = z
  .object({ itemId: z.string().trim().min(1).max(60) })
  .strict();

export const AVATAR_COLORS = ["#58cc02", "#1cb0f6", "#ff9600", "#ce82ff", "#ff4b4b", "#ffc800", "#14b8a6", "#f472b6"] as const;
export const FREE_AVATAR_COLORS: readonly string[] = ["#58cc02", "#1cb0f6", "#ff9600", "#ce82ff"];
