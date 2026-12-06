#!/usr/bin/env bash
set -u
cd "$(dirname "$0")" || exit 1

if [ -x ".venv/bin/python" ]; then
    PY=".venv/bin/python"
else
    PY="$(command -v python3 || command -v python)"
fi

if [ "${1:-}" = "--test" ]; then
    shift
    exec "$PY" -m pytest -v "$@"
fi

exec "$PY" app.py "$@"
