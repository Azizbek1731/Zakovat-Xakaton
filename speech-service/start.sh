#!/usr/bin/env bash
# Start the local Navoiy TTS HTTP service on 127.0.0.1:${PORT:-8008}.
set -euo pipefail

cd "$(dirname "$0")"
if [ ! -x .venv/bin/python ] || [ ! -d .vendor/models/CosyVoice2-0.5B ]; then
  echo "Avval ./setup.sh ni ishga tushiring (run ./setup.sh first)" >&2
  exit 1
fi

# shellcheck disable=SC1091
source .venv/bin/activate
export PYTHONUNBUFFERED=1
exec python server.py "$@"
