"use client";
import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";

type Variant = "primary" | "secondary" | "danger" | "info" | "ghost";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand text-white border-brand-dark hover:brightness-105",
  secondary: "bg-white text-info border-line hover:bg-soft",
  danger: "bg-danger text-white border-danger-dark hover:brightness-105",
  info: "bg-info text-white border-info-dark hover:brightness-105",
  ghost: "bg-transparent text-ink-muted border-transparent hover:bg-soft",
};

export function ChunkyButton({ variant = "primary", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...props}
      className={`chunky inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold uppercase tracking-wider disabled:cursor-not-allowed ${VARIANTS[variant]} ${className}`}
    />
  );
}

export function Avatar({ name, color, size = 40 }: { name: string; color: string; size?: number }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-extrabold text-white"
      style={{ width: size, height: size, backgroundColor: color, fontSize: size * 0.38 }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

export function CounterPill({ icon, value, colorClass, label }: { icon: ReactNode; value: number | string; colorClass: string; label: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 font-extrabold ${colorClass}`} aria-label={`${label}: ${value}`}>
      {icon}
      <span>{value}</span>
    </span>
  );
}

export function ProgressBar({ value, max, color = "#58cc02" }: { value: number; max: number; color?: string }) {
  const pct = max <= 0 ? 0 : Math.min(100, Math.round((value / max) * 100));
  return (
    <div className="h-4 w-full overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-all duration-300" style={{ width: `${pct}%`, backgroundColor: color }} />
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border-2 border-line bg-white p-4 ${className}`}>{children}</section>;
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-soft ${className}`} aria-hidden="true" />;
}

let toastId = 0;
export interface ToastItem { id: number; message: string; kind: "success" | "error" }
export function useToasts() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const push = (message: string, kind: "success" | "error" = "success") => {
    const id = ++toastId;
    setToasts((t) => [...t, { id, message, kind }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  };
  return { toasts, push };
}

export function ToastStack({ toasts }: { toasts: ToastItem[] }) {
  return (
    <div className="pointer-events-none fixed bottom-20 left-1/2 z-50 flex w-full max-w-md -translate-x-1/2 flex-col items-center gap-2 px-4" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} role="status" className={`animate-pop rounded-2xl px-4 py-3 text-sm font-bold text-white shadow-lg ${t.kind === "error" ? "bg-danger" : "bg-brand"}`}>
          {t.message}
        </div>
      ))}
    </div>
  );
}

export function useEscapeClose(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);
}
