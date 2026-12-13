import { requireUserId } from "@/lib/auth";
import { buySchema } from "@/lib/schemas";
import { buyItem } from "@/lib/services/social-service";
import { ok, errorResponse } from "@/lib/errors";

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = buySchema.parse(await req.json());
    return ok(await buyItem(userId, body.itemId));
  } catch (err) {
    return errorResponse(err);
  }
}

