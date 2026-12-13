import { requireUserId } from "@/lib/auth";
import { getShop } from "@/lib/services/social-service";
import { ok, errorResponse } from "@/lib/errors";

export async function GET() {
  try {
    const userId = await requireUserId();
    return ok(await getShop(userId));
  } catch (err) {
    return errorResponse(err);
  }
}

