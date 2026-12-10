#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export OMP_NUM_THREADS=1
exec .venv/bin/python -m uvicorn apex.api:app --host 127.0.0.1 --port 8765
