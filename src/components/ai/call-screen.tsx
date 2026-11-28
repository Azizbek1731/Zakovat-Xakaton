"use client";

import { Bot, Hand, LoaderCircle, Mic, MicOff, Phone, PhoneOff } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { cn } from "@/lib/cn";

export type CallTurn = { role: "user" | "assistant"; content: string };

/** How long a pause must last before the patient's turn is considered finished. */
export const PATIENCE = [
  { id: "short", label: "Qisqa", ms: 1500 },
  { id: "medium", label: "Oʻrtacha", ms: 2500 },
  { id: "long", label: "Uzoq", ms: 3500 },
] as const;
export type PatienceId = (typeof PATIENCE)[number]["id"];
export const patienceMs = (id: PatienceId) => PATIENCE.find((p) => p.id === id)!.ms;

const PATIENCE_KEY = "neuroai.call.patience";
const BARGE_IN_KEY = "neuroai.call.bargeIn";

// Per-viewer conveniences: they must never break the call if storage is blocked.
export function loadPatience(): PatienceId {
  try {
    const saved = window.localStorage.getItem(PATIENCE_KEY);
    if (PATIENCE.some((p) => p.id === saved)) return saved as PatienceId;
  } catch {}
  return "medium";
}
export function savePatience(id: PatienceId) {
  try {
    window.localStorage.setItem(PATIENCE_KEY, id);
  } catch {}
}
/** Barge-in (talking over the companion) is only safe with headphones, so it is opt-in. */
export function loadBargeIn(): boolean {
  try {
    return window.localStorage.getItem(BARGE_IN_KEY) === "1";
  } catch {
    return false;
  }
}
export function saveBargeIn(on: boolean) {
  try {
    window.localStorage.setItem(BARGE_IN_KEY, on ? "1" : "0");
  } catch {}
}

export type CallVisual = "idle" | "listening" | "busy" | "speaking";

