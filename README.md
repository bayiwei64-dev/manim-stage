# ManimStage

> **What You See Is Source Code — Local-First Visual Workbench for Manim Community Edition**  
> **所见即源码的本地优先 Manim 可视化数学动画工作台（EN / 中文双语）**

Build 3Blue1Brown-style mathematical & scientific animations visually with a **60fps world-space canvas, 1-click formula derivation wizard, live `ValueTracker` + `always_redraw` calculus linkage, and proportional timeline**, while deterministically generating clean, PEP8-compliant, standalone Manim CE `.py` source code.

[![Version](https://img.shields.io/badge/ManimStage-2.1.0-38BDF8.svg)](README.md)
[![Schema](https://img.shields.io/badge/Scene%20IR-v1.0-A78BFA.svg)](schema/scene.v1.schema.json)
[![Python](https://img.shields.io/badge/Python-3.11%2B-83C167.svg)](backend/pyproject.toml)
[![Manim CE](https://img.shields.io/badge/Manim%20CE-v0.18%2B%20%2F%20v0.22-FACC15.svg)](https://www.manim.community/)
[![License: MIT](https://img.shields.io/badge/License-MIT-94A3B8.svg)](LICENSE)

---

## Key Highlights (v2.1.0)

- **Single Source of Truth ("What You See Is Source Code")**: Every object, layout rule, and timeline step lives in structured **Scene JSON IR** (`.manim-stage.json`) and compiles in `<5ms` via a pure TypeScript engine into clean, zero-comment-clutter Manim CE Python. Use the **50/50 Split View** to watch CodeMirror 6 `.py` highlight in sync as you drag objects on canvas, or export `.py` to run `manim -qh scene.py SceneName` anywhere.
- **3Blue1Brown Mathematical Linkage (`ValueTracker` + `always_redraw`)**:
  - Add a non-visual `ValueTracker` parameter controller (`t`), bind it to **Area Under Curve** (`axes.get_area`), **Dynamic Curve Dot** (`axes.i2gp`), and **Screen-Space Dynamic Tangent Line** (central-difference screen-space helper accurate even on non-isotropic axes!), then animate `t` smoothly with `set_value`!
  - Static validator detects `always_redraw` + `FadeIn`/`FadeOut` parallel updater-freeze conflicts (`ALWAYS_REDRAW_TRACKER_CONFLICT`) before you render.
- **60fps Interactive World-Space Canvas + 1-Click Formula Derivation**:
  - Direct dragging with magnetic snapping (`0.15` world units to axes, sibling centers, and `0.25` grid; hold `Alt` to disable), live `(x, y)` HUD, coalesced 1-step Undo, direct geometry handles (radius, rect size, arrow/line endpoints), and **0ms live KaTeX math rendering** right on canvas.
  - Select any `MathTex` formula and click **Derive Next Step (`✨ 推导下一步`)** to auto-extract Manim-safe shared tokens (`autoIsolateLatexTokens`) and generate a `TransformMatchingTex` step in 1 click.
- **14 Manim Building Blocks + 13 Animations** (Registry Pattern):
  - **Math & Text**: `MathTex` (20+ LaTeX quick snippets + 0ms KaTeX preview), `Text` (zero-LaTeX native Unicode)
  - **Graphs & Trackers**: `Axes`, `function_plot` (recursive-descent safe math sanitizer — zero `eval`), `Area` (static & dynamic integral area), `NumberLine` (custom rotation), `ValueTracker`
  - **Geometry**: `Circle`, `Rectangle` / `RoundedRectangle`, `Dot` (world / `axes.c2p` / dynamic `axes.i2gp`), `Line` / `DashedLine` (two-point or dynamic screen-space tangent)
  - **Annotations**: `Arrow`, `SurroundingRectangle` (lazy declaration), `Brace` (lazy declaration, zero-LaTeX Pango text or LaTeX formula)
  - **Animations**: `Write`, `Create`, `FadeIn`, `GrowFromCenter`, `TransformMatchingTex`, `Indicate`, `Circumscribe`, `SetColor`, `MoveTo`, `Shift`, `Scale`, `SetValue`, `FadeOut` + `Wait` & One-Click **Clear Stage (`FadeOut` active visual objects only)**.
- **Fast Iteration, Transparent Exports & Bilingual UX (`EN / 中文`)**:
  - **Single-Step Fast Preview** (`self.next_section(skip_animations=...)`) and **Current-Step Still PNG (`-s`)** right on every timeline step card!
  - **Multi-Aspect & Alpha Transparency Exports**: `16:9` widescreen, `9:16` vertical shorts, `1:1` square (exact square-pixel `frame_width`/`frame_height`), **MP4**, **Transparent WebM (VP9 Alpha)**, **GIF / Transparent GIF**, and **Transparent PNG** with checkerboard preview!
  - **Full Bilingual (`EN / 中文`)**: One-click language switch across UI, Registry Inspector, Diagnostics, Backend Env Doctor/Progress/Errors, and pure-ASCII English overlays for all 8 templates (never renders missing-glyph tofu boxes on English Linux/macOS machines).
  - **Zero-Backend Online Playground Mode** (`VITE_PLAYGROUND_MODE=true` or automatic fallback): Design visually, preview live KaTeX + interactive canvas, inspect & copy clean `.py` locally with calm guidance and zero red error dialogs.
  - **Localhost Security & Windows CJK Path Immunity**: Host allowlist + write-API CSRF header/origin guards on `127.0.0.1:8765`, pure-ASCII isolated workdir (`MANIM_STAGE_WORKDIR`), and L1 SHA-256 content-hash caching.

---

## Workbench Overview

| Pane | Capabilities |
| :--- | :--- |
| **TopBar** | Brand (`ManimStage`) + editable title, **Templates (8)**, **Projects**, Undo/Redo, **`中 / EN`** toggle, Env Doctor / Playground pill, Quality selector, Render CTA (`Ctrl+Enter`), **Export menu** (MP4 / Transparent WebM / GIF / Transparent GIF / Still PNG / `.py` / `.manim-stage.json`), and **`⚙` Settings popover** (Auto-Preview, Cache Bypass, Free Code Edit, Shortcuts `?`) |
| **Left Sidebar** | 4-category library of **14 Manim blocks** (including non-visual `ValueTracker`) + Scene Outliner with diagnostics, duplicate, and safe reference-cleaning delete |
| **Center Stage (4 Modes)** | **Canvas** (60fps drag, snap, handles, live KaTeX) · **Preview** (Pro Video Player, frame-step, speed, PNG snapshot, transparent checkerboard) · **Split View** (50/50 Stage + synced CodeMirror `.py`) · **Code** (bidirectional `SourceMap` highlighting) + Focus Mode (`F`) |
| **Right Inspector** | Registry-driven bilingual Inspector with **Formula Derivation Wizard**, 0ms KaTeX preview, live math expression check, 3B1B color palette, 3-mode placement editor, and 1-click Quick Animation bar |
| **Bottom Timeline** | Proportional time ruler, synced playhead, click-to-seek timestamps, drag-and-drop reorder, **Per-Step Preview & Still PNG**, **One-Click Clear Stage**, parallel action composer, and `Wait` cards |

---

## Architecture

```mermaid
flowchart LR
    subgraph Frontend["ManimStage Frontend (React + TypeScript + Vite + Tailwind · EN/ZH)"]
        Canvas["Interactive World-Space Canvas\nDrag · Snap · Handles · KaTeX · Area/Tangent"]
        Store["Zustand + Immer + Zundo\n(SceneDocument IR · Undo · Local Projects)"]
        Core["Pure TS Core Engine\n14 Objects · 13 Animations · Sanitizer · Compiler"]
        Stage["Pro Video Player · CodeMirror 6 · Timeline Playhead\n(Out-of-Band SourceMap · Single-Step Preview)"]
        Canvas <--> Store
        Store --> Core
        Core -->|"Clean .py + SourceMap + Schedule + Diagnostics"| Stage
    end

    subgraph Backend["Local Render Engine (Python FastAPI · 127.0.0.1:8765)"]
        Sec["Localhost Security Guard\nHost Allowlist + X-ManimStage-Client + Origin"]
        Env["Env Doctor\nTool Probing & Bilingual Hints"]
        Pre["AST Preflight\nSyntax & LaTeX Check"]
        Mgr["Render Manager\nL1 SHA-256 Cache · Multi-Aspect · WebM/GIF/PNG · SSE"]
        WorkDir["Pure-ASCII Workdir (MANIM_STAGE_WORKDIR)\ncache/ · media/ · jobs/"]
        Sec --> Pre --> Mgr --> WorkDir
    end

    Manim["Local Manim CE + FFmpeg + Optional LaTeX"]

    Core -->|"POST /api/render (code, quality, aspectRatio, outputFormat, transparent)"| Sec
    Mgr -->|"Bilingual SSE Progress/Logs + Range MP4 / WebM / GIF / PNG"| Stage
    Env <-->|"GET /api/env (X-ManimStage-Lang)"| Frontend
    WorkDir <--> Manim
```

---

## Built-in Teaching Templates (8 Curated Templates)

All 8 templates are available in both **English (pure ASCII)** and **Chinese** inside the Template Gallery, and stored as importable JSON in [`examples/templates/`](examples/templates/):

| Template ID | Title (EN / 中文) | Aspect | LaTeX | Highlights |
| :--- | :--- | :---: | :---: | :--- |
| `geometry-basics` *(default)* | Geometry & Text Starter / **几何与文字入门（免 LaTeX）** | `16:9` | No | Shapes, arrows, shifts, and lazy highlight box |
| `calculus-dynamic` | Dynamic Area & Tangent / **微积分动态面积与切线（3B1B 联动）** | `16:9` | No | `ValueTracker` + `always_redraw` integral `Area`, sliding `Dot`, dynamic tangent `Line` |
| `quadratic-explorer` | Quadratic Curves Explorer / **二次函数图像分析（免 LaTeX）** | `16:9` | No | `Axes` + dual parabola comparison (`x**2` vs `0.5*x**2 - 1`) |
| `tangent-analysis` | Tangent Point & Brace / **函数切点与大括号标注（免 LaTeX）** | `16:9` | No | `axes.c2p` dot, `DashedLine`, `Scale`, and curly `Brace` |
| `number-line-interval` | Number Line Interval / **数轴区间与动态变色（免 LaTeX）** | `16:9` | No | `NumberLine`, closed interval segment, `Brace`, `SetColor` & `Scale` |
| `sine-derivative` | Sine & Derivative Morph / **正弦函数与导数推导** | `16:9` | Yes | Linked `sin(x)`/`cos(x)` plots + `TransformMatchingTex` |
| `pythagorean-proof` | Pythagorean Derivation / **勾股定理公式推导** | `16:9` | Yes | Chained `TransformMatchingTex` + `Circumscribe` |
| `euler-shorts` | Beauty of Euler's Formula / **欧拉公式之美（9:16 竖屏短视频）** | `9:16` | Yes | Vertical portrait complex unit circle + Euler's identity morph |

---

## Quick Start (Windows / macOS / Linux)

### Prerequisites

- **Python 3.11+** (`requires-python >= 3.11`)
- **Node.js 18+** (20 LTS recommended, only required for frontend dev/build)
- **FFmpeg** (required for MP4 / WebM / GIF encoding)
- **LaTeX** (optional — only needed for `MathTex` and tick numbers; TeX Live or MiKTeX on Windows, MacTeX/BasicTeX on macOS, TeX Live on Linux)

### Option 1: Single-Command CLI (`manim-stage`)

Once the frontend is built (`cd frontend && npm install && npm run build`) and backend is installed (`pip install -e backend`):

```bash
manim-stage
```

Launches the single-port SPA + FastAPI render server on **http://127.0.0.1:8765** and opens your browser automatically! (Options: `--host`, `--port`, `--no-browser`, `--static-dir`.)

### Option 2: Dev Launcher Scripts (Hot Reload)

- **Windows**: Double-click `start.bat` or run `.\scripts\dev.ps1`
- **macOS / Linux**: `chmod +x ./scripts/dev.sh && ./scripts/dev.sh`

Scripts automatically prefer `uv` when installed and gracefully fall back to `python -m venv` + `pip` when `uv` is absent. Open **http://localhost:5173** (API docs at `http://127.0.0.1:8765/docs`).

### Option 3: Static Online Playground Build (No Backend)

```bash
cd frontend
VITE_PLAYGROUND_MODE=true npm run build
```

Deploy `frontend/dist` to any static host (GitHub Pages, Netlify, Cloudflare Pages) as a zero-backend visual Manim `.py` builder!

### Environment Variables

| Variable | Purpose |
| :--- | :--- |
| `MANIM_STAGE_WORKDIR` | Override isolated pure-ASCII render/cache workdir (fallback: `MANIM_STUDIO_WORKDIR` -> local appdata/temp) |
| `MANIM_STAGE_STATIC_DIR` | Override SPA `dist/` directory served by `manim-stage` |
| `MANIM_STAGE_ALLOWED_ORIGINS` | Optional comma-separated extra allowed localhost `Origin`s |
| `VITE_PLAYGROUND_MODE` | Set `true` at Vite build time for static Online Playground mode |

---

## Running Tests

```bash
# Frontend Core Engine tests (expression sanitizer, validator, compiler, helpers, 8 templates EN+ZH) & build
cd frontend
npm test
npm run build

# Backend tests (security guards, bilingual responses, multi-aspect, WebM/GIF/PNG alpha, CLI, live Manim CE)
cd backend
pytest tests -v
```

---

## Project Structure

```text
manim-stage/
├── frontend/
│   ├── src/
│   │   ├── core/            # Pure TS Core Engine (IR, Zod, 14 Objects + 13 Animations, Sanitizer, Validator, Compiler)
│   │   ├── templates/       # 8 built-in teaching templates + pure-ASCII EN localizer
│   │   ├── i18n/            # Full EN / 中文 UI translation dictionary & hook
│   │   ├── store/           # Zustand + Immer + Zundo (Undo coalescing, formula wizard, clear-stage, local projects)
│   │   ├── services/        # Hardened FastAPI / SSE / transparent media / cache client
│   │   └── components/      # Resizable 4-pane workbench (Canvas, VideoPlayer, CodeMirror, Inspector, Timeline, Modals)
│   └── tests/               # Vitest unit & template suites
├── backend/
│   ├── app/                 # FastAPI app, CLI (`manim-stage`), security middleware, Env Doctor, Render Manager
│   └── tests/               # Pytest unit & live Manim CE integration tests
├── schema/
│   └── scene.v1.schema.json # SceneDocument v1.0 JSON Schema (Draft 2020-12)
├── examples/
│   └── templates/           # 8 importable .json scene examples
├── docs/
│   └── contributing-a-node.md # 5-minute guide to adding a new Manim object or animation
├── scripts/                 # Cross-platform dev.ps1 / dev.sh launchers
└── start.bat                # One-click Windows launcher
```

---

## Contributing & License

- See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, architecture boundaries, and PR checks.
- See [Adding a Manim Node in 5 Minutes](docs/contributing-a-node.md) to extend the Registry with just 1 descriptor file.
- Licensed under the [MIT License](LICENSE).
