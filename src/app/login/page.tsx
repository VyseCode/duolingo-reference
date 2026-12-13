import { Suspense } from "react";
import AuthScreen from "@/components/AuthScreen";

export const instant = false;

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const params = await searchParams;
  return (
    <Suspense fallback={<div className="mx-auto max-w-md px-4 py-16 text-center font-bold text-ink-muted">Loading…</div>}>
      <AuthScreen initialMode={params.mode === "register" ? "register" : "login"} />
    </Suspense>
  );
}
