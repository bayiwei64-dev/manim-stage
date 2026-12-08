# ManimStage Architecture — 5-Minute Contributor Code Tour

ManimStage (`v2.2.0`) is a **local-first 2D visual workbench** for **Manim Community Edition (`v0.18–v0.22`)**. Its design revolves around one invariant: **Scene JSON compiles deterministically in the browser into clean, standalone `from manim import *` Python with zero runtime lock-in and zero injected marker comments.**

> **Scope Reminder:** Strictly **2D** Manim CE. Intentional non-goals: no 3D scenes/cameras (`ThreeDScene`/`manimgl`), no AI/LLM prompt-to-Manim generation, and no voiceover/TTS or multi-track NLE editing.

---

## 1. High-Level Directory Map

```text
.
├── frontend/                     # React 18 + TypeScript + Vite + Tailwind + CodeMirror 6
│   ├── eslint.config.js          # Flat-config ESLint guardrail (`npm run lint`)
│   ├── src/
│   │   ├── App.tsx               # Workbench shell composition & modal host
│   │   ├── core/                 # Pure TypeScript engine (ZERO React/DOM/browser imports)
│   │   │   ├── ir/               # Scene IR v1.0 types (`types.ts`) & Zod validator (`schema.ts`)
│   │   │   ├── registry/         # 14 2D object descriptors (`objects/`) + 13 animations (`animations/`)
│   │   │   ├── codegen/          # `validator.ts` + `validator/{types,dependencyGraph,objectRules,timelineRules}.ts`,
│   │   │   │                     # `exprSanitizer.ts`, `compiler.ts`, `sourceMap.ts`, `pyFormat.ts`
│   │   │   └── helpers/          # `frameBounds.ts`, `latexTokens.ts`, `timelineSchedule.ts`, `visibility.ts`
│   │   ├── store/                # Zustand stores: `useSceneStore.ts`, `useWorkbenchStore.ts`,
│   │   │   │                     # `workbench/{types,storage,envSlice,renderSlice}.ts`, `useProjectsStore.ts`
│   │   ├── services/             # HTTP + SSE API facade (`api.ts` + `api/{types,client,envApi,renderApi}.ts`)
│   │   ├── components/           # UI panels: `Shell/`, `TopBar/`, `StepBar/`, `Drawer/`, `Storyboard/`,
│   │   │   │                     # `Card/`, `Inspector/`, `Code/`, `Modals/`, `Logs/`, `common/`, and `Stage/`
│   │   │   └── Stage/            # `CenterStage`, `VideoPlayer`, `SchematicOverlay.tsx` + `schematic/`
│   │   │                         # (`types`, `morphVisibility`, `positioning`, `useSchematicDrag`,
│   │   │                         # `ShapeLayer`, `OverlayLayers`) & `stageGeometry.ts` + `geometry/`
│   │   ├── hooks/                # `useGlobalShortcuts`, `useAutosave`, `useProjectIO`, `useFlowStep`, `useLocateError`, ...
│   │   ├── templates/            # 8 built-in bilingual templates + pure-ASCII EN overlay (`localize.ts`)
│   │   └── i18n/                 # Bilingual `EN / 中文` dictionary & language resolution
│   └── tests/                    # Vitest unit, validator, compiler, sanitizer, template & store tests
│
├── backend/                      # FastAPI + Uvicorn local rendering daemon & `manim-stage` CLI
│   ├── pyproject.toml            # Packaging (`manim-stage` CLI), pytest & Ruff (`lint` + `format`) config
│   ├── app/
│   │   ├── main.py               # FastAPI factory, middleware stack, `/api/health`, single-port SPA serving
│   │   ├── cli.py                # Single-port `manim-stage` CLI (`--host`, `--port`, `--no-browser`, `--static-dir`)
│   │   ├── config.py             # Pure-ASCII `MANIM_STAGE_WORKDIR`, quality/aspect presets, allowed origins
│   │   ├── path_discovery.py     # Cross-platform FFmpeg/LaTeX/dvisvgm/MiKTeX/TinyTeX PATH discovery
│   │   ├── security.py           # `HostAllowlistMiddleware` (DNS rebinding) + `WriteApiGuardMiddleware` (CSRF)
│   │   ├── i18n.py               # Request language resolution (`X-ManimStage-Lang`) & bilingual messages
│   │   ├── models/               # Pydantic schemas (`env.py`, `error.py`, `render.py`)
│   │   ├── routers/              # REST + SSE routes (`render.py`, `media.py`, `env.py`)
│   │   └── services/             # Core backend services:
│   │       ├── preflight.py      # Python AST syntax & Scene subclass check before invoking Manim
│   │       ├── render_manager.py # Dual-lane queue, job lifecycle, self-healing partial cache retry, replayable SSE
│   │       ├── render_cache.py   # SHA-256 content addressing, atomic publish, LRU cache eviction
│   │       ├── render_process.py # Manim CLI builder, progress parser, AST bg strip, process-tree kill, `+faststart` remux
│   │       ├── error_parser.py   # Bilingual Python/Manim/LaTeX (`inputenc`)/`InvalidDataError` diagnosis
│   │       ├── env_doctor.py     # Runtime environment probe (Python, Manim, Cairo, FFmpeg, LaTeX, TinyTeX)
│   │       ├── tinytex_installer.py # On-demand silent TinyTeX + 14 Manim TeX package installer
│   │       └── tinytex_archive.py   # Safe zip-slip / tar-slip archive extraction helper
│   └── tests/                    # Fast unit/security/API tests + live Manim CE integration tests
│
├── desktop/                      # Tauri v2 standalone desktop shell (`.exe` / `.dmg` / `.AppImage`)
│   └── src-tauri/
│       ├── tauri.conf.json       # Window config, bundle targets (`nsis`, `dmg`, `appimage`), bundled `runtime/`
│       └── src/
│           ├── main.rs           # Binary entry point
│           ├── lib.rs            # Tauri commands (`get_backend_info`, `restart_backend`) & exit hooks
│           └── backend.rs        # Python sidecar launcher, dynamic port picker, Win32 Job Object teardown
│
├── schema/                       # `scene.v1.schema.json` (JSON Schema Draft 2020-12 for Scene IR v1.0)
├── examples/templates/           # Exported `.json` mirrors of all 8 built-in teaching templates
├── scripts/                      # `dev.ps1`, `dev.sh`, `build_desktop.ps1`, `build_portable_runtime.py`, `generate_icons.py`
└── docs/                         # `architecture.md`, `contributing-a-node.md`, `competitive-audit.md`, `assets/`
```

