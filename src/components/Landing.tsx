import Link from "next/link";
import { connectDB } from "@/lib/db";
import { Course } from "@/lib/models";
import { OwlMark, StarIcon, FlameIcon, TrophyIcon } from "./icons";

export default async function Landing() {
  let courses: { id: string; name: string; nativeName: string; flagBadge: string; flagColor: string; description: string }[] = [];
  try {
    await connectDB();
    const docs = await Course.find({}).sort({ name: 1 }).select("name nativeName flagBadge flagColor description").lean();
    courses = docs.map((d) => ({ id: String(d._id), name: d.name, nativeName: d.nativeName, flagBadge: d.flagBadge, flagColor: d.flagColor, description: d.description }));
  } catch {
    courses = [];
  }
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10">
      <header className="flex items-center justify-between">
        <span className="flex items-center gap-2"><OwlMark size={44} /><span className="text-3xl font-extrabold text-brand">lingua</span></span>
        <Link href="/login" className="chunky inline-flex items-center rounded-2xl border-2 border-line bg-white px-5 py-3 text-sm font-extrabold uppercase tracking-wider text-info" style={{ borderBottomColor: "#e5e5e5" }}>
          Log in
        </Link>
      </header>

      <section className="mt-14 grid items-center gap-8 md:grid-cols-2">
        <div className="text-center md:text-left">
          <h1 className="text-4xl font-extrabold leading-tight text-ink sm:text-5xl">Learn a language for free, fun, and effective.</h1>
          <p className="mt-4 text-lg font-bold text-ink-muted">Bite-size lessons, streaks, leagues, and quests — Lingua is a fictional reference clone inspired by Duolingo, built for learning. Not affiliated with Duolingo.</p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center md:justify-start">
            <Link href="/login?mode=register" className="chunky inline-flex items-center justify-center rounded-2xl border-b-4 border-brand-dark bg-brand px-6 py-3 text-sm font-extrabold uppercase tracking-wider text-white">Get started</Link>
            <Link href="/login" className="chunky inline-flex items-center justify-center rounded-2xl border-2 border-line bg-white px-6 py-3 text-sm font-extrabold uppercase tracking-wider text-info" style={{ borderBottomColor: "#e5e5e5" }}>I already have an account</Link>
          </div>
          <p className="mt-3 text-sm font-bold text-ink-muted">Demo account: demo@lingua.test / Demo1234!</p>
        </div>
        <div className="flex justify-center"><OwlMark size={220} /></div>
      </section>

      <section className="mt-12 grid gap-3 sm:grid-cols-3" aria-label="Highlights">
        <div className="rounded-2xl border-2 border-line p-4 text-center">
          <span className="inline-flex text-warn"><FlameIcon size={32} /></span>
          <p className="mt-2 font-extrabold text-ink">Daily streaks</p>
          <p className="text-sm font-bold text-ink-muted">One lesson a day keeps the flame alive.</p>
        </div>
        <div className="rounded-2xl border-2 border-line p-4 text-center">
          <span className="inline-flex text-gold"><TrophyIcon size={32} /></span>
          <p className="mt-2 font-extrabold text-ink">Weekly leagues</p>
          <p className="text-sm font-bold text-ink-muted">Climb from Bronze to Gold with XP.</p>
        </div>
        <div className="rounded-2xl border-2 border-line p-4 text-center">
          <span className="inline-flex text-brand"><StarIcon size={32} /></span>
          <p className="mt-2 font-extrabold text-ink">5 exercise types</p>
          <p className="text-sm font-bold text-ink-muted">Multiple choice, fill-blank, matching, translate, listening.</p>
        </div>
      </section>

      <section className="mt-12" aria-label="Courses">
        <h2 className="text-center text-2xl font-extrabold text-ink">Choose your course</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {courses.map((c) => (
            <div key={c.id} className="rounded-2xl border-2 border-line p-4 text-center">
              <span className="inline-flex h-14 w-20 items-center justify-center rounded-2xl text-lg font-extrabold text-white" style={{ backgroundColor: c.flagColor }}>{c.flagBadge}</span>
              <p className="mt-2 font-extrabold text-ink">{c.name} <span className="text-sm font-bold text-ink-muted">({c.nativeName})</span></p>
              <p className="text-sm font-bold text-ink-muted">{c.description}</p>
            </div>
          ))}
          {courses.length === 0 && <p className="text-center font-bold text-ink-muted sm:col-span-3">Courses load after seeding — run <code>npm run seed</code>.</p>}
        </div>
      </section>

      <footer className="mt-14 border-t-2 border-line pt-4 text-center text-xs font-bold text-ink-muted">
        Lingua is an independent fictional reference implementation inspired by Duolingo. Not affiliated with or endorsed by Duolingo. All lessons and learners are fictional.
      </footer>
    </div>
  );
}
