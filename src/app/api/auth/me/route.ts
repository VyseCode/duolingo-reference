import { getSessionUserId } from "@/lib/auth";
import { getUserById } from "@/lib/services/auth-service";
import { ok, errorResponse } from "@/lib/errors";

export async function GET() {
  try {
    const id = await getSessionUserId();
    if (!id) return ok({ user: null });
    const user = await getUserById(id);
    return ok({ user });
  } catch (err) {
    return errorResponse(err);
  }
}

