import { registerSchema } from "@/lib/schemas";
import { registerUser } from "@/lib/services/auth-service";
import { setAuthCookie } from "@/lib/auth";
import { ok, errorResponse } from "@/lib/errors";

export async function POST(req: Request) {
  try {
    const body = registerSchema.parse(await req.json());
    const { user, userId } = await registerUser(body);
    await setAuthCookie(userId);
    return ok({ user }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}

