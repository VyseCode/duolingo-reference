import { loginSchema } from "@/lib/schemas";
import { loginUser } from "@/lib/services/auth-service";
import { setAuthCookie } from "@/lib/auth";
import { ok, errorResponse } from "@/lib/errors";

export async function POST(req: Request) {
  try {
    const body = loginSchema.parse(await req.json());
    const { user, userId } = await loginUser(body.email, body.password);
    await setAuthCookie(userId);
    return ok({ user });
  } catch (err) {
    return errorResponse(err);
  }
}

