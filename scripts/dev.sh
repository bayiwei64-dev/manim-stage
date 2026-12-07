#!/usr/bin/env bash
# Manim Studio macOS / Linux one-click local development launcher.
set -euo pipefail

export PYTHONUTF8=1
export PYTHONIOENCODING=utf-8

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_DIR="${ROOT_DIR}/backend"
FRONTEND_DIR="${ROOT_DIR}/frontend"
VENV_PYTHON="${BACKEND_DIR}/.venv/bin/python"

BACKEND_PORT="${BACKEND_PORT:-8765}"
FRONTEND_PORT="${FRONTEND_PORT:-5173}"

# Augment PATH with common Homebrew, uv, and TeX locations
for dir in \
  "${HOME}/.local/bin" \
  "/opt/homebrew/bin" \
  "/usr/local/bin" \
  "/Library/TeX/texbin" \
  "${HOME}/.TinyTeX/bin/universal-darwin" \
  "${HOME}/.TinyTeX/bin/x86_64-linux" \
  "${HOME}/.TinyTeX/bin/aarch64-linux"; do
  if [[ -d "${dir}" && ":${PATH}:" != *":${dir}:"* ]]; then
    export PATH="${dir}:${PATH}"
  fi
done

if [[ ! -x "${VENV_PYTHON}" ]]; then
  echo "[ERROR] Backend virtualenv not found at: ${VENV_PYTHON}" >&2
  echo "Run the following first:" >&2
  echo "  uv venv --python 3.12 backend/.venv" >&2
  echo "  uv pip install --python backend/.venv/bin/python -e backend" >&2
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "[ERROR] npm not found in PATH. Please install Node.js." >&2
  exit 1
fi

if [[ ! -d "${FRONTEND_DIR}/node_modules" ]]; then
  echo "[INFO] Installing frontend dependencies (npm install)..."
  (cd "${FRONTEND_DIR}" && npm install)
fi

BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
  echo ""
  echo "[STOP] Shutting down Manim Studio dev servers..."
  if [[ -n "${FRONTEND_PID}" ]] && kill -0 "${FRONTEND_PID}" 2>/dev/null; then
    kill "${FRONTEND_PID}" 2>/dev/null || true
  fi
  if [[ -n "${BACKEND_PID}" ]] && kill -0 "${BACKEND_PID}" 2>/dev/null; then
    kill "${BACKEND_PID}" 2>/dev/null || true
  fi
  wait 2>/dev/null || true
  echo "[DONE] Stopped."
}

trap cleanup INT TERM EXIT

echo "======================================================"
echo "  Manim Studio Local Dev Server"
echo "  Frontend : http://localhost:${FRONTEND_PORT}"
echo "  Backend  : http://127.0.0.1:${BACKEND_PORT}"
echo "  API Docs : http://127.0.0.1:${BACKEND_PORT}/docs"
echo "  Press Ctrl+C to stop both services."
echo "======================================================"

(
  cd "${BACKEND_DIR}"
  exec "${VENV_PYTHON}" -m uvicorn app.main:app --host 127.0.0.1 --port "${BACKEND_PORT}" --reload
) &
BACKEND_PID=$!

(
  cd "${FRONTEND_DIR}"
  exec npm run dev -- --port "${FRONTEND_PORT}"
) &
FRONTEND_PID=$!

wait "${BACKEND_PID}" "${FRONTEND_PID}"
