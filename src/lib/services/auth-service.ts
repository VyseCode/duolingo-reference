import bcrypt from "bcryptjs";
import { connectDB } from "../db";
import { User } from "../models";
import { badRequest, conflict, unauthorized } from "../errors";
import { publicUser, type PublicUser } from "../serialize";
import { FREE_AVATAR_COLORS } from "../schemas";

export async function registerUser(input: {
  email: string; username: string; displayName: string; password: string; avatarColor?: string;
}): Promise<{ user: PublicUser; userId: string }> {
  await connectDB();
  const existing = await User.findOne({ $or: [{ email: input.email }, { username: input.username }] }).select("_id").lean();
  if (existing) throw conflict("Email or username already in use");
  const passwordHash = await bcrypt.hash(input.password, 12);
  const color = input.avatarColor && FREE_AVATAR_COLORS.includes(input.avatarColor) ? input.avatarColor : "#58cc02";
  const doc = await User.create({
    email: input.email, username: input.username, displayName: input.displayName,
    passwordHash, avatarColor: color, gems: 100, hearts: 5,
  });
  return { user: publicUser(doc.toObject() as never), userId: String(doc._id) };
}

export async function loginUser(email: string, password: string): Promise<{ user: PublicUser; userId: string }> {
  await connectDB();
  const doc = await User.findOne({ email }).select("+passwordHash").lean();
  if (!doc) throw unauthorized("Invalid email or password");
  const valid = await bcrypt.compare(password, doc.passwordHash);
  if (!valid) throw unauthorized("Invalid email or password");
  return { user: publicUser(doc as never), userId: String(doc._id) };
}

export async function getUserById(id: string): Promise<PublicUser | null> {
  await connectDB();
  const doc = await User.findById(id).lean();
  if (!doc) return null;
  return publicUser(doc as never);
}

export async function requireOwnedUser(id: string): Promise<PublicUser> {
  const u = await getUserById(id);
  if (!u) throw unauthorized();
  return u;
}

export { badRequest };