/** The full-screen call UI shared by the real-time (Gemini Live) and the classic call. */
export function CallScreen({
  mode,
  seconds,
  status,
  visual,
  ringRef,
  pauseBarRef,
  error,
  alert,
  caption,
  muted,
  onToggleMute,
  bargeIn,
  onToggleBargeIn,
  patience,
  onPatience,
  canInterrupt,
  onInterrupt,
  onClose,
}: {
  mode: string;
  seconds: number;
  status: string;
  visual: CallVisual;
  ringRef: Ref<HTMLSpanElement>;
  pauseBarRef?: Ref<HTMLDivElement>;
  error: string | null;
  alert: boolean;
  caption: CallTurn | null;
  muted: boolean;
  onToggleMute: () => void;
  bargeIn: boolean;
  onToggleBargeIn: (on: boolean) => void;
  patience: PatienceId;
  onPatience: (id: PatienceId) => void;
  canInterrupt: boolean;
  onInterrupt: () => void;
  onClose: () => void;
}) {
  const time = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <div role="dialog" aria-modal aria-label="Ovozli qoʻngʻiroq"
      className="fixed inset-0 z-50 flex flex-col items-center justify-between overflow-y-auto bg-[linear-gradient(160deg,#2a1838_0%,#3b1d4e_45%,#1d1430_100%)] px-6 py-8 text-white">
      <div className="flex w-full max-w-xl flex-col items-center gap-4">
        <div className="text-center">
          <div className="text-sm font-medium text-white/70">NeuroAI hamroh · {mode}</div>
          <div className="mt-1 font-mono text-lg tabular-nums text-white/90">{time}</div>
        </div>
        <div className="flex items-center gap-2 text-xs text-white/70">
          <span>Kutish vaqti:</span>
          <div role="radiogroup" aria-label="Gap tugadi deb hisoblashdan oldin kutish" className="flex rounded-full bg-white/10 p-0.5">
            {PATIENCE.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={patience === p.id} onClick={() => onPatience(p.id)}
                className={cn("rounded-full px-3 py-1 font-semibold transition-colors", patience === p.id ? "bg-white text-[#2a1838]" : "text-white/80 hover:text-white")}>
                {p.label} <span className="font-normal opacity-70">{String(p.ms / 1000).replace(".", ",")} s</span>
              </button>
            ))}
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-white/75">
          <input type="checkbox" checked={bargeIn} onChange={(e) => onToggleBargeIn(e.target.checked)} className="size-4 accent-[#e0457f]" />
          Quloqchin taqdim — hamroh gapirayotganda gapirib uni toʻxtata olay
        </label>
      </div>

      <div className="flex flex-col items-center">
        <div className="relative grid size-56 place-items-center">
          <span ref={ringRef} className={cn("absolute inset-6 rounded-full bg-[#e0457f]/25 transition-transform duration-75", visual !== "listening" && "opacity-0")} aria-hidden />
          {visual === "speaking" ? (
            <>
              <span className="absolute inset-4 animate-ping rounded-full bg-[#8a4fdc]/30" aria-hidden />
              <span className="absolute inset-10 animate-pulse rounded-full bg-[#8a4fdc]/40" aria-hidden />
            </>
          ) : null}
          <span className="relative grid size-32 place-items-center rounded-full bg-grad-brand shadow-[0_20px_60px_-15px_rgb(224_69_127/0.9)]">
            {visual === "busy" ? <LoaderCircle className="size-12 animate-spin" aria-hidden /> : <Bot className="size-14" aria-hidden />}
          </span>
        </div>
        <div className="mt-6 text-xl font-semibold" aria-live="polite">{muted ? "Mikrofon oʻchirilgan" : status}</div>
        {pauseBarRef ? (
          <div className="mt-3 w-56 opacity-0 transition-opacity" aria-hidden>
            <div className="text-center text-xs text-white/70">Davom etsangiz, tinglayman…</div>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/15">
              <div ref={pauseBarRef} className="h-full w-0 rounded-full bg-white/80" />
            </div>
          </div>
        ) : null}
        {error ? <div role="alert" className="mt-2 max-w-md text-center text-sm text-[#ffb3c7]">{error}</div> : null}
      </div>

      <div className="w-full max-w-xl">
        {alert ? (
          <a href="tel:103" className="mb-4 flex items-center justify-between rounded-2xl bg-[#d42d55] px-5 py-4 font-semibold">
            Xavfli belgi boʻlishi mumkin — darhol 103 <Phone className="size-5" aria-hidden />
          </a>
        ) : null}
        <div className="min-h-24 rounded-2xl bg-white/10 px-5 py-4 text-center backdrop-blur" aria-live="polite">
          {caption ? (
            <>
              <div className="text-xs font-semibold uppercase tracking-wider text-white/60">{caption.role === "user" ? "Siz" : "Hamroh"}</div>
              <div className="mt-1 text-xl leading-snug">{caption.content}</div>
            </>
          ) : null}
        </div>

        <div className="mt-8 flex items-center justify-center gap-6">
          <CallButton label={muted ? "Mikrofonni yoqish" : "Mikrofonni oʻchirish"} onClick={onToggleMute} active={muted}>
            {muted ? <MicOff className="size-6" aria-hidden /> : <Mic className="size-6" aria-hidden />}
          </CallButton>
          <button type="button" onClick={onClose} aria-label="Qoʻngʻiroqni tugatish"
            className="grid size-20 place-items-center rounded-full bg-[#e5484d] shadow-lg transition-transform hover:bg-[#d93d42] active:scale-95">
            <PhoneOff className="size-8" aria-hidden />
          </button>
          <CallButton label="Gapini boʻlish" onClick={onInterrupt} disabled={!canInterrupt}>
            <Hand className="size-6" aria-hidden />
          </CallButton>
        </div>
      </div>
    </div>
  );
}

function CallButton({
  label,
  onClick,
  active,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2">
      <button type="button" onClick={onClick} disabled={disabled} aria-label={label} aria-pressed={active}
        className={cn("grid size-14 place-items-center rounded-full transition-colors disabled:opacity-35",
          active ? "bg-white text-[#2a1838]" : "bg-white/15 hover:bg-white/25")}>
        {children}
      </button>
      <span className="text-xs text-white/70">{label}</span>
    </div>
  );
}
