import { requireUserId } from "@/lib/auth";
import { answerSchema, objectId } from "@/lib/schemas";
import { submitAnswer } from "@/lib/services/lesson-service";
import { ok, errorResponse } from "@/lib/errors";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await ctx.params;
    objectId.parse(id);
    const body = answerSchema.parse(await req.json());
    const result = await submitAnswer(userId, id, body.exerciseId, body.answer);
    return ok(result);
  } catch (err) {
    return errorResponse(err);
  }
}

