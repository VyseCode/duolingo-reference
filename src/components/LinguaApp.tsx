"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiGet, apiPatch, apiPost, type Achievement, type AnswerData, type ApiUser, type Course, type LeaderboardEntry, type PathData, type Quest, type ShopItem, type StartData } from "./api";
import { Avatar, Card, ChunkyButton, CounterPill, ProgressBar, Skeleton, ToastStack, useEscapeClose, useToasts } from "./ui";
import { BookIcon, CheckIcon, CrownIcon, FlameIcon, GemIcon, GearIcon, HeartIcon, HomeIcon, LockIcon, MedalIcon, OwlMark, StarIcon, TargetIcon, TrophyIcon, BagIcon, UserIcon } from "./icons";
import LessonPlayer from "./LessonPlayer";

type View = "learn" | "leaderboard" | "quests" | "shop" | "profile" | "courses" | "settings";
type Completion = NonNullable<AnswerData["completion"]>;

const NAV: { id: View; label: string; icon: (p: { size?: number }) => React.ReactNode }[] = [
  { id: "learn", label: "Learn", icon: (p) => <HomeIcon {...p} /> },
  { id: "leaderboard", label: "Leaderboard", icon: (p) => <TrophyIcon {...p} /> },
  { id: "quests", label: "Quests", icon: (p) => <TargetIcon {...p} /> },
  { id: "shop", label: "Shop", icon: (p) => <BagIcon {...p} /> },
  { id: "profile", label: "Profile", icon: (p) => <UserIcon {...p} /> },
  { id: "courses", label: "Courses", icon: (p) => <BookIcon {...p} /> },
  { id: "settings", label: "Settings", icon: (p) => <GearIcon {...p} /> },
];

const AVATAR_COLORS = ["#58cc02", "#1cb0f6", "#ff9600", "#ce82ff", "#ff4b4b", "#ffc800", "#14b8a6", "#f472b6"];

