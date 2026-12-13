import { requireUserId } from "@/lib/auth";
import { claimQuest } from "@/lib/services/social-service";
import { ok, errorResponse } from "@/lib/errors";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await ctx.params;
    return ok(await claimQuest(userId, id));
  } catch (err) {
    return errorResponse(err);
  }
}

