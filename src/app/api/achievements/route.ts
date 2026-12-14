import { requireUserId } from "@/lib/auth";
import { getAchievements } from "@/lib/services/achievement-service";
import { ok, errorResponse } from "@/lib/errors";

export async function GET() {
  try {
    const userId = await requireUserId();
    return ok(await getAchievements(userId));
  } catch (err) {
    return errorResponse(err);
  }
}