export default function LinguaApp({ initialUser }: { initialUser: ApiUser }) {
  const router = useRouter();
  const [user, setUser] = useState<ApiUser>(initialUser);
  const [view, setView] = useState<View>("learn");
  const [path, setPath] = useState<PathData | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [quests, setQuests] = useState<Quest[]>([]);
  const [shopItems, setShopItems] = useState<ShopItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lesson, setLesson] = useState<StartData | null>(null);
  const [completion, setCompletion] = useState<Completion | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [courseQuery, setCourseQuery] = useState("");
  const { toasts, push } = useToasts();
  useEscapeClose(menuOpen, () => setMenuOpen(false));

  const refreshUser = useCallback(async () => {
    try {
      const me = await apiGet<{ user: ApiUser | null }>("/api/auth/me");
      if (me.user) setUser(me.user);
    } catch { /* keep current */ }
  }, []);

  const loadPath = useCallback(async (courseId?: string) => {
    const qs = courseId ? `?courseId=${courseId}` : "";
    const data = await apiGet<PathData>(`/api/path${qs}`);
    setPath(data);
    return data;
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [, c, lb, q, s] = await Promise.all([
        loadPath(),
        apiGet<{ courses: Course[] }>("/api/courses"),
        apiGet<{ entries: LeaderboardEntry[] }>("/api/leaderboard"),
        apiGet<{ quests: Quest[] }>("/api/quests"),
        apiGet<{ items: ShopItem[]; gems: number }>("/api/shop"),
      ]);
      setCourses(c.courses); setLeaderboard(lb.entries); setQuests(q.quests); setShopItems(s.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally { setLoading(false); }
  }, [loadPath]);

  useEffect(() => {
    let cancelled = false;
    const t = window.setTimeout(() => { if (!cancelled) void loadAll(); }, 0);
    return () => { cancelled = true; window.clearTimeout(t); };
  }, [loadAll]);

  async function startLesson(lessonId: string, mode: "learn" | "practice") {
    try {
      const data = await apiPost<StartData>(`/api/lessons/${lessonId}/start`, { mode });
      setLesson(data); setCompletion(null);
    } catch (e) {
      push(e instanceof Error ? e.message : "Could not start lesson", "error");
    }
  }

  async function handleFinished(comp: Completion) {
    setCompletion(comp);
    setLesson(null);
    await refreshUser();
    await loadPath(user.activeCourseId ?? undefined);
    push(`Lesson complete! +${comp.xpEarned} XP`, "success");
    for (const a of comp.newAchievements ?? []) {
      push(`Achievement unlocked: ${a.title} (+${a.rewardGems} gems)`, "success");
    }
  }

  async function switchCourse(courseId: string) {
    try {
      await apiPatch("/api/settings", { courseId });
      await refreshUser();
      await loadPath(courseId);
      push("Course switched", "success");
    } catch (e) {
      push(e instanceof Error ? e.message : "Could not switch course", "error");
    }
  }

  async function claimQuest(id: string) {
    try {
      const res = await apiPost<{ gems: number; rewardGems: number; newAchievements?: { id: string; title: string; rewardGems: number }[] }>(`/api/quests/${id}/claim`, {});
      push(`Quest complete! +${res.rewardGems} gems`, "success");
      for (const a of res.newAchievements ?? []) {
        push(`Achievement unlocked: ${a.title} (+${a.rewardGems} gems)`, "success");
      }
      await refreshUser();
      const q = await apiGet<{ quests: Quest[] }>("/api/quests");
      setQuests(q.quests);
    } catch (e) {
      push(e instanceof Error ? e.message : "Could not claim quest", "error");
    }
  }

  async function buy(itemId: string) {
    try {
      await apiPost(`/api/shop/buy`, { itemId });
      push("Purchase complete!", "success");
      await refreshUser();
      const s = await apiGet<{ items: ShopItem[] }>("/api/shop");
      setShopItems(s.items);
    } catch (e) {
      push(e instanceof Error ? e.message : "Purchase failed", "error");
    }
  }

  async function logout() {
    await apiPost("/api/auth/logout", {});
    router.push("/login");
    router.refresh();
  }

  if (completion) {
    return (
      <div className="mx-auto flex min-h-[80vh] w-full max-w-xl flex-col items-center justify-center px-4 py-10 text-center">
        <div className="animate-pop">
          <OwlMark size={96} />
        </div>
        <h1 className="mt-4 text-3xl font-extrabold text-brand-dark">Lesson Complete!</h1>
        <p className="mt-1 font-bold text-ink-muted">Great job — here is what you earned.</p>
        <div className="mt-8 grid w-full grid-cols-3 gap-3">
          <div className="rounded-2xl border-2 border-gold bg-white p-3">
            <p className="text-xs font-extrabold uppercase tracking-wider text-gold">XP Earned</p>
            <p className="text-2xl font-extrabold text-ink">{completion.xpEarned}</p>
          </div>
          <div className="rounded-2xl border-2 border-info bg-white p-3">
            <p className="text-xs font-extrabold uppercase tracking-wider text-info">Accuracy</p>
            <p className="text-2xl font-extrabold text-ink">{completion.accuracy}%</p>
          </div>
          <div className="rounded-2xl border-2 border-danger bg-white p-3">
            <p className="text-xs font-extrabold uppercase tracking-wider text-danger">Mistakes</p>
            <p className="text-2xl font-extrabold text-ink">{completion.mistakes}</p>
          </div>
        </div>
        <div className="mt-3 grid w-full grid-cols-3 gap-3">
          <div className="rounded-2xl border-2 border-line bg-white p-3">
            <p className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">Correct</p>
            <p className="text-xl font-extrabold text-ink">{completion.correctCount}/{completion.total}</p>
          </div>
          <div className="rounded-2xl border-2 border-line bg-white p-3">
            <p className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">Time</p>
            <p className="text-xl font-extrabold text-ink">{completion.durationSec}s</p>
          </div>
          <div className="rounded-2xl border-2 border-line bg-white p-3">
            <p className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">Gems</p>
            <p className="text-xl font-extrabold text-ink">+{completion.gemsEarned}</p>
          </div>
        </div>
        <p className="mt-4 inline-flex items-center gap-2 font-extrabold text-warn">
          <FlameIcon size={22} /> {completion.streak} day streak
          {completion.crownLevel > 0 && <span className="inline-flex items-center gap-1 text-gold"><CrownIcon size={20} /> Crown {completion.crownLevel}</span>}
        </p>
        {(completion.newAchievements ?? []).length > 0 && (
          <div className="animate-pop mt-4 w-full max-w-xs space-y-2" role="status" aria-label="New achievements unlocked">
            {completion.newAchievements!.map((a) => (
              <div key={a.id} className="flex items-center gap-3 rounded-2xl border-2 border-gold bg-white px-4 py-3 text-left">
                <span className="text-gold"><MedalIcon size={28} /></span>
                <span>
                  <span className="block font-extrabold text-ink">{a.title}</span>
                  <span className="block text-xs font-bold text-ink-muted">Achievement unlocked · +{a.rewardGems} gems</span>
                </span>
              </div>
            ))}
          </div>
        )}
        <ChunkyButton className="mt-8 w-full max-w-xs" onClick={() => { setCompletion(null); setView("learn"); void loadAll(); }}>
          Continue
        </ChunkyButton>
        <ToastStack toasts={toasts} />
      </div>
    );
  }

  if (lesson) {
    return (
      <>
        <LessonPlayer
          start={lesson}
          onExit={() => { setLesson(null); void loadPath(user.activeCourseId ?? undefined); }}
          onFinished={(c) => void handleFinished(c)}
          onHeartsChange={(h) => setUser((u) => ({ ...u, hearts: h }))}
        />
        <ToastStack toasts={toasts} />
      </>
    );
  }

  const activeCourse = path?.course ?? courses.find((c) => c.id === user.activeCourseId);

  return (
    <div className="flex min-h-screen bg-white">
      {/* Left rail */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r-2 border-line px-3 py-4 lg:flex" aria-label="Main navigation">
        <button type="button" className="flex items-center gap-2 px-2 text-left" onClick={() => setView("learn")} aria-label="Lingua home">
          <OwlMark size={40} />
          <span className="text-2xl font-extrabold tracking-tight text-brand">lingua</span>
        </button>
        <nav className="mt-8 flex flex-col gap-1">
          {NAV.map((n) => (
            <button
              key={n.id} type="button" onClick={() => setView(n.id)} aria-current={view === n.id ? "page" : undefined}
              className={`flex items-center gap-3 rounded-2xl border-2 px-3 py-2.5 text-left text-sm font-extrabold uppercase tracking-wider transition-colors ${view === n.id ? "border-info-light bg-info-light text-info-dark" : "border-transparent text-ink-muted hover:bg-soft"}`}
            >
              {n.icon({ size: 24 })} {n.label}
            </button>
          ))}
        </nav>
        <div className="mt-auto">
          <div className="relative">
            <button type="button" onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen} aria-haspopup="menu" className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 hover:bg-soft">
              <Avatar name={user.displayName} color={user.avatarColor} size={40} />
              <span className="min-w-0 text-left">
                <span className="block truncate font-extrabold text-ink">{user.displayName}</span>
                <span className="block truncate text-xs font-bold text-ink-muted">@{user.username}</span>
              </span>
            </button>
            {menuOpen && (
              <div role="menu" className="animate-pop absolute bottom-full left-0 mb-2 w-56 rounded-2xl border-2 border-line bg-white p-2 shadow-xl">
                <button type="button" role="menuitem" className="w-full rounded-xl px-3 py-2 text-left font-bold text-ink hover:bg-soft" onClick={() => { setMenuOpen(false); setView("profile"); }}>Profile</button>
                <button type="button" role="menuitem" className="w-full rounded-xl px-3 py-2 text-left font-bold text-ink hover:bg-soft" onClick={() => { setMenuOpen(false); setView("settings"); }}>Settings</button>
                <button type="button" role="menuitem" className="w-full rounded-xl px-3 py-2 text-left font-bold text-danger hover:bg-danger-light" onClick={() => void logout()}>Log out</button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="fixed inset-x-0 top-0 z-40 flex items-center justify-between border-b-2 border-line bg-white px-4 py-2 lg:hidden">
        <span className="flex items-center gap-2"><OwlMark size={32} /><span className="text-xl font-extrabold text-brand">lingua</span></span>
        <span className="flex items-center gap-4">
          <CounterPill icon={<GemIcon size={20} />} value={user.gems} colorClass="text-info" label="Gems" />
          <CounterPill icon={<HeartIcon size={20} />} value={user.hearts} colorClass="text-danger" label="Hearts" />
          <CounterPill icon={<FlameIcon size={20} />} value={user.streak} colorClass="text-warn" label="Streak" />
        </span>
      </div>

      <main className="min-w-0 flex-1 pb-24 pt-16 lg:pb-10 lg:pt-0">
        <div className="mx-auto flex w-full max-w-6xl gap-8 px-4">
          <div className="min-w-0 flex-1">
            {/* Top counters (desktop) */}
            <div className="sticky top-0 z-30 hidden items-center justify-end gap-6 bg-white/95 py-3 backdrop-blur lg:flex" aria-label="Your stats">
              {activeCourse && (
                <button type="button" onClick={() => setView("courses")} className="mr-auto inline-flex items-center gap-2" aria-label={`Learning ${activeCourse.name}, change course`}>
                  <span className="inline-flex h-9 w-12 items-center justify-center rounded-lg text-sm font-extrabold text-white" style={{ backgroundColor: activeCourse.flagColor }}>{activeCourse.flagBadge}</span>
                  <span className="font-extrabold text-ink">{activeCourse.name}</span>
                </button>
              )}
              <CounterPill icon={<GemIcon size={22} />} value={user.gems} colorClass="text-info" label="Gems" />
              <CounterPill icon={<HeartIcon size={22} />} value={user.hearts} colorClass="text-danger" label="Hearts" />
              <CounterPill icon={<FlameIcon size={22} />} value={user.streak} colorClass="text-warn" label="Day streak" />
              <CounterPill icon={<StarIcon size={22} />} value={user.xp} colorClass="text-gold" label="Total XP" />
            </div>

            {loading ? (
              <div className="space-y-4 py-6" aria-label="Loading">
                <Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" />
              </div>
            ) : error ? (
              <div className="py-16 text-center">
                <p className="font-extrabold text-danger">{error}</p>
                <ChunkyButton className="mt-4" onClick={() => void loadAll()}>Retry</ChunkyButton>
              </div>
            ) : view === "learn" ? (
              <LearnView path={path} onStart={(id, mode) => void startLesson(id, mode)} />
            ) : view === "leaderboard" ? (
              <LeaderboardView entries={leaderboard} league={user.league} />
            ) : view === "quests" ? (
              <QuestsView quests={quests} onClaim={(id) => void claimQuest(id)} />
            ) : view === "shop" ? (
              <ShopView items={shopItems} gems={user.gems} hearts={user.hearts} freezes={user.streakFreezes} onBuy={(id) => void buy(id)} />
            ) : view === "profile" ? (
              <ProfileView user={user} onSaved={(u) => setUser(u)} push={push} />
            ) : view === "courses" ? (
              <CoursesView courses={courses} activeId={user.activeCourseId} query={courseQuery} setQuery={setCourseQuery} onSwitch={(id) => void switchCourse(id)} />
            ) : (
              <SettingsView user={user} courses={courses} onSaved={(u) => setUser(u)} push={push} onLogout={() => void logout()} />
            )}
          </div>

          {/* Right rail */}
          <aside className="sticky top-0 hidden h-fit w-80 shrink-0 space-y-4 py-3 xl:block" aria-label="Leaderboard and quests">
            <Card>
              <div className="flex items-center justify-between">
                <h2 className="font-extrabold text-ink">Leaderboard</h2>
                <button type="button" className="text-sm font-extrabold uppercase text-info" onClick={() => setView("leaderboard")}>View all</button>
              </div>
              <p className="text-xs font-bold text-ink-muted">{user.league} League · Weekly XP</p>
              <ol className="mt-3 space-y-1">
                {leaderboard.slice(0, 5).map((e) => (
                  <li key={e.userId} className={`flex items-center gap-2 rounded-xl px-2 py-1.5 ${e.isYou ? "bg-info-light" : ""}`}>
                    <span className="w-6 text-center font-extrabold text-ink-muted">{e.rank}</span>
                    <Avatar name={e.displayName} color={e.avatarColor} size={32} />
                    <span className="min-w-0 flex-1 truncate font-bold text-ink">{e.displayName}{e.isYou ? " (You)" : ""}</span>
                    <span className="font-extrabold text-ink-muted">{e.weeklyXp} XP</span>
                  </li>
                ))}
              </ol>
            </Card>
            <Card>
              <div className="flex items-center justify-between">
                <h2 className="font-extrabold text-ink">Daily Quests</h2>
                <button type="button" className="text-sm font-extrabold uppercase text-info" onClick={() => setView("quests")}>View all</button>
              </div>
              <div className="mt-3 space-y-3">
                {quests.slice(0, 2).map((q) => (
                  <div key={q.id}>
                    <div className="flex justify-between text-sm font-bold"><span className="text-ink">{q.title}</span><span className="text-ink-muted">{q.progress}/{q.target}</span></div>
                    <div className="mt-1"><ProgressBar value={q.progress} max={q.target} color="#ffc800" /></div>
                  </div>
                ))}
              </div>
            </Card>
            <Card>
              <h2 className="font-extrabold text-ink">Shop</h2>
              <p className="mt-1 text-sm font-bold text-ink-muted">Refill hearts, grab a streak freeze, or try a new outfit.</p>
              <ChunkyButton variant="secondary" className="mt-3 w-full" onClick={() => setView("shop")}>Visit Shop</ChunkyButton>
            </Card>
          </aside>
        </div>
      </main>

      {/* Mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t-2 border-line bg-white py-2 lg:hidden" aria-label="Main navigation">
        {NAV.slice(0, 5).map((n) => (
          <button key={n.id} type="button" onClick={() => setView(n.id)} aria-current={view === n.id ? "page" : undefined} aria-label={n.label} className={`rounded-xl p-2 ${view === n.id ? "bg-info-light text-info-dark" : "text-ink-muted"}`}>
            {n.icon({ size: 26 })}
          </button>
        ))}
      </nav>
      <ToastStack toasts={toasts} />
    </div>
  );
}

function LearnView({ path, onStart }: { path: PathData | null; onStart: (id: string, mode: "learn" | "practice") => void }) {
  if (!path) return <p className="py-10 text-center font-bold text-ink-muted">No course selected. Pick one in Courses.</p>;
  const offsets = [0, 42, 56, 42, 0, -42, -56, -42];
  let nodeIdx = 0;
  return (
    <div className="py-2">
      {path.units.map((unit) => (
        <section key={unit.id} className="mb-10" aria-label={unit.title}>
          <div className="flex items-center justify-between rounded-2xl px-4 py-3 text-white" style={{ backgroundColor: unit.color }}>
            <div>
              <h2 className="text-lg font-extrabold">{unit.title}</h2>
              <p className="text-sm font-bold opacity-90">{unit.guideText}</p>
            </div>
            <span className="hidden rounded-xl bg-white/20 p-2 sm:block" aria-hidden="true"><BookIcon size={26} /></span>
          </div>
          <div className="mt-6 flex flex-col items-center gap-4">
            {unit.lessons.map((lesson) => {
              const offset = offsets[nodeIdx++ % offsets.length];
              const isCurrent = lesson.state === "current";
              const isDone = lesson.state === "completed";
              const isLocked = lesson.state === "locked";
              const bg = isLocked ? "#e5e5e5" : isDone ? "#ffc800" : unit.color;
              const edge = isLocked ? "#afafaf" : isDone ? "#e0a800" : unit.color;
              return (
                <div key={lesson.id} className="relative flex flex-col items-center" style={{ transform: `translateX(${offset}px)` }}>
                  {isCurrent && (
                    <span className="animate-pop absolute -top-9 z-10 rounded-xl border-2 border-line bg-white px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-brand-dark shadow-sm">
                      Start
                      <span className="absolute left-1/2 top-full h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border-b-2 border-r-2 border-line bg-white" />
                    </span>
                  )}
                  <button
                    type="button" disabled={isLocked}
                    onClick={() => onStart(lesson.id, isDone ? "practice" : "learn")}
                    aria-label={isLocked ? `${lesson.title} (locked)` : `${lesson.title}${isDone ? " — practice" : ""}`}
                    title={lesson.title}
                    className="node-3d relative flex h-16 w-16 items-center justify-center rounded-full text-white disabled:cursor-not-allowed"
                    style={{ backgroundColor: bg, borderBottomColor: edge }}
                  >
                    {isLocked ? <LockIcon size={26} /> : isDone ? <CheckIcon size={28} /> : <StarIcon size={28} />}
                    {lesson.crownLevel > 0 && (
                      <span className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-gold text-white" aria-label={`Crown level ${lesson.crownLevel}`}>
                        <CrownIcon size={15} />
                      </span>
                    )}
                  </button>
                  <span className="mt-1.5 max-w-[140px] truncate text-center text-sm font-extrabold text-ink">{lesson.title}</span>
                  {isDone && <span className="text-xs font-bold text-ink-muted">Crown {lesson.crownLevel} · tap to practice</span>}
                </div>
              );
            })}
          </div>
        </section>
      ))}
      <p className="pb-6 text-center text-sm font-bold text-ink-muted">{path.completedCount} of {path.totalLessons} lessons complete in {path.course.name}</p>
    </div>
  );
}

function LeaderboardView({ entries, league }: { entries: LeaderboardEntry[]; league: string }) {
  return (
    <div className="py-4">
      <h1 className="text-2xl font-extrabold text-ink">Leaderboard</h1>
      <p className="font-bold text-ink-muted">{league} League · earn XP this week to climb. Top learners:</p>
      <ol className="mt-4 space-y-1">
        {entries.map((e) => (
          <li key={e.userId} className={`flex items-center gap-3 rounded-2xl border-2 px-3 py-2.5 ${e.isYou ? "border-info bg-info-light" : "border-transparent hover:bg-soft"}`}>
            <span className="w-8 text-center text-lg font-extrabold text-ink-muted">{e.rank}</span>
            <Avatar name={e.displayName} color={e.avatarColor} size={44} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-extrabold text-ink">{e.displayName}{e.isYou ? " (You)" : ""}</span>
              <span className="block text-xs font-bold text-ink-muted">@{e.username} · {e.league} · {e.streak} day streak</span>
            </span>
            <span className="font-extrabold text-ink">{e.weeklyXp} XP</span>
          </li>
        ))}
      </ol>
      {entries.length === 0 && <p className="py-8 text-center font-bold text-ink-muted">No learners yet this week.</p>}
    </div>
  );
}

function QuestsView({ quests, onClaim }: { quests: Quest[]; onClaim: (id: string) => void }) {
  return (
    <div className="py-4">
      <h1 className="text-2xl font-extrabold text-ink">Daily Quests</h1>
      <p className="font-bold text-ink-muted">Complete goals to earn gems. Quests reset daily.</p>
      <div className="mt-4 space-y-3">
        {quests.map((q) => (
          <Card key={q.id}>
            <div className="flex items-center gap-3">
              <span className="rounded-2xl bg-gold/20 p-3 text-gold"><TargetIcon size={28} /></span>
              <div className="min-w-0 flex-1">
                <p className="font-extrabold text-ink">{q.title}</p>
                <p className="text-sm font-bold text-ink-muted">Reward: {q.rewardGems} gems</p>
                <div className="mt-2"><ProgressBar value={q.progress} max={q.target} color="#ffc800" /></div>
                <p className="mt-1 text-xs font-bold text-ink-muted">{q.progress} / {q.target} XP</p>
              </div>
              {q.claimed ? (
                <span className="inline-flex items-center gap-1 font-extrabold text-brand-dark"><CheckIcon size={20} /> Claimed</span>
              ) : (
                <ChunkyButton variant={q.claimable ? "primary" : "secondary"} disabled={!q.claimable} onClick={() => onClaim(q.id)}>Claim</ChunkyButton>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

function ShopView({ items, gems, hearts, freezes, onBuy }: { items: ShopItem[]; gems: number; hearts: number; freezes: number; onBuy: (id: string) => void }) {
  return (
    <div className="py-4">
      <h1 className="text-2xl font-extrabold text-ink">Shop</h1>
      <p className="font-bold text-ink-muted">You have <span className="text-info">{gems} gems</span> · {hearts} hearts · {freezes} streak freeze(s). Simulated purchases — no real money.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <Card key={item.id}>
            <p className="font-extrabold text-ink">{item.name}</p>
            <p className="mt-1 text-sm font-bold text-ink-muted">{item.description}</p>
            <div className="mt-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1 font-extrabold text-info"><GemIcon size={18} /> {item.priceGems}</span>
              {item.owned ? (
                <span className="inline-flex items-center gap-1 font-extrabold text-brand-dark"><CheckIcon size={18} /> Owned</span>
              ) : (
                <ChunkyButton variant="secondary" disabled={gems < item.priceGems} onClick={() => onBuy(item.id)}>Buy</ChunkyButton>
              )}
            </div>
            {gems < item.priceGems && !item.owned && <p className="mt-1 text-xs font-bold text-danger">Not enough gems — finish lessons and quests to earn more.</p>}
          </Card>
        ))}
      </div>
    </div>
  );
}

function ProfileView({ user, onSaved, push }: { user: ApiUser; onSaved: (u: ApiUser) => void; push: (m: string, k?: "success" | "error") => void }) {
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  useEffect(() => {
    let cancelled = false;
    apiGet<{ achievements: Achievement[] }>("/api/achievements")
      .then((d) => { if (!cancelled) setAchievements(d.achievements); })
      .catch(() => { /* shelf stays empty on failure */ });
    return () => { cancelled = true; };
  }, []);
  const [name, setName] = useState(user.displayName);
  const [color, setColor] = useState(user.avatarColor);
  const [saving, setSaving] = useState(false);
  const [syncedKey, setSyncedKey] = useState(`${user.displayName}|${user.avatarColor}`);
  const propKey = `${user.displayName}|${user.avatarColor}`;
  if (propKey !== syncedKey) {
    setSyncedKey(propKey);
    setName(user.displayName);
    setColor(user.avatarColor);
  }

  async function save() {
    setSaving(true);
    try {
      const res = await apiPatch<{ user: ApiUser }>("/api/profile", { displayName: name.trim(), avatarColor: color });
      onSaved(res.user);
      push("Profile saved", "success");
    } catch (e) {
      push(e instanceof Error ? e.message : "Could not save", "error");
    } finally { setSaving(false); }
  }

  const stats = [
    { label: "Total XP", value: user.xp, cls: "text-gold border-gold" },
    { label: "Day Streak", value: user.streak, cls: "text-warn border-warn" },
    { label: "Lessons", value: user.lessonsCompleted, cls: "text-brand border-brand" },
    { label: "Accuracy", value: `${user.accuracy}%`, cls: "text-danger border-danger" },
    { label: "Gems", value: user.gems, cls: "text-info border-info" },
    { label: "League", value: user.league, cls: "text-ink border-line" },
  ];

  return (
    <div className="py-4">
      <h1 className="text-2xl font-extrabold text-ink">Profile</h1>
      <div className="mt-4 flex items-center gap-4">
        <Avatar name={name || user.displayName} color={color} size={72} />
        <div>
          <p className="text-xl font-extrabold text-ink">{user.displayName}</p>
          <p className="font-bold text-ink-muted">@{user.username} · {user.email}</p>
          <p className="text-sm font-bold text-ink-muted">{user.streakFreezes} streak freeze(s) · {user.hearts} hearts</p>
        </div>
      </div>
      <div className="mt-6 grid grid-cols-3 gap-3">
        {stats.map((s) => (
          <div key={s.label} className={`rounded-2xl border-2 bg-white p-3 text-center ${s.cls}`}>
            <p className="text-xs font-extrabold uppercase tracking-wider opacity-80">{s.label}</p>
            <p className="text-xl font-extrabold text-ink">{s.value}</p>
          </div>
        ))}
      </div>
      <Card className="mt-6">
        <div className="flex items-center justify-between">
          <h2 className="font-extrabold text-ink">Achievements</h2>
          <span className="text-sm font-extrabold text-ink-muted">{achievements.filter((a) => a.unlocked).length} / {achievements.length} unlocked</span>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {achievements.map((a) => (
            <div key={a.id} className={`flex items-start gap-3 rounded-2xl border-2 px-3 py-3 ${a.unlocked ? "border-gold bg-white" : "border-line bg-soft opacity-70"}`}>
              <span className={a.unlocked ? "text-gold" : "text-ink-muted"} aria-hidden="true"><MedalIcon size={30} /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-extrabold text-ink">{a.title}</span>
                <span className="block text-sm font-bold text-ink-muted">{a.description}</span>
                {a.unlocked ? (
                  <span className="mt-1 block text-xs font-extrabold text-brand-dark">
                    Unlocked {a.unlockedAt ? new Date(a.unlockedAt).toLocaleDateString() : ""} · +{a.rewardGems} gems
                  </span>
                ) : (
                  <span className="mt-1 block">
                    <ProgressBar value={a.progress} max={a.target} color="#ffc800" />
                    <span className="mt-1 block text-xs font-bold text-ink-muted">{a.progress} / {a.target} · reward {a.rewardGems} gems</span>
                  </span>
                )}
              </span>
            </div>
          ))}
        </div>
        {achievements.length === 0 && <p className="mt-2 text-sm font-bold text-ink-muted">Loading achievements…</p>}
      </Card>
      <Card className="mt-6">
        <h2 className="font-extrabold text-ink">Edit profile</h2>
        <label htmlFor="display-name" className="mt-3 block text-sm font-extrabold text-ink">Display name</label>
        <input id="display-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className="mt-1 w-full rounded-2xl border-2 border-line bg-soft px-4 py-3 font-bold text-ink outline-none focus:border-info" />
        <p className="mt-4 text-sm font-extrabold text-ink">Avatar color</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {AVATAR_COLORS.map((c) => (
            <button key={c} type="button" onClick={() => setColor(c)} aria-label={`Avatar color ${c}`} aria-pressed={color === c} className={`h-10 w-10 rounded-full border-4 ${color === c ? "border-ink" : "border-transparent"}`} style={{ backgroundColor: c }} />
          ))}
        </div>
        <p className="mt-1 text-xs font-bold text-ink-muted">Some colors unlock as outfits in the Shop.</p>
        <ChunkyButton className="mt-4" disabled={saving || !name.trim()} onClick={() => void save()}>{saving ? "Saving…" : "Save changes"}</ChunkyButton>
      </Card>
    </div>
  );
}

