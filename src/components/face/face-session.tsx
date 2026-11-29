"use client";

import {
  ArrowRight,
  Camera,
  Check,
  LoaderCircle,
  RotateCcw,
  ScanFace,
  Send,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Square,
  Volume2,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FaceExerciseResult } from "@/db/schema";
import { Badge, Button, buttonClass, Card } from "@/components/ui";
import { useSpeaker } from "@/lib/audio/use-speaker";
import { cn } from "@/lib/cn";
import { EASY_MODE_FACTOR, FACE_EXERCISES, type FaceExercise } from "@/lib/face/exercises";
import { readFrame, RepCounter, summarize, type Blendshapes } from "@/lib/face/scoring";
import { useBeep, useFaceTracker } from "@/lib/face/use-face-tracker";

type Phase = "intro" | "starting" | "calibrate" | "instruct" | "active" | "saving" | "summary";

type Live = {
  faceVisible: boolean;
  activation: number;
  left: number | null;
  right: number | null;
  hold: number;
  reps: number;
  secondsLeft: number;
  countdown: number;
};

type Outcome = {
  score: number;
  symmetry: number | null;
  sessionsToday: number;
  feedback: { text: string; token: string };
  report: { title: string; body: string; author: string; deliveredVia: string };
};

const CALIBRATE_MS = 3000;
const EXERCISE_TIMEOUT_MS = 45_000;
const INSTRUCT_MS = 3500;

const EMPTY_LIVE: Live = { faceVisible: false, activation: 0, left: null, right: null, hold: 0, reps: 0, secondsLeft: 45, countdown: 3 };

/**
 * Guided facial-exercise session: calibrates on the patient's neutral face,
 * then walks through each exercise with voice cues, counts held repetitions
 * from MediaPipe blendshapes, and files a report for the doctor at the end.
 */