---

## 2. Core Dataflow: Scene JSON to Streamable Media

Every visual edit stays instant in the browser (0 ms canvas + KaTeX preview). When rendering locally, the pipeline flows left-to-right across strict compilation and process boundaries:

```mermaid
flowchart TD
    IR["Scene JSON IR (SceneDocument v1.0)"]
    VAL["Validator (dependencyGraph + objectRules + timelineRules)"]
    SAN["ExprSanitizer (Closed-Whitelist Recursive-Descent Parser)"]
    COMP["Compiler (frontend/src/core/codegen/compiler.ts)"]
    SMAP["Out-of-Band SourceMap (Line-to-Object / Step Mapping)"]
    PY["Clean PEP8 Manim CE .py (Zero Marker Comments)"]

    SEC["FastAPI Security (HostAllowlist -> CORS -> WriteApiGuard)"]
    PRE["AST Preflight (backend/app/services/preflight.py)"]
    MGR["RenderManager (Dual-Lane Queue: Preemptible Preview vs FIFO Export)"]
    L1["L1 SHA-256 Cache (render_cache.py: Atomic Publish + LRU Eviction)"]
    PROC["Manim CE Subprocess (render_process.py + Pure-ASCII Workdir)"]
    HEAL["Self-Healing Partial Cache Retry (Purge media/videos + 1x --disable_caching)"]
    REMUX["Zero-Reencode MP4 +faststart Remux (ffmpeg -c copy -movflags +faststart)"]
    SSE["Replayable SSE Stream + Static Media (/api/media/...)"]

    IR --> VAL
    VAL --> SAN
    SAN --> COMP
    COMP --> SMAP
    COMP --> PY

    PY -->|"POST /api/render"| SEC
    SEC --> PRE --> MGR
    MGR -->|"Cache Hit"| L1
    MGR -->|"Cache Miss"| PROC
    PROC -->|"InvalidDataError / partial_movie_files"| HEAL
    HEAL --> PROC
    PROC -->|"ext == mp4"| REMUX --> L1
    PROC -->|"gif / webm / png"| L1
    L1 --> SSE
    SMAP -.->|"Click-to-Locate Error / Code Sync"| SSE
```

### Key Pipeline Guarantees

