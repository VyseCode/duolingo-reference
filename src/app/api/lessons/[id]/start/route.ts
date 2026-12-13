import { requireUserId } from "@/lib/auth";
import { startLessonSchema, objectId } from "@/lib/schemas";
import { startLesson } from "@/lib/services/lesson-service";
import { ok, errorResponse } from "@/lib/errors";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await ctx.params;
    objectId.parse(id);
    const body = startLessonSchema.parse(await req.json().catch(() => ({})));
    const result = await startLesson(userId, id, body.mode);
    return ok(result, 201);
  } catch (err) {
    return errorResponse(err);
  }
}

