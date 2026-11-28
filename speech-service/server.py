#!/usr/bin/env python3
"""Local HTTP wrapper around the Navoiy TTS (aisha-org/navoiy-tts) Uzbek model.

Runs the upstream CosyVoice2 runtime on CPU (or, experimentally, Apple MPS)
with the Navoiy LLM checkpoint loaded on top of CosyVoice2-0.5B, following
the model's own inference.py. The model is loaded once at startup and every
synthesis is serialized with a lock.

Endpoints:
  GET  /health -> {"ok": true, "tts": "navoiy", "device": "cpu"|"mps"}
  POST /tts    {"text": str, "emotion": str = "warm", "speed": float = 0.9}
               -> audio/wav (mono, 16-bit PCM, 24 kHz)
"""

from __future__ import annotations

import io
import json
import logging
import os
import random
import resource
import sys
import threading
import time
import wave
from contextlib import asynccontextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VENDOR = ROOT / ".vendor"
COSYVOICE_DIR = Path(os.environ.get("COSYVOICE_DIR", VENDOR / "CosyVoice"))
BASE_MODEL_DIR = Path(os.environ.get("NAVOIY_BASE_MODEL_DIR", VENDOR / "models" / "CosyVoice2-0.5B"))
NAVOIY_DIR = Path(os.environ.get("NAVOIY_DIR", VENDOR / "models" / "navoiy-tts"))
CHECKPOINT = NAVOIY_DIR / "emotion_600h_joint.pt"
EMOTIONS_FILE = NAVOIY_DIR / "emotions_40h.json"
REFERENCE = Path(os.environ.get("NAVOIY_REFERENCE") or NAVOIY_DIR / "demo" / "warm_agent.wav")
DEVICE = os.environ.get("NAVOIY_DEVICE", "cpu").strip().lower()
SEED = int(os.environ.get("NAVOIY_SEED", "1986"))  # same default seed as inference.py
# On an M4 (4P+6E cores) 6 threads is as fast as 10 and burns far less CPU.
THREADS = int(os.environ.get("NAVOIY_THREADS") or min(6, os.cpu_count() or 1))
WARMUP = os.environ.get("NAVOIY_WARMUP", "1") != "0"
# Flow-matching steps per synthesis (CosyVoice default 10); fewer is faster on CPU.
# Measured on an M4: 5 steps synthesize ~26% faster than 10 with the same
# round-trip intelligibility (95 vs 97), so 5 is the default for live replies.
# Use NAVOIY_FLOW_STEPS=10 when pre-rendering fixed phrases for best quality.
FLOW_STEPS = int(os.environ.get("NAVOIY_FLOW_STEPS", "5"))
HOST = "127.0.0.1"
PORT = int(os.environ.get("PORT", "8008"))

MAX_CHARS = 400
DEFAULT_EMOTION = "warm"
DEFAULT_SPEED = 0.9
MIN_SPEED, MAX_SPEED = 0.5, 2.0

# CosyVoice and Matcha-TTS are plain source checkouts; uztts ships in the
# Navoiy model repo.
for p in (COSYVOICE_DIR / "third_party" / "Matcha-TTS", COSYVOICE_DIR, NAVOIY_DIR):
    sys.path.insert(0, str(p))

# MPS lacks a few ops used by the vocoder; let them fall back to CPU.
if DEVICE == "mps":
    os.environ.setdefault("PYTORCH_ENABLE_MPS_FALLBACK", "1")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

import re  # noqa: E402

import numpy as np  # noqa: E402
import torch  # noqa: E402
from fastapi import FastAPI, Request  # noqa: E402
from fastapi.exceptions import RequestValidationError  # noqa: E402
from fastapi.responses import JSONResponse, Response  # noqa: E402
from pydantic import BaseModel  # noqa: E402

log = logging.getLogger("navoiy")
SPECIAL_TOKEN = re.compile(r"<\|[^<>]*\|>")


def peak_rss_mb() -> float:
    # ru_maxrss is bytes on macOS, kilobytes on Linux.
    rss = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    return rss / (1024 * 1024) if sys.platform == "darwin" else rss / 1024


def load_emotions(path: Path) -> dict[str, dict]:
    """Same lookup as inference.py: Uzbek name and every [tag] map to an entry."""
    lookup: dict[str, dict] = {}
    for entry in json.loads(path.read_text(encoding="utf-8")):
        lookup[entry["uz"].lower()] = entry
        for tag in entry["tag"].replace("[", " ").replace("]", " ").split():
            lookup[tag.lower()] = entry
    # Convenience alias: the preset is tagged "[whispers]".
    if "whispers" in lookup:
        lookup.setdefault("whisper", lookup["whispers"])
    return lookup


