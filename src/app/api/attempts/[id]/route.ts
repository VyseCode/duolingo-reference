import { requireUserId } from "@/lib/auth";
import { objectId } from "@/lib/schemas";
import { getAttempt } from "@/lib/services/lesson-service";
import { ok, errorResponse } from "@/lib/errors";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await ctx.params;
    objectId.parse(id);
    return ok(await getAttempt(userId, id));
  } catch (err) {
    return errorResponse(err);
  }
}

