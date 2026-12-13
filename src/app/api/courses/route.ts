import { requireUserId } from "@/lib/auth";
import { listCourses } from "@/lib/services/catalog-service";
import { clampLimit } from "@/lib/pagination";
import { ok, errorResponse } from "@/lib/errors";

export async function GET(req: Request) {
  try {
    await requireUserId();
    const url = new URL(req.url);
    const q = url.searchParams.get("q") ?? undefined;
    const limit = clampLimit(url.searchParams.get("limit"), 50);
    const courses = (await listCourses(q)).slice(0, limit);
    return ok({ courses }, 200, { total: courses.length });
  } catch (err) {
    return errorResponse(err);
  }
}

