"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiPost, type ApiUser } from "./api";
import { ChunkyButton } from "./ui";
import { OwlMark } from "./icons";

const COLORS = ["#58cc02", "#1cb0f6", "#ff9600", "#ce82ff"];

export default function AuthScreen({ initialMode }: { initialMode: "login" | "register" }) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [email, setEmail] = useState(mode === "login" ? "demo@lingua.test" : "");
  const [password, setPassword] = useState(mode === "login" ? "Demo1234!" : "");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [color, setColor] = useState(COLORS[0]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      if (mode === "register") {
        await apiPost<{ user: ApiUser }>("/api/auth/register", { email, username, displayName, password, avatarColor: color });
      } else {
        await apiPost<{ user: ApiUser }>("/api/auth/login", { email, password });
      }
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally { setBusy(false); }
  }

  const inputCls = "mt-1 w-full rounded-2xl border-2 border-line bg-soft px-4 py-3 font-bold text-ink outline-none focus:border-info";

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-4 py-10">
      <OwlMark size={80} />
      <h1 className="mt-2 text-3xl font-extrabold text-brand">lingua</h1>
      <p className="text-center font-bold text-ink-muted">Learn Spanish, French, or German — free forever (fictional).</p>

      <div className="mt-6 flex w-full gap-2" role="tablist" aria-label="Authentication mode">
        <button type="button" role="tab" aria-selected={mode === "login"} onClick={() => setMode("login")} className={`flex-1 rounded-2xl border-2 px-4 py-2.5 font-extrabold uppercase tracking-wider ${mode === "login" ? "border-info bg-info-light text-info-dark" : "border-line text-ink-muted"}`}>Log in</button>
        <button type="button" role="tab" aria-selected={mode === "register"} onClick={() => setMode("register")} className={`flex-1 rounded-2xl border-2 px-4 py-2.5 font-extrabold uppercase tracking-wider ${mode === "register" ? "border-info bg-info-light text-info-dark" : "border-line text-ink-muted"}`}>Sign up</button>
      </div>

      <form onSubmit={(e) => void submit(e)} className="mt-4 w-full rounded-2xl border-2 border-line bg-white p-5">
        {mode === "register" && (
          <>
            <label htmlFor="display-name" className="block text-sm font-extrabold text-ink">Display name</label>
            <input id="display-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required maxLength={40} className={inputCls} placeholder="Alex Rivera" autoComplete="name" />
            <label htmlFor="username" className="mt-3 block text-sm font-extrabold text-ink">Username</label>
            <input id="username" value={username} onChange={(e) => setUsername(e.target.value)} required minLength={3} maxLength={24} className={inputCls} placeholder="alex_r" autoComplete="username" />
            <p className="mt-4 text-sm font-extrabold text-ink">Avatar color</p>
            <div className="mt-2 flex gap-2">
              {COLORS.map((c) => (
                <button key={c} type="button" onClick={() => setColor(c)} aria-label={`Avatar color ${c}`} aria-pressed={color === c} className={`h-10 w-10 rounded-full border-4 ${color === c ? "border-ink" : "border-transparent"}`} style={{ backgroundColor: c }} />
              ))}
            </div>
          </>
        )}
        <label htmlFor="email" className="mt-3 block text-sm font-extrabold text-ink">Email</label>
        <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className={inputCls} placeholder="you@example.test" autoComplete="email" />
        <label htmlFor="password" className="mt-3 block text-sm font-extrabold text-ink">Password</label>
        <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={mode === "register" ? 8 : 1} className={inputCls} placeholder="••••••••" autoComplete={mode === "register" ? "new-password" : "current-password"} />
        {error && <p role="alert" className="mt-3 rounded-xl bg-danger-light px-3 py-2 text-sm font-bold text-danger-dark">{error}</p>}
        <ChunkyButton type="submit" className="mt-4 w-full" disabled={busy}>{busy ? "Please wait…" : mode === "register" ? "Create account" : "Log in"}</ChunkyButton>
      </form>

      <p className="mt-4 text-center text-sm font-bold text-ink-muted">
        Demo: demo@lingua.test / Demo1234! — or create your own account.
      </p>
      <p className="mt-1 text-center text-xs font-bold text-ink-muted">Fictional reference app inspired by Duolingo. Not affiliated with Duolingo.</p>
    </div>
  );
}
