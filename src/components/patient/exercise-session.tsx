"use client";

import {
  ArrowRight,
  Check,
  Info,
  LoaderCircle,
  Mic,
  Minus,
  RotateCcw,
  Square,
  Volume2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { Exercise, Verdict } from "@/db/schema";
import { Badge, Button, buttonClass, Card, VerdictBadge } from "@/components/ui";
import { useSpeaker } from "@/lib/audio/use-speaker";
import { useWavRecorder } from "@/lib/audio/use-wav-recorder";
import { cn } from "@/lib/cn";
import { VERDICT_LABEL } from "@/lib/verdict";

type Result = {
  attemptId: string;
  verdict: Verdict;
  score: number | null;
  transcript: string | null;
  /** true when the family rated it by hand instead of speech recognition */
  manual: boolean;
};

type Phase = "ready" | "processing" | "result" | "done";

const FEEDBACK_TEXT: Record<Verdict, string> = {
  correct: "Barakalla! Juda yaxshi.",
  partial: "Yaxshi, yana bir bor urinib koʻramiz.",
  missed: "Hechqisi yoʻq. Keling, birga aytamiz.",
};

const VERDICTS: { verdict: Verdict; icon: typeof Check; className: string }[] = [
  { verdict: "correct", icon: Check, className: "text-good" },
  { verdict: "partial", icon: Minus, className: "text-warn" },
  { verdict: "missed", icon: X, className: "text-bad" },
];

export function ExerciseSession({
  exercises,
  sttReady,
}: {
  exercises: Exercise[];
  sttReady: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("ready");
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<Result[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [manualMode, setManualMode] = useState(!sttReady);
  const [showHint, setShowHint] = useState(false);

  const recorder = useWavRecorder();
  const { speak, speakingId } = useSpeaker();
  const exercise = exercises[index];

  function finish(next: Result) {
    setResult(next);
    setPhase("result");
    setHistory((h) => [...h, next]);
    void speak(`fb:${next.verdict}`);
  }

  async function record() {
    setError(null);
    const wav = await recorder.start();
    if (!wav) return;
    setPhase("processing");
    const form = new FormData();
    form.append("audio", wav, "attempt.wav");
    form.append("exerciseId", exercise.id);
    try {
      const response = await fetch("/api/stt", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) {
        // No speech engine configured, or it failed: let the family rate by hand.
        if (data.code === "stt_not_configured") setManualMode(true);
        setError(data.error ?? "Xatolik yuz berdi.");
        setPhase("ready");
        return;
      }
      finish({
        attemptId: data.attemptId,
        verdict: data.verdict,
        score: data.score,
        transcript: data.transcript,
        manual: false,
      });
    } catch {
      setError("Internet aloqasini tekshiring va qayta urinib koʻring.");
      setPhase("ready");
    }
  }

  async function rateManually(verdict: Verdict) {
    setError(null);
    setPhase("processing");
    const response = await fetch("/api/attempts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ exerciseId: exercise.id, verdict }),
    }).catch(() => null);
    if (!response?.ok) {
      setError("Natijani saqlab boʻlmadi.");
      setPhase("ready");
      return;
    }
    const data = await response.json();
    finish({ attemptId: data.attemptId, verdict, score: null, transcript: null, manual: true });
  }

  async function correctVerdict(verdict: Verdict) {
    if (!result) return;
    const response = await fetch(`/api/attempts/${result.attemptId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ familyVerdict: verdict }),
    }).catch(() => null);
    if (response?.ok) {
      const updated = { ...result, verdict };
      setResult(updated);
      setHistory((h) => h.map((r) => (r.attemptId === updated.attemptId ? updated : r)));
    }
  }

  function retry() {
    setResult(null);
    setError(null);
    setPhase("ready");
  }

  function next() {
    setResult(null);
    setError(null);
    setShowHint(false);
    if (index + 1 >= exercises.length) setPhase("done");
    else {
      setIndex(index + 1);
      setPhase("ready");
    }
  }

  if (phase === "done") return <SessionSummary history={history} onRestart={() => {
    setHistory([]);
    setIndex(0);
    setPhase("ready");
  }} />;

  const isNaming = exercise.kind === "naming";
  const recording = recorder.state === "recording";
  const busy = phase === "processing" || recorder.state === "encoding";

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <div className="flex items-center gap-4">
        <div className="text-sm font-semibold text-muted tabular-nums">
          {index + 1} / {exercises.length}
        </div>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2" role="progressbar"
          aria-valuemin={0} aria-valuemax={exercises.length} aria-valuenow={index + 1}>
          <div className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${((index + (phase === "result" ? 1 : 0)) / exercises.length) * 100}%` }} />
        </div>
      </div>

      <Card className="p-6 sm:p-8">
        <div className="flex items-center justify-between gap-3">
          <Badge tone="primary">{isNaming ? "Rasmni ayting" : "Tinglang va takrorlang"}</Badge>
          {isNaming ? (
            <button type="button" onClick={() => setShowHint((s) => !s)}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-text">
              <Info className="size-4" aria-hidden /> Yordam
            </button>
          ) : null}
        </div>

        <div className="mt-6 grid place-items-center rounded-3xl bg-surface-2 py-10 sm:py-14">
          <span className="text-8xl sm:text-9xl" role="img" aria-label={isNaming ? "Rasm" : exercise.target}>
            {exercise.emoji}
          </span>
        </div>

        <div className="mt-6 text-center">
          {isNaming ? (
            <>
              <p className="text-3xl font-bold sm:text-4xl">Bu nima?</p>
              {showHint ? <p className="mt-2 text-lg text-muted">{exercise.hint}</p> : null}
            </>
          ) : (
            <p className="text-3xl font-bold sm:text-4xl">«{exercise.target}»</p>
          )}
        </div>

        {phase === "result" && result ? (
          <ResultPanel result={result} target={exercise.target} onCorrect={correctVerdict} />
        ) : (
          <div className="mt-8 flex flex-col items-center gap-5">
            <div className="flex items-center justify-center gap-4">
              <Button variant="secondary" size="lg" onClick={() => speak(`ex:${exercise.id}`)}
                disabled={recording || busy} aria-label="Toʻgʻri aytilishini tinglash">
                <Volume2 className={cn("size-5", speakingId === `ex:${exercise.id}` && "animate-pulse")} aria-hidden />
                {isNaming ? (
                  <>
                    <span className="sm:hidden">Eshitish</span>
                    <span className="hidden sm:inline">Javobni eshitish</span>
                  </>
                ) : "Tinglash"}
              </Button>

              {!manualMode ? (
                <button type="button" onClick={recording ? recorder.stop : record} disabled={busy}
                  aria-label={recording ? "Yozishni toʻxtatish" : "Gapirish"}
                  className="relative grid size-24 place-items-center rounded-full bg-accent text-white shadow-lg transition-transform active:scale-95 disabled:opacity-60">
                  <span className="absolute inset-0 rounded-full bg-accent/30 transition-transform"
                    style={{ transform: `scale(${1 + (recording ? recorder.level * 0.9 : 0)})` }} aria-hidden />
                  <span className="relative">
                    {busy ? <LoaderCircle className="size-9 animate-spin" aria-hidden />
                      : recording ? <Square className="size-8 fill-current" aria-hidden />
                      : <Mic className="size-10" aria-hidden />}
                  </span>
                </button>
              ) : null}
            </div>

            <p className="text-center text-muted" aria-live="polite">
              {busy ? "Tinglayapman…"
                : recording ? `Gapiring… Tugatgach kvadratni bosing (${recorder.maxSeconds} soniyagacha).`
                : manualMode ? "Bemor soʻzni aytsin, keyin natijani belgilang."
                : "Qizil tugmani bosing va soʻzni ayting."}
            </p>

            {manualMode ? (
              <div className="grid w-full grid-cols-3 gap-3">
                {VERDICTS.map(({ verdict, icon: Icon, className }) => (
                  <Button key={verdict} variant="secondary" size="lg" disabled={busy}
                    onClick={() => rateManually(verdict)}>
                    <Icon className={cn("size-5", className)} aria-hidden /> {VERDICT_LABEL[verdict]}
                  </Button>
                ))}
              </div>
            ) : null}

            {recorder.error || error ? (
              <p role="alert" className="w-full rounded-2xl bg-bad-soft px-4 py-3 text-center text-bad">
                {recorder.error ?? error}
              </p>
            ) : null}
          </div>
        )}
      </Card>

      {phase === "result" ? (
        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" size="xl" onClick={retry}>
            <RotateCcw className="size-6" aria-hidden /> Qayta
          </Button>
          <Button size="xl" onClick={next}>
            Keyingisi <ArrowRight className="size-6" aria-hidden />
          </Button>
        </div>
      ) : null}

      {!sttReady ? (
        <p className="text-center text-sm text-muted">
          Ovozni avtomatik tanish hozir oʻchiq, natijani oila belgilaydi.
        </p>
      ) : null}
    </div>
  );
}

function ResultPanel({
  result,
  target,
  onCorrect,
}: {
  result: Result;
  target: string;
  onCorrect: (verdict: Verdict) => void;
}) {
  const tone = {
    correct: "bg-good-soft text-good",
    partial: "bg-warn-soft text-warn",
    missed: "bg-bad-soft text-bad",
  }[result.verdict];

  return (
    <div className="mt-8 flex flex-col gap-4" aria-live="polite">
      <div className={cn("flex items-center justify-between gap-4 rounded-3xl px-5 py-4", tone)}>
        <div>
          <div className="text-xl font-bold">{FEEDBACK_TEXT[result.verdict]}</div>
          {!result.manual ? (
            <div className="mt-1 opacity-90">
              Eshitildi: «{result.transcript || "…"}» · Maqsad: «{target}»
            </div>
          ) : (
            <div className="mt-1 opacity-90">Natijani oila belgiladi</div>
          )}
        </div>
        {result.score !== null && !result.manual ? (
          <div className="text-4xl font-bold tabular-nums">{result.score}</div>
        ) : null}
      </div>

      {!result.manual ? (
        <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
          <span className="text-muted">Oila bahosi:</span>
          {VERDICTS.map(({ verdict }) => (
            <button key={verdict} type="button" onClick={() => onCorrect(verdict)}
              className={cn("rounded-full border px-3 py-1 font-semibold transition-colors",
                result.verdict === verdict ? "border-primary bg-primary-soft text-primary" : "border-border text-muted hover:bg-surface-2")}>
              {VERDICT_LABEL[verdict]}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function SessionSummary({ history, onRestart }: { history: Result[]; onRestart: () => void }) {
  const count = (v: Verdict) => history.filter((r) => r.verdict === v).length;
  const scored = history.filter((r) => r.score !== null && !r.manual);
  const avg = scored.length
    ? Math.round(scored.reduce((sum, r) => sum + (r.score ?? 0), 0) / scored.length)
    : null;

  return (
    <Card className="mx-auto w-full max-w-2xl p-8 text-center">
      <div className="text-6xl" aria-hidden>🎉</div>
      <h2 className="mt-4 text-3xl font-bold">Bugungi mashgʻulot tugadi</h2>
      <p className="mt-2 text-muted">Natijalar oila va vrach sahifasiga yozildi.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <VerdictBadge verdict="correct" /> <span className="font-semibold tabular-nums">{count("correct")}</span>
        <VerdictBadge verdict="partial" /> <span className="font-semibold tabular-nums">{count("partial")}</span>
        <VerdictBadge verdict="missed" /> <span className="font-semibold tabular-nums">{count("missed")}</span>
      </div>
      {avg !== null ? (
        <p className="mt-4 text-lg">
          Oʻrtacha ball: <span className="font-bold tabular-nums">{avg}</span>
        </p>
      ) : null}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button variant="secondary" size="lg" onClick={onRestart}>
          <RotateCcw className="size-5" aria-hidden /> Yana bir marta
        </Button>
        <Link href="/oila" className={buttonClass("primary", "lg")}>
          Oila sahifasi <ArrowRight className="size-5" aria-hidden />
        </Link>
      </div>
    </Card>
  );
}