export function FaceSession() {
  const [phase, setPhaseState] = useState<Phase>("intro");
  const [index, setIndex] = useState(0);
  const [live, setLive] = useState<Live>(EMPTY_LIVE);
  const [easyMode, setEasyMode] = useState(false);
  const [results, setResults] = useState<FaceExerciseResult[]>([]);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const phaseRef = useRef<Phase>("intro");
  const indexRef = useRef(0);
  const baselineRef = useRef<Blendshapes>({});
  const calibSamples = useRef<Blendshapes[]>([]);
  const phaseStartRef = useRef(0);
  const counterRef = useRef<RepCounter | null>(null);
  const resultsRef = useRef<FaceExerciseResult[]>([]);
  const sessionStartRef = useRef(0);
  const lastUiRef = useRef(0);
  const easyRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  // The tracker is created after the callbacks it calls, so they stop it through a ref.
  const stopTrackerRef = useRef<() => void>(() => {});
  const cameraRef = useRef<HTMLDivElement>(null);

  const { speak, speakText, active } = useSpeaker();
  const { unlock, beep } = useBeep();

  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    phaseStartRef.current = performance.now();
    setPhaseState(p);
  }, []);

  const later = useCallback((fn: () => void, ms: number) => {
    timersRef.current.push(window.setTimeout(fn, ms));
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  }, []);

  const save = useCallback(
    async (all: FaceExerciseResult[]) => {
      stopTrackerRef.current();
      setPhase("saving");
      setSaveError(null);
      const response = await fetch("/api/face/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          durationSec: Math.max(10, Math.round((performance.now() - sessionStartRef.current) / 1000)),
          easyMode: easyRef.current,
          results: all,
        }),
      }).catch(() => null);
      const data = await response?.json().catch(() => null);
      if (!response?.ok || !data) {
        setSaveError(data?.error ?? "Natijani saqlab boʻlmadi. Internetni tekshirib, qayta urinib koʻring.");
        setPhase("summary");
        return;
      }
      setOutcome(data);
      setPhase("summary");
      await speak("fc:done");
      await speakText("face-feedback", data.feedback.text, data.feedback.token);
    },
    [setPhase, speak, speakText],
  );

  const startExercise = useCallback(
    (i: number) => {
      const ex = FACE_EXERCISES[i];
      indexRef.current = i;
      setIndex(i);
      const factor = easyRef.current ? EASY_MODE_FACTOR : 1;
      counterRef.current = new RepCounter(ex.threshold * factor, ex.holdMs, ex.reps);
      setLive((l) => ({ ...l, reps: 0, hold: 0, activation: 0, left: null, right: null, countdown: 3 }));
      setPhase("instruct");
      void speak(`face:${ex.id}`);
      later(() => setPhase("active"), INSTRUCT_MS);
    },
    [later, setPhase, speak],
  );

  const finishExercise = useCallback(() => {
    if (phaseRef.current !== "active") return;
    const ex = FACE_EXERCISES[indexRef.current];
    const result = counterRef.current!.result(ex);
    resultsRef.current = [...resultsRef.current, result];
    setResults(resultsRef.current);
    const next = indexRef.current + 1;
    if (next < FACE_EXERCISES.length) {
      setPhase("instruct");
      beep(660, 220);
      later(() => startExercise(next), 900);
    } else {
      void save(resultsRef.current);
    }
  }, [beep, later, save, setPhase, startExercise]);

  const onFrame = useCallback(
    (shapes: Blendshapes | null, now: number) => {
      const phaseNow = phaseRef.current;
      const elapsed = now - phaseStartRef.current;

      if (phaseNow === "calibrate") {
        if (shapes) calibSamples.current.push(shapes);
        if (elapsed >= CALIBRATE_MS && calibSamples.current.length >= 10) {
          const keys = Object.keys(calibSamples.current[0]);
          baselineRef.current = Object.fromEntries(
            keys.map((k) => [k, calibSamples.current.reduce((s, f) => s + (f[k] ?? 0), 0) / calibSamples.current.length]),
          );
          sessionStartRef.current = now;
          startExercise(0);
        }
      }

      let reading = { activation: 0, left: null as number | null, right: null as number | null };
      if (phaseNow === "active" && shapes && counterRef.current) {
        const ex = FACE_EXERCISES[indexRef.current];
        reading = readFrame(ex, shapes, baselineRef.current);
        const event = counterRef.current.update(now, reading);
        if (event === "rep") {
          beep();
          if (counterRef.current.done) later(finishExercise, 700);
          else void speak("fc:relax");
        }
        if (elapsed >= EXERCISE_TIMEOUT_MS) finishExercise();
      }

      if (now - lastUiRef.current > 80) {
        lastUiRef.current = now;
        const counter = counterRef.current;
        setLive({
          faceVisible: Boolean(shapes),
          activation: reading.activation,
          left: reading.left,
          right: reading.right,
          hold: phaseNow === "active" && counter ? counter.holdProgress(now) : 0,
          reps: counter?.reps ?? 0,
          secondsLeft: Math.max(0, Math.ceil((EXERCISE_TIMEOUT_MS - elapsed) / 1000)),
          countdown: Math.max(1, Math.ceil(((phaseNow === "calibrate" ? CALIBRATE_MS : INSTRUCT_MS) - elapsed) / 1000)),
        });
      }
    },
    [beep, finishExercise, later, speak, startExercise],
  );

  const {
    videoRef,
    canvasRef,
    status: trackerStatus,
    error: trackerError,
    start: startTracker,
    stop: stopTracker,
  } = useFaceTracker(onFrame);
  useEffect(() => {
    stopTrackerRef.current = stopTracker;
  }, [stopTracker]);

  async function begin() {
    unlock();
    clearTimers();
    easyRef.current = easyMode;
    resultsRef.current = [];
    setResults([]);
    setOutcome(null);
    calibSamples.current = [];
    setPhase("starting");
    // On a phone the camera sits above the fold once the session starts: bring it into view.
    window.requestAnimationFrame(() => cameraRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    const ok = await startTracker();
    if (!ok) {
      setPhase("intro");
      return;
    }
    setPhase("calibrate");
    void speak("fc:calibrate");
  }

  function stopSession() {
    clearTimers();
    const done = phaseRef.current === "active" && counterRef.current ? [...resultsRef.current, counterRef.current.result(FACE_EXERCISES[indexRef.current])] : resultsRef.current;
    stopTracker();
    if (done.length) {
      resultsRef.current = done;
      setResults(done);
      void save(done);
    } else {
      setPhase("intro");
    }
  }

  function restart() {
    stopTracker();
    setOutcome(null);
    setPhase("intro");
  }

  if (phase === "summary") {
    return <Summary results={results} outcome={outcome} error={saveError} onRestart={restart}
      onListen={() => outcome && speakText("face-feedback", outcome.feedback.text, outcome.feedback.token)}
      listening={active?.id === "face-feedback"} />;
  }

  const exercise = FACE_EXERCISES[index];
  const running = phase !== "intro";

  return (
    <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-[1.15fr_1fr]">
      {/* Phones: before the start the empty camera box is hidden, so the start button is in reach. */}
      <Card className={cn("overflow-hidden p-2 sm:p-3", phase === "intro" && "max-sm:hidden")}>
        <div ref={cameraRef}
          className="relative aspect-[3/4] scroll-mt-[calc(4rem+env(safe-area-inset-top))] overflow-hidden rounded-xl bg-[#1b1c28] sm:aspect-[4/3]">
          <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
          <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-cover" />

          {!running || trackerStatus !== "ready" ? (
            <div className="absolute inset-0 grid place-items-center p-6 text-center text-white">
              {phase === "starting" ? (
                <div className="flex flex-col items-center gap-3">
                  <LoaderCircle className="size-10 animate-spin" aria-hidden />
                  <p>Kamera va yuz modeli yuklanmoqda…</p>
                </div>
              ) : (
                <div className="flex max-w-sm flex-col items-center gap-3">
                  <span className="grid size-16 place-items-center rounded-full bg-grad-brand"><ScanFace className="size-8" aria-hidden /></span>
                  <p className="text-lg font-semibold">Kamera hali yoqilmagan</p>
                  <p className="text-sm text-white/80">Video qurilmadan chiqmaydi: yuz harakatlari shu brauzerning oʻzida oʻlchanadi.</p>
                </div>
              )}
            </div>
          ) : null}

          {trackerStatus === "ready" ? (
            <div className="absolute left-3 top-3 flex gap-2">
              <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold backdrop-blur",
                live.faceVisible ? "bg-good/85 text-white" : "bg-bad/85 text-white")}>
                <span className="size-1.5 rounded-full bg-white" aria-hidden />
                {live.faceVisible ? "Yuz aniqlandi" : "Yuzingizni kameraga toʻgʻrilang"}
              </span>
              {easyMode ? <span className="rounded-full bg-black/50 px-3 py-1 text-xs font-semibold text-white">Oson rejim</span> : null}
            </div>
          ) : null}

          {phase === "calibrate" ? (
            <Overlay title="Yuzingizni boʻshashtiring" subtitle="Tabiiy holatingiz oʻlchanmoqda" big={live.countdown} />
          ) : null}
          {phase === "instruct" ? (
            <Overlay title={exercise.title} subtitle="Tayyorlaning" big={live.countdown} />
          ) : null}
          {phase === "saving" ? <Overlay title="Natijalar saqlanmoqda" subtitle="AI vrach uchun hisobot yozmoqda…" /> : null}
          {phase === "active" ? <PhoneHud exercise={exercise} live={live} easy={easyMode} /> : null}
        </div>

        {trackerError ? <p role="alert" className="mt-3 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{trackerError}</p> : null}
      </Card>

      <div className="flex flex-col gap-4">
        <Steps index={index} done={results.length} running={running} />

        {phase === "intro" || phase === "starting" ? (
          <Card className="p-5 sm:p-6">
            <h2 className="text-xl font-bold">Bugungi yuz mashqlari</h2>
            <p className="mt-2 text-muted">
              {FACE_EXERCISES.length} ta mashq, har biri {FACE_EXERCISES[0].reps} marta, taxminan 4–5 daqiqa. Ovozli
              yoʻriqnoma har bir harakatni aytib turadi, takror hisoblanganda signal eshitiladi.
            </p>
            <ul className="mt-4 space-y-2 text-sm text-muted">
              <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-good" aria-hidden /> Yorugʻ joyda, kameraga toʻgʻri qarab oʻtiring.</li>
              <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-good" aria-hidden /> Harakatni ogʻriqsiz, sekin bajaring. Ogʻriq boʻlsa toʻxtating.</li>
              <li className="flex gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-good" aria-hidden /> Natija va hisobot vrachga avtomatik yuboriladi.</li>
            </ul>
            <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-border p-4">
              <input type="checkbox" checked={easyMode} onChange={(e) => setEasyMode(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--primary)] sm:mt-1 sm:size-4" />
              <span>
                <span className="font-semibold">Oson rejim</span>
                <span className="block text-sm text-muted">Yuz mushaklari juda kuchsiz boʻlsa: harakat chegarasi pasaytiriladi.</span>
              </span>
            </label>
            <Button size="xl" className="mt-6 w-full" onClick={begin} disabled={phase === "starting"}>
              {phase === "starting" ? <LoaderCircle className="size-6 animate-spin" aria-hidden /> : <Camera className="size-6" aria-hidden />}
              Mashqni boshlash
            </Button>
          </Card>
        ) : (
          <ExercisePanel exercise={exercise} live={live} phase={phase} easy={easyMode}
            onListen={() => speak(`face:${exercise.id}`)} onSkip={finishExercise} onStop={stopSession} />
        )}
      </div>
    </div>
  );
}