def unwrap_state_dict(value):
    if not isinstance(value, dict):
        return value
    for key in ("state_dict", "model", "llm"):
        nested = value.get(key)
        if isinstance(nested, dict):
            return unwrap_state_dict(nested)
    return value


def seed_everything(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def to_wav_bytes(audio: torch.Tensor, sample_rate: int) -> bytes:
    pcm = (audio.squeeze().clamp(-1.0, 1.0) * 32767.0).round().to(torch.int16).numpy()
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sample_rate)
        w.writeframes(pcm.tobytes())
    return buf.getvalue()


class NavoiyTTS:
    def __init__(self) -> None:
        for path, label in (
            (COSYVOICE_DIR / "cosyvoice", "CosyVoice checkout"),
            (BASE_MODEL_DIR / "cosyvoice2.yaml", "CosyVoice2-0.5B base model"),
            (CHECKPOINT, "Navoiy checkpoint"),
            (EMOTIONS_FILE, "emotion presets"),
            (REFERENCE, "reference WAV"),
        ):
            if not path.exists():
                raise SystemExit(f"{label} not found: {path} (run ./setup.sh)")
        if DEVICE not in ("cpu", "mps"):
            raise SystemExit(f"NAVOIY_DEVICE must be cpu or mps, got {DEVICE!r}")
        if DEVICE == "mps" and not torch.backends.mps.is_available():
            raise SystemExit("NAVOIY_DEVICE=mps but MPS is not available")
        torch.set_num_threads(max(1, THREADS))

        from cosyvoice.cli.cosyvoice import CosyVoice2
        from uztts.normalize import normalize

        self.normalize = normalize
        self.emotions = load_emotions(EMOTIONS_FILE)
        self.lock = threading.Lock()
        self.device = DEVICE
        self.prompt_cache: dict[str, str] = {}
        self._reference: dict | None = None

        t0 = time.perf_counter()
        # fp16/JIT/TensorRT are CUDA-only; CosyVoice2 runs in fp32 on CPU.
        self.model = CosyVoice2(str(BASE_MODEL_DIR), load_jit=False, load_trt=False, fp16=False)
        state = unwrap_state_dict(torch.load(CHECKPOINT, map_location="cpu", weights_only=True))
        # The checkpoint also stores training metadata ("epoch", "step").
        state = {k: v for k, v in state.items() if isinstance(v, torch.Tensor)}
        incompatible = self.model.model.llm.load_state_dict(state, strict=False)
        del state
        if incompatible.missing_keys:
            log.warning("%d missing checkpoint keys", len(incompatible.missing_keys))
        if incompatible.unexpected_keys:
            log.warning("%d unexpected checkpoint keys", len(incompatible.unexpected_keys))
        self.model.model.llm.eval()
        if FLOW_STEPS != 10:
            self._set_flow_steps(FLOW_STEPS)
        if DEVICE == "mps":
            self._move_to(torch.device("mps"))
        self.sample_rate = self.model.sample_rate
        # Extract the reference speaker once, then prepare every emotion preset.
        self._prompt_id(self.emotions[DEFAULT_EMOTION])
        for entry in self.emotions.values():
            self._prompt_id(entry)
        self.load_seconds = time.perf_counter() - t0
        if WARMUP:  # first inference is slower; pay it before serving
            t1 = time.perf_counter()
            self.synthesize("Salom.", self.emotions[DEFAULT_EMOTION], DEFAULT_SPEED)
            log.info("warm-up synthesis took %.1fs", time.perf_counter() - t1)
        log.info(
            "Navoiy TTS ready on %s in %.1fs (reference=%s, torch threads=%d, peak RSS %.0f MB)",
            DEVICE, self.load_seconds, REFERENCE, torch.get_num_threads(), peak_rss_mb(),
        )

    def _set_flow_steps(self, steps: int) -> None:
        """CosyVoice hard-codes 10 flow-matching (ODE) steps per synthesis. On CPU
        the flow is a large share of the time, so fewer steps answer faster at a
        small cost in audio detail."""
        decoder = self.model.model.flow.decoder
        original = decoder.forward

        def forward(*args, **kwargs):
            if "n_timesteps" in kwargs:
                kwargs["n_timesteps"] = steps
            return original(*args, **kwargs)

        decoder.forward = forward
        log.info("flow-matching steps: %d (CosyVoice default 10)", steps)

    def _move_to(self, device: torch.device) -> None:
        m = self.model.model
        m.device = device
        m.llm.to(device)
        m.flow.to(device)
        m.hift.to(device)
        self.model.frontend.device = device

    def _prompt_id(self, emotion: dict) -> str:
        """Cache the prompt inputs that inference_instruct2 would otherwise
        recompute from the reference WAV on every call.

        The reference speech tokens, mel features and speaker embedding are
        extracted once; each emotion only swaps in its own instruction tokens.
        The tensors are identical to the uncached path.
        """
        key = emotion["uz"]
        if key not in self.prompt_cache:
            spk_id = f"navoiy::{key}"
            instruction = emotion["instruct"].strip() + "<|endofprompt|>"
            frontend = self.model.frontend
            if self._reference is None:
                self.model.add_zero_shot_spk(instruction, str(REFERENCE), spk_id)
                self._reference = frontend.spk2info[spk_id]
            else:
                entry = dict(self._reference)
                entry["prompt_text"], entry["prompt_text_len"] = frontend._extract_text_token(instruction)
                frontend.spk2info[spk_id] = entry
            self.prompt_cache[key] = spk_id
        return self.prompt_cache[key]

    def prepare_text(self, text: str) -> str:
        # Drop CosyVoice control tokens such as <|endofprompt|> from user text
        # so input cannot alter the prompt structure.
        return self.normalize(SPECIAL_TOKEN.sub(" ", text), mode="infer").strip()

    def synthesize(self, text: str, emotion: dict, speed: float) -> tuple[bytes, dict]:
        with self.lock:
            t0 = time.perf_counter()
            normalized = self.prepare_text(text)
            spk_id = self._prompt_id(emotion)
            instruction = emotion["instruct"].strip() + "<|endofprompt|>"
            seed_everything(SEED)
            chunks = []
            with torch.inference_mode():
                for result in self.model.inference_instruct2(
                    normalized, instruction, str(REFERENCE),
                    zero_shot_spk_id=spk_id, stream=False, speed=speed,
                ):
                    chunks.append(result["tts_speech"].detach().float().cpu())
            if not chunks:
                raise RuntimeError("model returned no audio")
            audio = torch.cat(chunks, dim=1)
            wav = to_wav_bytes(audio, self.sample_rate)
            elapsed = time.perf_counter() - t0
            duration = audio.shape[-1] / self.sample_rate
            info = {
                "normalized": normalized,
                "seconds": elapsed,
                "duration": duration,
                "rtf": elapsed / duration if duration else float("inf"),
                "peak_rss_mb": peak_rss_mb(),
            }
            return wav, info


