import { connectDB } from "@/lib/db";
import { ok, errorResponse } from "@/lib/errors";

export async function GET() {
  try {
    await connectDB();
    return ok({ status: "ok", db: "connected" });
  } catch (err) {
    return errorResponse(err);
  }
}

