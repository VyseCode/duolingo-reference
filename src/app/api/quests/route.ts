import { requireUserId } from "@/lib/auth";
import { getQuests } from "@/lib/services/social-service";
import { ok, errorResponse } from "@/lib/errors";

export async function GET() {
  try {
    const userId = await requireUserId();
    return ok({ quests: await getQuests(userId) });
  } catch (err) {
    return errorResponse(err);
  }
}

