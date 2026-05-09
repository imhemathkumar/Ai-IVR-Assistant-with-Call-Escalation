#!/usr/bin/env bash

set -euo pipefail

# 1) venv
if [ ! -d ".venv" ]; then
  python3 -m venv .venv
fi

# 2) activate
# shellcheck disable=SC1091
source .venv/bin/activate 2>/dev/null || source .venv/Scripts/activate

# 3) deps
python -m pip install --upgrade pip
pip install -r scripts/requirements.txt

# 4) download CSV (kept as CSV)
export DATASET_URL="${DATASET_URL:-https://hebbkx1anhila5yf.public.blob.vercel-storage.com/pasted-text-FnrfVK1s1RzarOEBdbUjzwrNrTQOW9.txt}"
python scripts/kaggle.py

CSV_PATH="scripts/data/dataset.csv"
if [ ! -f "$CSV_PATH" ]; then
  echo "[run_local] ERROR: $CSV_PATH not found after download." >&2
  exit 1
fi
echo "[run_local] CSV ready: $CSV_PATH"

# 5) train artifacts
export KB_DATA_CSV="${KB_DATA_CSV:-$CSV_PATH}"
export KB_ARTIFACT_DIR="${KB_ARTIFACT_DIR:-scripts/artifacts}"
mkdir -p "$KB_ARTIFACT_DIR"
python scripts/train_kb.py

# 6) run Flask
export PORT="${PORT:-8000}"
echo "[run_local] Starting Flask on http://localhost:${PORT}"
python scripts/server.py