1. **Pure TypeScript Core (`frontend/src/core/`)**: Zero React, DOM, or `window` imports. Runs identically in Node/Vitest, the browser, and the static Online Playground (`VITE_PLAYGROUND_MODE=true`).
2. **Validate Before Emit (`validator/`)**: Checks dependency cycles (`dependencyGraph.ts`), object constraints including CJK-in-`MathTex`, unsafe `substringsToIsolate`, and out-of-frame `16:9`↔`9:16`/`1:1` bounds (`objectRules.ts`), and timeline ordering / `always_redraw` entrance conflicts (`timelineRules.ts`).
3. **Closed-Whitelist Math Parser (`exprSanitizer.ts`)**: Parses `function_plot` expressions via recursive descent without `eval` or `new Function`, enforcing max length (`500`), max AST depth (`64`), and 17 whitelisted NumPy functions.
4. **Out-of-Band `SourceMap` (`sourceMap.ts`)**: Tracks line ranges for each object and timeline step outside the generated Python file, enabling CodeMirror 6 highlighting and click-to-locate error jumps while keeping exported `.py` 100% clean.
5. **Dual-Lane `RenderManager` (`render_manager.py`)**:
   - **Preview lane**: single-flight & preemptible — a new rapid edit immediately cancels any superseded draft/preview job via full process-tree kill (`taskkill /F /T` / `killpg`).
   - **Export lane**: FIFO-queued and isolated so HD MP4 / GIF / transparent WebM / PNG exports are never interrupted by preview tweaks.
   - **Replayable SSE**: every job keeps an append-only event backlog so fast or cache-hit jobs never race ahead of `EventSource` connection.
   - **Self-healing partial cache**: if Manim exits with `InvalidDataError` / corrupted `partial_movie_files` on attempt 1, `RenderManager` purges `media_dir/videos` (preserving `Tex`/`texts` SVGs) and retries once with `--disable_caching`.
   - **Zero-reencode `+faststart` remux**: `remux_mp4_faststart()` moves the MP4 `moov` atom to the front (`ffmpeg -c copy -movflags +faststart`) before atomic cache publish for instant progressive playback in Safari, WeChat, web embeds, and PowerPoint Online.

---

## 3. Frontend State Management Overview

ManimStage separates **document truth**, **ephemeral workbench UI**, and **saved project persistence** into three focused Zustand stores under `frontend/src/store/`:

| Store | Middleware & Modules | Owns |
| :--- | :--- | :--- |
| **`useSceneStore`** (`useSceneStore.ts`) | `zustand` + `immer` + `zundo` (`temporal` undo/redo) | The active `SceneDocument` (`meta`, `settings`, `objects`, `timeline`), atomic scene mutations, coalesced canvas drag undo batches, 1-click formula derivation (`TransformMatchingTex`), and One-Click Clear Stage. |
| **`useWorkbenchStore`** (`useWorkbenchStore.ts`) | Modularized via `store/workbench/`:<br>• `types.ts` — state & action contracts<br>• `storage.ts` — `localStorage` prefs & step↔drawer mapping<br>• `envSlice.ts` — Env Doctor & TinyTeX modal state<br>• `renderSlice.ts` — preview/export/still jobs & SSE lifecycle | Guided 3-step flow (`activeStep: 1 \| 2 \| 3`), selection target, `StageView` (`canvas` / `video` / `split` / `code`), drawers/modals, video playback sync, Code Free-Edit override (`codeEditUnlocked` / `customCode`), toast notifications, and `EN / 中文` language state. |
| **`useProjectsStore`** (`useProjectsStore.ts`) | `storageMigration.ts` (one-time legacy key migration) | Multi-project library in `localStorage` (`manim-stage:projects:v1`), active project tracking, and quota-safe persistence (`persistProjects` returns `false` on `QuotaExceededError` so the UI surfaces `saveStatus: "error"`). |

---

## 4. Runtime Boundaries: Frontend, Backend & Desktop

| Layer | Process / Runtime | Responsibilities & Trust Boundary |
| :--- | :--- | :--- |
| **Frontend** (`frontend/`) | Browser SPA or Tauri WebView (`http://127.0.0.1:5173` in dev, `http://127.0.0.1:8765` in CLI, `tauri.localhost` in Desktop, or static Playground) | Visual 2D canvas (`SchematicOverlay` + `stageGeometry`), KaTeX preview, pure-TS validation & Python compilation, CodeMirror 6 editor. In **Playground mode** (`VITE_PLAYGROUND_MODE=true`), all backend calls are disabled and the app runs 100% client-side. |
| **Backend** (`backend/`) | Local FastAPI + Uvicorn process bound to `127.0.0.1` (default port `8765`, overridden via `MANIM_STAGE_PORT`) | Executes local Manim CE, FFmpeg, and optional LaTeX inside a pure-ASCII isolated `MANIM_STAGE_WORKDIR` (avoiding `pdflatex`/`dvisvgm` failures on non-ASCII checkout paths). Enforces middleware order: **`HostAllowlistMiddleware`** (blocks DNS rebinding; loopback hosts only) → **`CORSMiddleware`** (strict localhost + Tauri origins, `allow_credentials=False`) → **`WriteApiGuardMiddleware`** (requires `X-ManimStage-Client: 1` + allowed `Origin` on `POST`/`DELETE /api/*` and JSON `Content-Type` on `POST /api/render`, while leaving `GET`/`HEAD`/`OPTIONS` open for SSE and `<video>`/`<img>`). In CLI mode, serves built `frontend/dist` via `/assets` and explicit `GET /`. |
| **Desktop** (`desktop/`) | Tauri v2 native shell (`src-tauri/src/{lib.rs, backend.rs}`) | Spawns the bundled Python 3.12 + Manim CE + FFmpeg sidecar on launch. `pick_port()` prefers `8765` and falls back to an OS-assigned ephemeral port, exporting `MANIM_STAGE_PORT` so the backend allowlist accepts that exact port. Exposes `get_backend_info` and `restart_backend` commands to the WebView. Ensures zero orphan renders via idempotent shutdown on `WindowEvent::Destroyed` / `RunEvent::Exit`, Unix process-group termination, and a **Win32 Job Object (`JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`)** so the Windows kernel reaps Python/Manim/FFmpeg/pdflatex even on crash or Task Manager termination. Note: `tauri.localhost` is permitted as a CORS/CSRF `Origin`, never as a `Host` header. |

