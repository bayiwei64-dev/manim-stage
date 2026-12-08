# Contributing to ManimStage

Thank you for considering contributing to **ManimStage** (`v2.2.0`). Bug reports, new 2D Manim CE Registry nodes, teaching templates, test improvements, and documentation fixes are all welcome.

> **New to the codebase?** Start with the **[5-Minute Contributor Code Tour (`docs/architecture.md`)](docs/architecture.md)** for the directory map, Scene JSON → Manim render dataflow, Zustand store layout, runtime boundaries, and a *"Where to Change X"* entrypoints table.

---

## 1. Scope Check Before Opening a Large PR

ManimStage focuses strictly on **2D Manim Community Edition (`v0.18–v0.22`)** visual composition and clean `.py` generation. Before investing time in a major feature, please note our intentional **Non-Goals**:

- No 3D scenes, 3D cameras, or `ThreeDScene` / OpenGL (`manimgl`) pipelines
- No built-in AI / LLM prompt-to-Manim generation
- No voiceover, TTS, or multi-track NLE video editing

If you are unsure whether a proposal fits, open a Feature Request issue first to align on design.

---

## 2. Development Setup

### Prerequisites

- **Python 3.11+** (`requires-python >= 3.11`)
- **Node.js 20+ (LTS)** & `npm`
- **FFmpeg** (required for local MP4, WebM, and GIF rendering tests)
- **LaTeX** (optional — required only for `MathTex` and LaTeX tick-number rendering; e.g., TeX Live, MiKTeX, or MacTeX)

### Install Dependencies

```bash
# 1. Backend (using standard venv + pip)
cd backend
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# macOS / Linux:      source .venv/bin/activate
pip install -e ".[dev]"

# Or with uv (faster):
# uv venv --python 3.12 .venv
# uv pip install --python .venv/bin/python -e ".[dev]"

# 2. Frontend
cd ../frontend
npm install
```

### Run Locally

- **Hot-reload dev servers (Frontend `:5173` + Backend `:8765`)**:
  - Windows: double-click `start.bat` or run `.\scripts\dev.ps1`
  - macOS / Linux: `chmod +x ./scripts/dev.sh && ./scripts/dev.sh`
- **Single-port CLI (`:8765` serving built `frontend/dist`)**:
  ```bash
  cd frontend && npm run build
  cd ../backend && manim-stage
  ```

---

## 3. Running Tests & Verification Checks

Run these checks locally before opening a PR (these mirror `.github/workflows/ci.yml`):

```bash
# Frontend: ESLint, Vitest unit & template suite, TypeScript typecheck, standard build, Playground build
cd frontend
npm run lint
npm test
npx tsc --noEmit
npm run build
VITE_PLAYGROUND_MODE=true npm run build

# Backend: Ruff lint & format checks + fast unit & security tests (does not require Manim/LaTeX)
cd ../backend
ruff check app tests
ruff format --check app tests
pytest tests --ignore=tests/test_integration_manim.py -v

# Backend: full suite including live Manim CE rendering tests (requires local Manim + FFmpeg)
pytest tests -v
```

---

## 4. Architecture & Coding Conventions

See **[docs/architecture.md](docs/architecture.md)** for the full directory map, pipeline diagram, store overview, and runtime boundaries. Keep these invariants in mind when editing code:

1. **Pure TypeScript Core Engine (`frontend/src/core/`)**
   - Keep `core/` completely free of React, DOM, and browser APIs so IR schemas, Registry descriptors, validator, expression sanitizer, and compiler run identically in Node/Vitest and the browser.
   - Keep generated `.py` clean, readable, PEP8-compliant Manim CE code. **Never** inject marker comments (such as `# @node:...`) into Python output—map objects and timeline steps out-of-band via `CompileResult.sourceMap`.
   - Route every user-authored math expression through `sanitizeMathExpression` (`frontend/src/core/codegen/exprSanitizer.ts`).
2. **Registry-Driven Extensibility**
   - Add new Manim Mobjects and animations through descriptors in `frontend/src/core/registry/` instead of scattering `if (obj.type === ...)` branches across the Inspector or Compiler.
   - Follow [docs/contributing-a-node.md](docs/contributing-a-node.md) for a complete end-to-end walkthrough.
3. **Bilingual Metadata (`EN / 中文`)**
   - Every new Registry descriptor, inspector field, and validator diagnostic must include both Chinese and English strings (`displayName` / `displayNameEn`, `label` / `labelEn`, `message` / `messageEn`).
   - English template overlays (`frontend/src/templates/localize.ts`) must remain pure ASCII so they render cleanly on systems without CJK fonts.
4. **Local Security & Cross-Platform Path Safety**
   - Preserve `HostAllowlistMiddleware` and `WriteApiGuardMiddleware` (`backend/app/security.py`) on `127.0.0.1`. See [SECURITY.md](SECURITY.md) for the security model.
   - Keep all temporary render files and caches inside the pure-ASCII `MANIM_STAGE_WORKDIR` so non-ASCII checkout paths never break `pdflatex` or `dvisvgm`.
5. **Scene IR v1.0 Lockstep Updates**
   - If you add or modify fields in Scene IR v1.0, update all four in the same PR:
     - `frontend/src/core/ir/types.ts`
     - `frontend/src/core/ir/schema.ts`
     - `schema/scene.v1.schema.json`
     - `examples/templates/*.json` (and `frontend/src/templates/localize.ts` if templates change)

---

## 5. Contributing a Teaching Template

1. Build your scene in ManimStage and export it as `.manim-stage.json`.
2. Add the scene under `frontend/src/templates/`, mirror the exported JSON in `examples/templates/<template-id>.json`, and add its pure-ASCII English overlay in `frontend/src/templates/localize.ts`.
3. Run `cd frontend && npm test` — `tests/templates.test.ts` automatically validates Zod schema compliance, zero-error/zero-warning compilation, JSON sync, and pure-ASCII English output.
4. Render the template locally with Manim CE and inspect key frames to verify there are no text overlaps or frame clipping.

---

## 6. Pull Request Checklist

- [ ] Scope matches ManimStage v2 (strictly 2D Manim CE `v0.18–v0.22`)
- [ ] `cd frontend && npm run lint && npm test && npx tsc --noEmit && npm run build && VITE_PLAYGROUND_MODE=true npm run build` passes with zero errors
- [ ] `cd backend && ruff check app tests && ruff format --check app tests && pytest tests -v` (or CI unit subset when Manim is unavailable) passes
- [ ] Bilingual `EN / 中文` labels are provided for any new UI, Registry, or diagnostic strings
- [ ] Scene IR schema and example JSON files are updated in lockstep if IR fields changed
- [ ] No leftover temporary render artifacts, cache files, or debug logs in `git status`
