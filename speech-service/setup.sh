#!/usr/bin/env bash
# Reproducible, idempotent setup for the local Navoiy TTS service (macOS arm64, CPU).
# Re-running it only fetches what is missing.
set -euo pipefail

cd "$(dirname "$0")"
ROOT="$PWD"
VENDOR="$ROOT/.vendor"
VENV="$ROOT/.venv"
PY="$VENV/bin/python"

PYTHON_VERSION="3.10"
COSYVOICE_REPO="https://github.com/FunAudioLLM/CosyVoice.git"
COSYVOICE_COMMIT="074ca6dc9e80a2f424f1f74b48bdd7d3fea531cc"  # pinned by the Navoiy guide
NAVOIY_REPO="aisha-org/navoiy-tts"
NAVOIY_REVISION="912e6bb6663f11e5dec5de830ca06ea8dd4c985f"  # "Revision" in the Navoiy model card
BASE_REPO="FunAudioLLM/CosyVoice2-0.5B"
BASE_REVISION="eec1ae6c79877dbd9379285cf8789c9e0879293d"   # base_model.revision in navoiy demo/manifest.json
CHECKPOINT_SHA256="ced40fe65cf0a006a1708fd033cfee37b2c583747d3fd06279ba12d3dbe058af"

say() { printf '\n==> %s\n' "$*"; }

for tool in uv git; do
  command -v "$tool" >/dev/null 2>&1 || { echo "error: '$tool' is required" >&2; exit 1; }
done
if [ "$(uname -s)/$(uname -m)" != "Darwin/arm64" ]; then
  echo "warning: tested only on macOS arm64; continuing anyway" >&2
fi

mkdir -p "$VENDOR/models" "$VENDOR/samples"

say "Python $PYTHON_VERSION virtualenv (.venv)"
if [ ! -x "$PY" ]; then
  uv venv --python "$PYTHON_VERSION" "$VENV"
fi

say "CosyVoice @ ${COSYVOICE_COMMIT:0:10} (.vendor/CosyVoice)"
if [ ! -d "$VENDOR/CosyVoice/.git" ]; then
  git clone "$COSYVOICE_REPO" "$VENDOR/CosyVoice"
fi
if ! git -C "$VENDOR/CosyVoice" cat-file -e "${COSYVOICE_COMMIT}^{commit}" 2>/dev/null; then
  git -C "$VENDOR/CosyVoice" fetch origin
fi
if [ "$(git -C "$VENDOR/CosyVoice" rev-parse HEAD)" != "$COSYVOICE_COMMIT" ]; then
  git -C "$VENDOR/CosyVoice" -c advice.detachedHead=false checkout "$COSYVOICE_COMMIT"
fi
git -C "$VENDOR/CosyVoice" submodule update --init --recursive

say "Python dependencies (requirements-macos.txt, pinned by requirements-lock.txt)"
# openai-whisper's sdist imports pkg_resources at build time -> old setuptools.
uv pip install --python "$PY" -r requirements-macos.txt -c requirements-lock.txt \
  --build-constraints build-constraints.txt

say "Model weights (Hugging Face -> .vendor/models)"
HF_HUB_DISABLE_TELEMETRY=1 "$PY" - "$VENDOR/models" \
  "$NAVOIY_REPO" "$NAVOIY_REVISION" "$BASE_REPO" "$BASE_REVISION" <<'PYEOF'
import sys
from pathlib import Path
from huggingface_hub import snapshot_download

models, navoiy_repo, navoiy_rev, base_repo, base_rev = sys.argv[1:]
models = Path(models)
snapshot_download(navoiy_repo, revision=navoiy_rev, local_dir=models / "navoiy-tts")
# The TensorRT ONNX estimator and the batch speech tokenizer are not used
# by this CosyVoice revision on CPU.
snapshot_download(
    base_repo,
    revision=base_rev,
    local_dir=models / "CosyVoice2-0.5B",
    ignore_patterns=["flow.decoder.estimator.fp32.onnx", "speech_tokenizer_v2.batch.onnx", "asset/*"],
)
print("models ready in", models)
PYEOF

say "Verifying Navoiy checkpoint checksum"
CKPT="$VENDOR/models/navoiy-tts/emotion_600h_joint.pt"
MARK="$VENDOR/models/.checkpoint-verified"
if [ "$(cat "$MARK" 2>/dev/null)" != "$CHECKPOINT_SHA256" ]; then
  actual="$(shasum -a 256 "$CKPT" | awk '{print $1}')"
  if [ "$actual" != "$CHECKPOINT_SHA256" ]; then
    echo "error: checksum mismatch for $CKPT ($actual)" >&2
    exit 1
  fi
  echo "$CHECKPOINT_SHA256" > "$MARK"
fi
echo "ok"

say "Import check"
PYTHONPATH="$VENDOR/CosyVoice:$VENDOR/CosyVoice/third_party/Matcha-TTS:$VENDOR/models/navoiy-tts" \
  "$PY" -c "import torch, onnxruntime; from cosyvoice.cli.cosyvoice import CosyVoice2; from uztts.normalize import normalize; print('torch', torch.__version__, '| onnxruntime', onnxruntime.__version__, '| mps available:', torch.backends.mps.is_available())"

say "Done. Start the service with: ./start.sh"