/** Phones: the essentials on top of the video, since the panel below is off screen while the patient faces the camera. */
function PhoneHud({ exercise, live, easy }: { exercise: FaceExercise; live: Live; easy: boolean }) {
  const threshold = exercise.threshold * (easy ? EASY_MODE_FACTOR : 1);
  const pct = Math.min(100, Math.round(live.activation * 100));
  return (
    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/50 to-transparent px-4 pb-4 pt-10 text-white sm:hidden">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-lg font-bold">{exercise.emoji} {exercise.title}</div>
          <div className="text-xs text-white/80" aria-live="polite">
            {live.hold > 0 && live.hold < 1 ? "Ushlab turing…" : live.activation >= threshold ? "Zoʻr!" : "Chiziqqacha harakat qiling"}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-3xl font-extrabold leading-none tabular-nums">{live.reps}/{exercise.reps}</div>
          <div className="text-[11px] text-white/80">{live.secondsLeft} s</div>
        </div>
      </div>
      <div className="relative mt-2.5 h-3 overflow-hidden rounded-full bg-white/25">
        <div className={cn("h-full rounded-full transition-[width] duration-100", live.activation >= threshold ? "bg-good" : "bg-white")} style={{ width: `${pct}%` }} />
        <div className="absolute inset-y-0 w-0.5 bg-[#e0457f]" style={{ left: `${Math.round(threshold * 100)}%` }} aria-hidden />
      </div>
    </div>
  );
}

