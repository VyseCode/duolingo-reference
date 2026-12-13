import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const instant = false;
import { COOKIE_NAME, verifyToken } from "@/lib/auth";
import { getUserById } from "@/lib/services/auth-service";
import LinguaApp from "@/components/LinguaApp";
import Landing from "@/components/Landing";

export default async function HomePage() {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) return <Landing />;
  const userId = await verifyToken(token);
  if (!userId) return <Landing />;
  const user = await getUserById(userId);
  if (!user) return <Landing />;
  if (!user.activeCourseId) redirect("/login?next=courses");
  return <LinguaApp initialUser={user} />;
}
