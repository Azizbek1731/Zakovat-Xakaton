"use client";

import type { FaceLandmarker, FaceLandmarkerResult } from "@mediapipe/tasks-vision";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Blendshapes } from "./scoring";

export type TrackerStatus = "idle" | "loading" | "ready" | "error";

let landmarkerPromise: Promise<FaceLandmarker> | null = null;

/** Loads MediaPipe Face Landmarker once per page, from our own origin. */
function loadLandmarker(): Promise<FaceLandmarker> {
  landmarkerPromise ??= (async () => {
    const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
    const fileset = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
    const create = (delegate: "GPU" | "CPU") =>
      FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: "/mediapipe/face_landmarker.task", delegate },
        runningMode: "VIDEO",
        numFaces: 1,
        outputFaceBlendshapes: true,
      });
    try {
      return await create("GPU");
    } catch {
      return await create("CPU");
    }
  })().catch((error) => {
    landmarkerPromise = null;
    throw error;
  });
  return landmarkerPromise;
}

export type FrameHandler = (shapes: Blendshapes | null, now: number) => void;

/**
 * Camera + on-device face tracking. Video never leaves the browser: only the
 * per-frame blendshape scores are handed to `onFrame`.
 */
export function useFaceTracker(onFrame: FrameHandler) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<TrackerStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const onFrameRef = useRef(onFrame);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    onFrameRef.current = onFrame;
  }, [onFrame]);

  const stop = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setStatus("idle");
  }, []);

  useEffect(() => stop, [stop]);

  const start = useCallback(async () => {
    setStatus("loading");
    setError(null);
    let stream: MediaStream;
    let landmarker: FaceLandmarker;
    try {
      [stream, landmarker] = await Promise.all([
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        }),
        loadLandmarker(),
      ]);
    } catch (e) {
      const denied = e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError");
      setError(
        denied
          ? "Kameraga ruxsat berilmadi. Brauzer sozlamalarida kamerani yoqing."
          : "Kamera yoki yuz modelini ishga tushirib boʻlmadi. Sahifani yangilab koʻring.",
      );
      setStatus("error");
      return false;
    }

    streamRef.current = stream;
    const video = videoRef.current!;
    video.srcObject = stream;
    await video.play().catch(() => {});

    const { DrawingUtils, FaceLandmarker: FL } = await import("@mediapipe/tasks-vision");
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d") ?? null;
    const drawer = ctx ? new DrawingUtils(ctx) : null;

    const draw = (result: FaceLandmarkerResult) => {
      if (!canvas || !ctx || !drawer) return;
      if (canvas.width !== video.videoWidth) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const face = result.faceLandmarks?.[0];
      if (!face) return;
      const thin = { color: "rgba(255,255,255,0.55)", lineWidth: 1 };
      const accent = { color: "rgba(240,90,150,0.95)", lineWidth: 2 };
      drawer.drawConnectors(face, FL.FACE_LANDMARKS_FACE_OVAL, thin);
      drawer.drawConnectors(face, FL.FACE_LANDMARKS_LEFT_EYEBROW, accent);
      drawer.drawConnectors(face, FL.FACE_LANDMARKS_RIGHT_EYEBROW, accent);
      drawer.drawConnectors(face, FL.FACE_LANDMARKS_LEFT_EYE, thin);
      drawer.drawConnectors(face, FL.FACE_LANDMARKS_RIGHT_EYE, thin);
      drawer.drawConnectors(face, FL.FACE_LANDMARKS_LIPS, accent);
    };

    let lastTime = -1;
    const loop = () => {
      if (video.readyState >= 2 && video.currentTime !== lastTime) {
        lastTime = video.currentTime;
        const now = performance.now();
        const result = landmarker.detectForVideo(video, now);
        draw(result);
        const categories = result.faceBlendshapes?.[0]?.categories;
        onFrameRef.current(
          categories ? Object.fromEntries(categories.map((c) => [c.categoryName, c.score])) : null,
          now,
        );
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    setStatus("ready");
    return true;
  }, []);

  return { videoRef, canvasRef, status, error, start, stop };
}

/** Short confirmation tone, so the patient knows a repetition counted even with eyes closed. */
export function useBeep() {
  const ctxRef = useRef<AudioContext | null>(null);
  const unlock = useCallback(() => {
    ctxRef.current ??= new AudioContext();
    void ctxRef.current.resume();
  }, []);
  const beep = useCallback((frequency = 880, ms = 160) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + ms / 1000);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + ms / 1000 + 0.05);
  }, []);
  useEffect(() => () => void ctxRef.current?.close(), []);
  return { unlock, beep };
}
