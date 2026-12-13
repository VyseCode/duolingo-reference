import mongoose from "mongoose";
import { getEnv } from "./env";

declare global {
  var __linguaMongoose: { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };
}

const cache = globalThis.__linguaMongoose ?? (globalThis.__linguaMongoose = { conn: null, promise: null });

export async function connectDB(): Promise<typeof mongoose> {
  if (cache.conn) return cache.conn;
  if (!cache.promise) {
    cache.promise = mongoose.connect(getEnv().MONGODB_URI, { bufferCommands: false });
  }
  try {
    cache.conn = await cache.promise;
  } catch (err) {
    cache.promise = null;
    throw err;
  }
  return cache.conn;
}