function Overlay({ title, subtitle, big }: { title: string; subtitle: string; big?: number }) {
  return (
    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-6 text-center text-white">
      {big !== undefined ? <div className="text-6xl font-extrabold tabular-nums">{big}</div> : <LoaderCircle className="mx-auto size-10 animate-spin" aria-hidden />}
      <div className="mt-2 text-2xl font-bold">{title}</div>
      <div className="text-white/85">{subtitle}</div>
    </div>
  );
}

function Steps({ index, done, running }: { index: number; done: number; running: boolean }) {
  return (
    <ol className="grid grid-cols-6 gap-1.5" aria-label="Mashqlar ketma-ketligi">
      {FACE_EXERCISES.map((ex, i) => {
        const state = i < done ? "done" : running && i === index ? "current" : "todo";
        return (
          <li key={ex.id} title={ex.title}
            className={cn("flex flex-col items-center gap-1 rounded-lg border px-1 py-2 text-center",
              state === "current" ? "border-primary bg-primary-soft" : state === "done" ? "border-good/30 bg-good-soft" : "border-border bg-surface")}>
            <span className="text-xl" aria-hidden>{ex.emoji}</span>
            {state === "done" ? <Check className="size-3.5 text-good" aria-label="bajarildi" /> : <span className="text-[10px] font-semibold text-muted tabular-nums">{i + 1}</span>}
          </li>
        );
      })}
    </ol>
  );
}