function CoursesView({ courses, activeId, query, setQuery, onSwitch }: { courses: Course[]; activeId: string | null; query: string; setQuery: (q: string) => void; onSwitch: (id: string) => void }) {
  const filtered = query.trim().length >= 2 ? courses.filter((c) => `${c.name} ${c.nativeName} ${c.slug}`.toLowerCase().includes(query.trim().toLowerCase())) : courses;
  return (
    <div className="py-4">
      <h1 className="text-2xl font-extrabold text-ink">Courses</h1>
      <p className="font-bold text-ink-muted">Choose a language to learn. Progress is saved per course path.</p>
      <label htmlFor="course-search" className="sr-only">Search courses</label>
      <input id="course-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search courses…" className="mt-4 w-full rounded-2xl border-2 border-line bg-soft px-4 py-3 font-bold text-ink outline-none focus:border-info" />
      <div className="mt-4 space-y-3">
        {filtered.map((c) => (
          <Card key={c.id}>
            <div className="flex items-center gap-4">
              <span className="inline-flex h-14 w-20 shrink-0 items-center justify-center rounded-2xl text-lg font-extrabold text-white" style={{ backgroundColor: c.flagColor }}>{c.flagBadge}</span>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-extrabold text-ink">{c.name} <span className="text-sm font-bold text-ink-muted">({c.nativeName})</span></p>
                <p className="text-sm font-bold text-ink-muted">{c.description}</p>
                <p className="text-xs font-bold text-ink-muted">{c.unitCount} units · {c.lessonCount} lessons · {(c.learners / 1000).toFixed(0)}k learners</p>
              </div>
              {c.id === activeId ? (
                <span className="inline-flex items-center gap-1 font-extrabold text-brand-dark"><CheckIcon size={20} /> Active</span>
              ) : (
                <ChunkyButton variant="secondary" onClick={() => onSwitch(c.id)}>Switch</ChunkyButton>
              )}
            </div>
          </Card>
        ))}
        {filtered.length === 0 && <p className="py-8 text-center font-bold text-ink-muted">No courses match “{query}”.</p>}
      </div>
    </div>
  );
}

