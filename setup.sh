#!/usr/bin/env bash
set -u
cd "$(dirname "$0")" || exit 1
chmod +x setup.sh run.sh 2>/dev/null || true

PY="$(command -v python3 || command -v python)"
if [ ! -x ".venv/bin/python" ]; then
    "$PY" -m venv .venv
fi
".venv/bin/python" -m pip install -q -r requirements.txt