---

## 5. "Where to Change X" Quick Entrypoints

| Task | Primary Files to Touch | Notes / Verification |
| :--- | :--- | :--- |
| **Add a new 2D block (Mobject) or animation** | `frontend/src/core/ir/{types.ts, schema.ts}`<br>`schema/scene.v1.schema.json`<br>`frontend/src/core/registry/{objects/, animations/, index.ts}`<br>`frontend/src/components/Stage/geometry/objectBounds.ts`<br>`frontend/src/components/Stage/schematic/ShapeLayer.tsx` | Follow the full step-by-step guide in [`docs/contributing-a-node.md`](contributing-a-node.md). Add bilingual labels (`EN / 中文`) and tests in `frontend/tests/compiler.test.ts`. |
| **Add a static validation rule or LaTeX guardrail** | `frontend/src/core/codegen/validator/{objectRules.ts, timelineRules.ts, dependencyGraph.ts}`<br>`frontend/src/core/helpers/latexTokens.ts` | Keep `core/` React/DOM-free. Include bilingual `message` / `messageEn` and unit tests in `frontend/tests/validator.test.ts`. |
| **Add or update a built-in teaching template** | `frontend/src/templates/<name>.ts`<br>`frontend/src/templates/{index.ts, localize.ts}`<br>`examples/templates/<name>.json` | English overlay in `localize.ts` must stay pure ASCII. `frontend/tests/templates.test.ts` checks Zod validity, 0 errors/warnings, JSON sync, and ASCII compliance. |
| **Change export formats, caching, or post-processing** | `backend/app/services/render_process.py` (`+faststart`, Manim flags, alpha AST strip)<br>`backend/app/services/render_cache.py` (L1 hash, LRU)<br>`backend/app/services/render_manager.py` (queue, retry, SSE)<br>`backend/app/routers/media.py` (cache stats & purge) | Update `backend/tests/test_render_manager.py` and `backend/tests/test_api.py`; run live `test_integration_manim.py` when changing FFmpeg/Manim flags. |
| **Improve error diagnosis or Env Doctor / TinyTeX** | `backend/app/services/error_parser.py`<br>`backend/app/services/env_doctor.py`<br>`backend/app/services/{tinytex_installer.py, tinytex_archive.py}`<br>`backend/app/path_discovery.py` | Keep all messages bilingual via `backend/app/i18n.py`. Cover new patterns in `backend/tests/test_error_parser.py`. |
| **Touch desktop packaging, sidecar startup, or release installers** | `desktop/src-tauri/src/{backend.rs, lib.rs}`<br>`desktop/src-tauri/tauri.conf.json`<br>`scripts/{build_portable_runtime.py, build_desktop.ps1, generate_icons.py}`<br>`.github/workflows/release.yml` | Verify Rust changes with `cargo check` in `desktop/src-tauri/`. Preserve Win32 Job Object and dynamic `MANIM_STAGE_PORT` handling. |

---

## Further Reading

- **Contributing Guide & Local Verification Commands**: [`CONTRIBUTING.md`](../CONTRIBUTING.md)
- **Registry Walkthrough (Adding a New Manim Node)**: [`docs/contributing-a-node.md`](contributing-a-node.md)
- **Scene IR v1.0 JSON Schema**: [`schema/scene.v1.schema.json`](../schema/scene.v1.schema.json)
- **Local Security Model**: [`SECURITY.md`](../SECURITY.md)
- **Community & Competitive Pain-Point Audit**: [`docs/competitive-audit.md`](competitive-audit.md)