function SettingsView({ user, courses, onSaved, push, onLogout }: { user: ApiUser; courses: Course[]; onSaved: (u: ApiUser) => void; push: (m: string, k?: "success" | "error") => void; onLogout: () => void }) {
  const [goal, setGoal] = useState(user.dailyGoal);
  const [sound, setSound] = useState(user.soundEnabled);
  const [courseId, setCourseId] = useState(user.activeCourseId ?? "");
  const [saving, setSaving] = useState(false);
  const [syncedKey, setSyncedKey] = useState(`${user.dailyGoal}|${user.soundEnabled}|${user.activeCourseId ?? ""}`);
  const propKey = `${user.dailyGoal}|${user.soundEnabled}|${user.activeCourseId ?? ""}`;
  if (propKey !== syncedKey) {
    setSyncedKey(propKey);
    setGoal(user.dailyGoal);
    setSound(user.soundEnabled);
    setCourseId(user.activeCourseId ?? "");
  }

  async function save() {
    setSaving(true);
    try {
      const res = await apiPatch<{ user: ApiUser }>("/api/settings", { dailyGoal: goal, soundEnabled: sound, ...(courseId ? { courseId } : {}) });
      onSaved(res.user);
      push("Settings saved", "success");
    } catch (e) {
      push(e instanceof Error ? e.message : "Could not save", "error");
    } finally { setSaving(false); }
  }

  return (
    <div className="py-4">
      <h1 className="text-2xl font-extrabold text-ink">Settings</h1>
      <Card className="mt-4">
        <h2 className="font-extrabold text-ink">Learning</h2>
        <label htmlFor="daily-goal" className="mt-3 block text-sm font-extrabold text-ink">Daily XP goal</label>
        <select id="daily-goal" value={goal} onChange={(e) => setGoal(Number(e.target.value))} className="mt-1 w-full rounded-2xl border-2 border-line bg-soft px-4 py-3 font-bold text-ink outline-none focus:border-info">
          {[5, 10, 20, 30, 50].map((g) => <option key={g} value={g}>{g} XP per day</option>)}
        </select>
        <label htmlFor="course-select" className="mt-4 block text-sm font-extrabold text-ink">Learning language</label>
        <select id="course-select" value={courseId} onChange={(e) => setCourseId(e.target.value)} className="mt-1 w-full rounded-2xl border-2 border-line bg-soft px-4 py-3 font-bold text-ink outline-none focus:border-info">
          {courses.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.nativeName})</option>)}
        </select>
        <label className="mt-4 flex items-center justify-between rounded-2xl border-2 border-line px-4 py-3">
          <span>
            <span className="block font-extrabold text-ink">Sound effects</span>
            <span className="block text-xs font-bold text-ink-muted">Simulated — no audio files are played.</span>
          </span>
          <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} aria-label="Sound effects" className="h-6 w-6 accent-[#58cc02]" />
        </label>
        <ChunkyButton className="mt-4" disabled={saving} onClick={() => void save()}>{saving ? "Saving…" : "Save settings"}</ChunkyButton>
      </Card>
      <Card className="mt-4">
        <h2 className="font-extrabold text-ink">Account</h2>
        <p className="mt-1 text-sm font-bold text-ink-muted">Signed in as {user.email}</p>
        <ChunkyButton variant="danger" className="mt-3" onClick={onLogout}>Log out</ChunkyButton>
      </Card>
    </div>
  );
}
