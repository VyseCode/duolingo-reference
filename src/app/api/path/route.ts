import { requireUserId } from "@/lib/auth";
import { getLearningPath } from "@/lib/services/catalog-service";
import { getUserById } from "@/lib/services/auth-service";
import { badRequest, notFound } from "@/lib/errors";
import { ok, errorResponse } from "@/lib/errors";
import { objectId } from "@/lib/schemas";

export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const url = new URL(req.url);
    let courseId = url.searchParams.get("courseId");
    if (!courseId) {
      const me = await getUserById(userId);
      courseId = me?.activeCourseId ?? null;
    }
    if (!courseId) throw badRequest("courseId is required");
    objectId.parse(courseId);
    const path = await getLearningPath(userId, courseId);
    if (!path) throw notFound("Course not found");
    return ok(path);
  } catch (err) {
    return errorResponse(err);
  }
}

