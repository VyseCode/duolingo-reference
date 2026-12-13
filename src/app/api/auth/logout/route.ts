import { clearAuthCookie } from "@/lib/auth";
import { ok, errorResponse } from "@/lib/errors";

export async function POST() {
  try {
    await clearAuthCookie();
    return ok({ loggedOut: true });
  } catch (err) {
    return errorResponse(err);
  }
}

