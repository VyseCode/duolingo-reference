import { requireUserId } from "@/lib/auth";
import { getLeaderboard } from "@/lib/services/social-service";
import { clampLimit } from "@/lib/pagination";
import { ok, errorResponse } from "@/lib/errors";

export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const limit = clampLimit(new URL(req.url).searchParams.get("limit"), 15);
    return ok(await getLeaderboard(userId, limit));
  } catch (err) {
    return errorResponse(err);
  }
}

