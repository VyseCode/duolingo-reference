import { requireUserId } from "@/lib/auth";
import { settingsPatchSchema } from "@/lib/schemas";
import { getUserById } from "@/lib/services/auth-service";
import { updateSettings } from "@/lib/services/social-service";
import { ok, errorResponse } from "@/lib/errors";

export async function PATCH(req: Request) {
  try {
    const userId = await requireUserId();
    const body = settingsPatchSchema.parse(await req.json());
    await updateSettings(userId, body);
    return ok({ user: await getUserById(userId) });
  } catch (err) {
    return errorResponse(err);
  }
}