class TTSRequest(BaseModel):
    text: str
    emotion: str = DEFAULT_EMOTION
    speed: float = DEFAULT_SPEED


engine: NavoiyTTS | None = None


@asynccontextmanager
async def lifespan(_: FastAPI):
    global engine
    engine = NavoiyTTS()  # load once, before the port starts accepting requests
    yield


app = FastAPI(title="Navoiy TTS", lifespan=lifespan)


def bad_request(message: str) -> JSONResponse:
    return JSONResponse(status_code=400, content={"ok": False, "error": message})


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    return bad_request("invalid request body: expected JSON {text: str, emotion?: str, speed?: number}")


@app.get("/health")
def health() -> dict:
    return {"ok": True, "tts": "navoiy", "device": engine.device if engine else DEVICE}


@app.post("/tts")
def tts(req: TTSRequest) -> Response:
    text = req.text.strip()
    if not text:
        return bad_request("text is empty")
    if len(text) > MAX_CHARS:
        return bad_request(f"text is longer than {MAX_CHARS} characters")
    emotion = engine.emotions.get(req.emotion.lower().strip().strip("[]"))
    if emotion is None:
        names = sorted({e["tag"].split("]")[0].strip("[") for e in engine.emotions.values()})
        return bad_request(f"unknown emotion {req.emotion!r}; use one of: {', '.join(names)}")
    if not (MIN_SPEED <= req.speed <= MAX_SPEED):
        return bad_request(f"speed must be between {MIN_SPEED} and {MAX_SPEED}")
    if not engine.prepare_text(text):
        return bad_request("text is empty after normalization")

    wav, info = engine.synthesize(text, emotion, req.speed)
    log.info(
        "tts emotion=%s speed=%.2f chars=%d -> %.2fs audio in %.2fs (rtf %.2f, peak RSS %.0f MB): %r",
        emotion["uz"], req.speed, len(text), info["duration"], info["seconds"], info["rtf"],
        info["peak_rss_mb"], info["normalized"],
    )
    return Response(
        content=wav,
        media_type="audio/wav",
        headers={
            "X-Audio-Duration": f"{info['duration']:.3f}",
            "X-Synthesis-Seconds": f"{info['seconds']:.3f}",
        },
    )


if __name__ == "__main__":
    import uvicorn

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    uvicorn.run(app, host=HOST, port=PORT, workers=1, log_level="info")