function SideBar({ label, value }: { label: string; value: number | null }) {
  const pct = Math.round((value ?? 0) * 100);
  return (
    <div>
      <div className="flex justify-between text-xs text-muted"><span>{label}</span><span className="tabular-nums">{value === null ? "—" : pct}</span></div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full bg-grad-violet transition-[width] duration-100" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function ExercisePanel({
  exercise,
  live,
  phase,
  easy,
  onListen,
  onSkip,
  onStop,
}: {
  exercise: FaceExercise;
  live: Live;
  phase: Phase;
  easy: boolean;
  onListen: () => void;
  onSkip: () => void;
  onStop: () => void;
}) {
  const threshold = exercise.threshold * (easy ? EASY_MODE_FACTOR : 1);
  const pct = Math.min(100, Math.round(live.activation * 100));
  const sym =
    live.left !== null && live.right !== null && Math.max(live.left, live.right) > 0.1
      ? Math.round((Math.min(live.left, live.right) / Math.max(live.left, live.right)) * 100)
      : null;
  const ring = 2 * Math.PI * 34;

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Badge tone="primary">{exercise.muscles}</Badge>
          <h2 className="mt-2 text-2xl font-bold">{exercise.emoji} {exercise.title}</h2>
        </div>
        <span className="text-sm text-muted tabular-nums">{phase === "active" ? `${live.secondsLeft} s` : ""}</span>
      </div>
      <p className="mt-3 text-lg leading-snug">{exercise.instruction}</p>

      <div className="mt-6 flex items-center gap-4 sm:gap-6">
        <div className="relative size-24 shrink-0">
          <svg viewBox="0 0 80 80" className="size-24 -rotate-90" aria-hidden>
            <circle cx="40" cy="40" r="34" fill="none" stroke="var(--surface-2)" strokeWidth="8" />
            <circle cx="40" cy="40" r="34" fill="none" stroke="var(--chart-1)" strokeWidth="8" strokeLinecap="round"
              strokeDasharray={ring} strokeDashoffset={ring * (1 - live.hold)} className="transition-[stroke-dashoffset] duration-100" />
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center">
            <div>
              <div className="text-2xl font-bold tabular-nums">{live.reps}/{exercise.reps}</div>
              <div className="text-[10px] text-muted">takror</div>
            </div>
          </div>
        </div>
        <div className="flex-1">
          <div className="flex justify-between text-sm"><span className="font-semibold">Harakat kuchi</span><span className="tabular-nums">{pct}</span></div>
          <div className="relative mt-1.5 h-4 overflow-hidden rounded-full bg-surface-2">
            <div className={cn("h-full rounded-full transition-[width] duration-100", live.activation >= threshold ? "bg-good" : "bg-grad-brand")} style={{ width: `${pct}%` }} />
            <div className="absolute inset-y-0 w-0.5 bg-text/70" style={{ left: `${Math.round(threshold * 100)}%` }} title="Kerakli daraja" />
          </div>
          <p className="mt-1.5 text-xs text-muted" aria-live="polite">
            {phase !== "active" ? "Tayyorlaning…"
              : live.hold > 0 && live.hold < 1 ? "Ushlab turing…"
              : live.activation >= threshold ? "Zoʻr!" : "Chiziqqacha harakat qiling"}
          </p>
        </div>
      </div>

      {exercise.left ? (
        <div className="mt-5 grid grid-cols-[1fr_1fr_auto] items-end gap-3 sm:gap-4">
          <SideBar label="Chap tomon" value={live.left} />
          <SideBar label="Oʻng tomon" value={live.right} />
          <div className="text-right">
            <div className="text-xs text-muted">Simmetriya</div>
            <div className="text-lg font-bold tabular-nums">{sym === null ? "—" : `${sym}%`}</div>
          </div>
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-2">
        <Button variant="secondary" onClick={onListen}><Volume2 className="size-4" aria-hidden /> Yoʻriqnoma</Button>
        <Button variant="secondary" onClick={onSkip} disabled={phase !== "active"}><SkipForward className="size-4" aria-hidden /> Keyingisi</Button>
        <Button variant="ghost" onClick={onStop} className="ml-auto text-bad"><Square className="size-4" aria-hidden /> Tugatish</Button>
      </div>
    </Card>
  );
}

function Summary({
  results,
  outcome,
  error,
  onRestart,
  onListen,
  listening,
}: {
  results: FaceExerciseResult[];
  outcome: Outcome | null;
  error: string | null;
  onRestart: () => void;
  onListen: () => void;
  listening: boolean;
}) {
  const { score, symmetry } = outcome ?? summarize(results);
  return (
    <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-[1fr_1.1fr]">
      <Card className="p-6">
        <div className="flex items-center gap-5">
          <div className="grid size-24 place-items-center rounded-full bg-grad-brand text-white">
            <div className="text-center">
              <div className="text-3xl font-extrabold tabular-nums">{score}</div>
              <div className="text-[10px] font-semibold uppercase">ball</div>
            </div>
          </div>
          <div>
            <h2 className="text-2xl font-bold">Yuz mashqlari tugadi</h2>
            <p className="text-muted">
              {symmetry !== null ? `Oʻrtacha simmetriya: ${symmetry}%` : "Simmetriya oʻlchanmadi"}
              {outcome ? ` · bugun ${outcome.sessionsToday}/2 seans` : ""}
            </p>
          </div>
        </div>
        <ul className="mt-6 divide-y divide-border">
          {results.map((r) => {
            const ex = FACE_EXERCISES.find((e) => e.id === r.exerciseId)!;
            return (
              <li key={r.exerciseId} className="flex items-center gap-3 py-3 text-sm">
                <span className="text-xl" aria-hidden>{ex.emoji}</span>
                <span className="flex-1 font-medium">{ex.title}</span>
                <span className="text-muted tabular-nums">{r.repsDone}/{r.repsTarget}</span>
                <span className="w-20 text-right text-muted tabular-nums">{r.symmetry === null ? "—" : `sim. ${r.symmetry}%`}</span>
                <span className="w-9 text-right font-bold tabular-nums">{r.score}</span>
              </li>
            );
          })}
        </ul>
      </Card>

      <div className="flex flex-col gap-6">
        {error ? <p role="alert" className="rounded-xl bg-bad-soft p-4 text-bad">{error}</p> : null}
        {outcome ? (
          <>
            <Card className="overflow-hidden">
              <div className="flex items-center gap-2 bg-grad-brand px-5 py-3 font-semibold text-white">
                <Sparkles className="size-5" aria-hidden /> AI fikri
              </div>
              <div className="p-5">
                <p className="text-lg leading-snug">{outcome.feedback.text}</p>
                <Button variant="secondary" className="mt-4" onClick={onListen}>
                  {listening ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Volume2 className="size-4" aria-hidden />} Tinglash
                </Button>
              </div>
            </Card>
            <Card className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold"><Send className="size-4 text-good" aria-hidden /> Vrachga hisobot yuborildi</div>
                <Badge tone={outcome.report.author === "ai" ? "violet" : "neutral"}>
                  {outcome.report.author === "ai" ? "AI yozgan" : "Shablon"} · {outcome.report.deliveredVia === "telegram" ? "Telegram + panel" : "Vrach paneli"}
                </Badge>
              </div>
              <div className="mt-3 text-sm font-semibold text-muted">{outcome.report.title}</div>
              <p className="mt-1 text-sm leading-relaxed">{outcome.report.body}</p>
            </Card>
          </>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" size="lg" onClick={onRestart}><RotateCcw className="size-5" aria-hidden /> Qayta</Button>
          <Link href="/vrach#yuz" className={buttonClass("primary", "lg")}>Vrach paneli <ArrowRight className="size-5" aria-hidden /></Link>
        </div>
      </div>
    </div>
  );
}
