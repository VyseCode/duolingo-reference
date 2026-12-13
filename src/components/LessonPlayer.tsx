"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiPost, type AnswerData, type StartData } from "./api";
import { ChunkyButton, ProgressBar } from "./ui";
import { CheckIcon, HeartIcon, SpeakerIcon, XIcon } from "./icons";

interface Props {
  start: StartData;
  onExit: () => void;
  onFinished: (completion: NonNullable<AnswerData["completion"]>, hearts: number) => void;
  onHeartsChange: (hearts: number) => void;
}

export default function LessonPlayer({ start, onExit, onFinished, onHeartsChange }: Props) {
  const [index, setIndex] = useState(start.currentIndex);
  const [selected, setSelected] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [matched, setMatched] = useState<string[]>([]);
  const [leftPick, setLeftPick] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ correct: boolean; answer: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const exercise = start.exercises[index];
  const total = start.exercises.length;

  const shuffledOptions = useMemo(() => {
    if (!exercise || exercise.type !== "multiple-choice" && exercise.type !== "listening" && exercise.type !== "fill-blank") return [];
    const arr = [...exercise.options];
    let seed = exercise.id.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
    for (let i = arr.length - 1; i > 0; i--) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      const j = seed % (i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }, [exercise]);

  const shuffledRights = useMemo(() => {
    if (!exercise || exercise.type !== "matching") return [];
    const arr = exercise.pairs.map((p) => p.right);
    let seed = exercise.id.split("").reduce((a, c) => a + c.charCodeAt(0), 7);
    for (let i = arr.length - 1; i > 0; i--) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      const j = seed % (i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }, [exercise]);

  const resetExercise = useCallback(() => {
    setSelected(null); setTyped(""); setMatched([]); setLeftPick(null); setFeedback(null); setShowTranscript(false); setError(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const t = window.setTimeout(() => { if (!cancelled) resetExercise(); }, 0);
    return () => { cancelled = true; window.clearTimeout(t); };
  }, [index, resetExercise]);

  const currentAnswer = (): string | string[] | null => {
    if (!exercise) return null;
    if (exercise.type === "translate") return typed.trim() ? typed.trim() : null;
    if (exercise.type === "matching") return matched.length === exercise.pairs.length ? matched : null;
    return selected;
  };

  async function check() {
    if (!exercise || busy) return;
    const ans = currentAnswer();
    if (ans === null) return;
    setBusy(true); setError(null);
    try {
      const res = await apiPost<AnswerData>(`/api/attempts/${start.attemptId}/answer`, { exerciseId: exercise.id, answer: ans });
      onHeartsChange(res.hearts);
      if (res.finished && res.completion) {
        onFinished(res.completion, res.hearts);
        return;
      }
      setFeedback({ correct: res.correct, answer: res.correctAnswer });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  function next() {
    setIndex((i) => Math.min(total - 1, i + 1));
  }

  function pickRight(right: string) {
    if (!exercise || !leftPick || feedback) return;
    setMatched((m) => [...m, `${leftPick}=${right}`]);
    setLeftPick(null);
  }

  if (!exercise) {
    return <div className="mx-auto max-w-xl px-4 py-16 text-center font-bold">Lesson complete.</div>;
  }

  const canCheck = !feedback && currentAnswer() !== null && !busy;

  return (
    <div className="mx-auto flex min-h-[70vh] w-full max-w-2xl flex-col px-4 py-6">
      <div className="flex items-center gap-4">
        <button type="button" onClick={onExit} aria-label="Exit lesson" className="text-ink-muted hover:text-ink">
          <XIcon size={26} />
        </button>
        <div className="flex-1">
          <ProgressBar value={index} max={total} />
        </div>
        <span className="inline-flex items-center gap-1 font-extrabold text-danger" aria-label="Hearts">
          <HeartIcon size={22} /> {start.mode === "practice" ? "∞" : ""}
        </span>
        <span className="text-sm font-bold text-ink-muted">{index + 1} / {total}</span>
      </div>

      <p className="mt-6 text-center text-sm font-extrabold uppercase tracking-widest text-ink-muted">{start.lessonTitle}</p>

      <div className="mt-4 flex-1">
        {exercise.type === "listening" && (
          <div className="mb-6 rounded-2xl border-2 border-line bg-soft p-4 text-center">
            <button type="button" onClick={() => setShowTranscript((s) => !s)} className="inline-flex items-center gap-2 font-extrabold text-info" aria-expanded={showTranscript}>
              <SpeakerIcon size={28} /> {showTranscript ? "Hide transcript" : "Show transcript (simulated audio)"}
            </button>
            {showTranscript && <p className="mt-3 text-lg font-bold text-ink">“{exercise.transcript}”</p>}
            <p className="mt-1 text-xs font-bold text-ink-muted">Simulated listening — no audio is played.</p>
          </div>
        )}

        <h2 className="text-xl font-extrabold text-ink sm:text-2xl">{exercise.prompt}</h2>
        {exercise.promptTranslation && <p className="mt-1 text-sm font-bold text-ink-muted">{exercise.promptTranslation}</p>}

        {(exercise.type === "multiple-choice" || exercise.type === "listening") && (
          <div className="mt-6 grid gap-3">
            {shuffledOptions.map((opt) => (
              <button
                key={opt} type="button" disabled={Boolean(feedback)} onClick={() => setSelected(opt)}
                className={`chunky rounded-2xl border-2 px-4 py-3 text-left font-bold ${selected === opt ? "border-info bg-info-light text-info-dark" : "border-line bg-white text-ink hover:bg-soft"}`}
                style={{ borderBottomColor: selected === opt ? "#1899d6" : "#e5e5e5" }}
                aria-pressed={selected === opt}
              >
                {opt}
              </button>
            ))}
          </div>
        )}

        {exercise.type === "fill-blank" && (
          <div className="mt-6 flex flex-wrap gap-2">
            {shuffledOptions.map((opt) => (
              <button
                key={opt} type="button" disabled={Boolean(feedback)} onClick={() => setSelected(opt)}
                className={`chunky rounded-2xl border-2 px-4 py-3 font-bold ${selected === opt ? "border-info bg-info-light text-info-dark" : "border-line bg-white text-ink hover:bg-soft"}`}
                style={{ borderBottomColor: selected === opt ? "#1899d6" : "#e5e5e5" }}
                aria-pressed={selected === opt}
              >
                {opt}
              </button>
            ))}
          </div>
        )}

        {exercise.type === "translate" && (
          <div className="mt-6">
            <label htmlFor="translate-input" className="sr-only">Your translation</label>
            <input
              id="translate-input" value={typed} disabled={Boolean(feedback)}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && canCheck) void check(); }}
              placeholder="Type your translation…"
              className="w-full rounded-2xl border-2 border-line bg-soft px-4 py-3 text-lg font-bold text-ink outline-none focus:border-info"
            />
            <p className="mt-2 text-xs font-bold text-ink-muted">Accents and capitalization don&apos;t matter.</p>
          </div>
        )}

        {exercise.type === "matching" && (
          <div className="mt-6 grid grid-cols-2 gap-6">
            <div className="grid gap-2">
              {exercise.pairs.map((p) => {
                const used = matched.some((m) => m.startsWith(`${p.left}=`));
                return (
                  <button key={p.left} type="button" disabled={used || Boolean(feedback)} onClick={() => setLeftPick(p.left)}
                    className={`chunky rounded-2xl border-2 px-3 py-3 font-bold ${leftPick === p.left ? "border-info bg-info-light text-info-dark" : "border-line bg-white text-ink"} ${used ? "opacity-35" : ""}`}
                    style={{ borderBottomColor: leftPick === p.left ? "#1899d6" : "#e5e5e5" }} aria-pressed={leftPick === p.left}>
                    {p.left}
                  </button>
                );
              })}
            </div>
            <div className="grid gap-2">
              {shuffledRights.map((r) => {
                const used = matched.some((m) => m.endsWith(`=${r}`));
                return (
                  <button key={r} type="button" disabled={used || !leftPick || Boolean(feedback)} onClick={() => pickRight(r)}
                    className={`chunky rounded-2xl border-2 px-3 py-3 font-bold ${used ? "border-brand bg-brand-light text-brand-dark opacity-60" : "border-line bg-white text-ink hover:bg-soft"}`}
                    style={{ borderBottomColor: used ? "#58a700" : "#e5e5e5" }}>
                    {r}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {error && <p role="alert" className="mt-4 rounded-2xl bg-danger-light px-4 py-3 text-center font-bold text-danger-dark">{error}</p>}

      {feedback ? (
        <div className={`animate-slide-up mt-6 rounded-2xl p-4 ${feedback.correct ? "bg-brand-light" : "bg-danger-light"}`} role="status">
          <p className={`flex items-center gap-2 text-lg font-extrabold ${feedback.correct ? "text-brand-dark" : "text-danger-dark"}`}>
            <CheckIcon size={22} /> {feedback.correct ? "Excellent!" : "Correct answer:"}
          </p>
          {!feedback.correct && <p className="mt-1 font-bold text-ink">{feedback.answer}</p>}
          <div className="mt-3 flex justify-end">
            <ChunkyButton onClick={next} variant={feedback.correct ? "primary" : "danger"}>Continue</ChunkyButton>
          </div>
        </div>
      ) : (
        <div className="mt-6 flex items-center justify-between border-t-2 border-line pt-4">
          <ChunkyButton variant="secondary" onClick={onExit}>Skip</ChunkyButton>
          <ChunkyButton onClick={() => void check()} disabled={!canCheck}>
            {busy ? "Checking…" : "Check"}
          </ChunkyButton>
        </div>
      )}
    </div>
  );
}
