import { requireUserId } from "@/lib/auth";
import { profilePatchSchema } from "@/lib/schemas";
import { getUserById } from "@/lib/services/auth-service";
import { updateProfile } from "@/lib/services/social-service";
import { ok, errorResponse } from "@/lib/errors";

export async function GET() {
  try {
    const userId = await requireUserId();
    return ok({ user: await getUserById(userId) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const userId = await requireUserId();
    const body = profilePatchSchema.parse(await req.json());
    await updateProfile(userId, body);
    return ok({ user: await getUserById(userId) });
  } catch (err) {
    return errorResponse(err);
  }
}

