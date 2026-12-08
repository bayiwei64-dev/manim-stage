# ManimStage

**English** | [简体中文](README.zh-CN.md)

**A local-first 2D visual workbench that compiles Scene JSON into clean, standalone Manim Community Edition Python.**

*Focused strictly on **2D** mathematics, graphs, geometry, and formula derivations for Manim CE (`v0.18–v0.22`) — zero vendor lock-in, zero runtime wrapper library.*

[![CI](https://github.com/bayiwei64-dev/manim-stage/actions/workflows/ci.yml/badge.svg)](https://github.com/bayiwei64-dev/manim-stage/actions/workflows/ci.yml)
[![Release v2.2.0](https://img.shields.io/badge/Version-v2.2.0-6366F1.svg)](https://github.com/bayiwei64-dev/manim-stage/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-94A3B8.svg)](LICENSE)
[![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B-83C167.svg)](backend/pyproject.toml)
[![Manim CE v0.18–v0.22](https://img.shields.io/badge/Manim%20CE-v0.18%E2%80%93v0.22-FACC15.svg)](https://www.manim.community/)

### Start in 30 Seconds — 3 Ways to Run

| Path | Best For | Setup Time | How to Start |
| :--- | :--- | :---: | :--- |
| **1. Online Playground** | Zero-install browser tryout (visual 2D editing, live KaTeX preview, `.py` export) | **0 sec** | Open **[bayiwei64-dev.github.io/manim-stage](https://bayiwei64-dev.github.io/manim-stage/)** *(runs 100% client-side with no backend)* |
| **2. Standalone Desktop App** | Beginners & educators who want local MP4 / GIF / WebM / PNG rendering with zero CLI setup | **1 click** | Download **Windows (`.exe`)**, **macOS Apple Silicon (`.dmg`)**, or **Linux (`.AppImage`)** from **[GitHub Releases](https://github.com/bayiwei64-dev/manim-stage/releases)**, double-click & run *(bundles Python 3.12, Manim CE & FFmpeg)* |
| **3. Developer / CLI Install** | Contributors & existing Python/Manim users | **2 min** | Run `start.bat` (Windows) / `./scripts/dev.sh` (macOS/Linux), or install with `pip install -e backend && manim-stage` |

> **First-Time Desktop Tips:**
> - **Windows SmartScreen**: Because open-source builds are currently unsigned, Windows may show *"Windows protected your PC"* on first launch — click **More info → Run anyway** to proceed.
> - **Math Formulas (`MathTex` / TinyTeX)**: Non-LaTeX scenes (`Text`, shapes, `Axes`, plots, `ValueTracker`) render immediately out of the box. Whenever you need `MathTex`, open **Env Doctor** in the app and click **One-Click Install Math Engine (TinyTeX)** to install LaTeX on demand.

![ManimStage 2D Visual Workbench](docs/assets/workbench-en.png)

---

## Real Rendered Examples

All three GIFs below were exported directly from built-in ManimStage templates and rendered locally with **Manim CE `v0.22.1`** (zero manual post-editing):

| Calculus Tangent & Area Sweep (16:9 · No LaTeX) | Sine Function & Derivative Morph (16:9 · LaTeX) | Euler's Formula Shorts (9:16 · LaTeX) |
| :---: | :---: | :---: |
| <img src="docs/assets/demo-calculus-sweep.gif" width="300" alt="Calculus Tangent and Area Sweep rendered from ManimStage" /> | <img src="docs/assets/demo-sine-derivative.gif" width="300" alt="Sine Function and Derivative Morph rendered from ManimStage" /> | <img src="docs/assets/demo-euler-shorts.gif" width="168" alt="Euler's Formula 9:16 Vertical Shorts rendered from ManimStage" /> |
| `ValueTracker` + `always_redraw` integral `Area`, sliding curve `Dot`, and screen-space tangent `Line` | `MathTex` + `TransformMatchingTex` with `SurroundingRectangle` & `Indicate` | Portrait `config.frame_width = 4.5` complex unit circle & Euler's identity morph |

---

## Zero Lock-In Escape Hatch

ManimStage treats `.manim-stage.json` as structured 2D Scene IR and compiles it in the browser into readable, PEP8-formatted Manim CE Python with **no runtime wrapper library and no marker-comment clutter**.

Below is the **verbatim, unmodified `.py` output** compiled from the `sine-derivative` template above:

```python
from manim import *
import numpy as np


class SineDerivativeScene(Scene):
    def construct(self):
        self.camera.background_color = "#0F172A"

        # Objects
        title = Text("Sine Function and Its Derivative", font_size=38, color="#FFFFFF", weight=BOLD)
        title.to_edge(UP, buff=0.45)

        axes_1 = Axes(
            x_range=[-3.5, 3.5, 1],
            y_range=[-1.5, 1.5, 1],
            x_length=8.5,
            y_length=3.6,
            tips=True,
            axis_config={"color": "#94A3B8", "include_numbers": True},
        )
        axes_1.move_to([0, 0.25, 0])

        graph_sin = axes_1.plot(lambda x: np.sin(x), x_range=[-3.14, 3.14], color="#38BDF8", stroke_width=4.5)

        graph_cos = axes_1.plot(lambda x: np.cos(x), x_range=[-3.14, 3.14], color="#FACC15", stroke_width=4.5)

        formula_sin = MathTex(r"f(x) = \sin(x)", substrings_to_isolate=[r"x", r"="], font_size=46, color="#38BDF8")
        formula_sin.to_edge(DOWN, buff=0.55)

        formula_cos = MathTex(r"f'(x) = \cos(x)", substrings_to_isolate=[r"x", r"="], font_size=46, color="#FACC15")
        formula_cos.to_edge(DOWN, buff=0.55)

        # Timeline
        self.play(FadeIn(title, shift=DOWN * 0.25), run_time=0.8)
        self.play(Create(axes_1), run_time=1.2)
        self.play(
            Create(graph_sin),
            Write(formula_sin),
            run_time=1.5,
        )
        self.wait(0.8)
        self.play(
            TransformMatchingTex(formula_sin, formula_cos),
            Create(graph_cos),
            run_time=1.5,
        )
        highlight_formula = SurroundingRectangle(formula_cos, color="#FACC15", buff=0.3, corner_radius=0.14, stroke_width=3.5, fill_opacity=0.08)
        self.play(Create(highlight_formula), run_time=0.8)
        self.play(Indicate(formula_cos, color="#FACC15", scale_factor=1.08), run_time=1)
        self.wait(1.4)
```

Export that file and walk away from ManimStage completely—it renders identically with stock Manim CE:

```bash
manim -qh sine_derivative.py SineDerivativeScene
```

Dynamic linkage templates (like `calculus-dynamic`) likewise emit standard `ValueTracker` + `always_redraw` Manim CE code (`manim -qh calculus_dynamic.py CalculusDynamicScene`). Non-`16:9` exports (`9:16` / `1:1`) include a clean CLI resolution hint comment (`-r 480,854` or `-r 600,600`) above `config.frame_width` so standalone renders preserve square pixels.

---

## Why ManimStage?

Different Manim workflows optimize for different stages of production. ManimStage is meant to complement—not replace—code-first editors:

| Tool | Workflow | Code Output | Best Fit | Tradeoffs |
| :--- | :--- | :--- | :--- | :--- |
| **ManimStage** | Visual 2D Scene JSON → interactive canvas + timeline → local Manim CE render | Deterministic, standalone Manim CE `.py` with out-of-band `SourceMap` | Fast 2D layout, formula derivations, classroom/talk visuals, prototyping scenes you later extend in code | Strictly 2D Manim CE; complex custom updaters/algorithms still belong in Python |
| **VS Code + Manim Sideview** | Code-first Python IDE with side-by-side preview | Hand-written Python (full Manim API) | Production scenes with custom mobjects, loops, data pipelines, or 3D | Slower visual placement tweaking and higher onboarding barrier for non-coders |
| **PyQt `manim-studio`** | Python-native desktop GUI directly coupled to the Manim runtime & Qt widgets | Direct runtime state / Python integration | Interactive desktop exploration inside a Python/Qt environment | Tighter desktop runtime coupling; not a browser-based zero-backend Playground |
| **AI Prompt-to-Manim wrappers** | Natural-language prompts → LLM-generated scripts | Non-deterministic generated Python | Rough initial brainstorming or quick throwaway drafts | Fragile timing/layout control, version drift, and iterative debugging overhead |

For a detailed, evidence-backed breakdown of Manim community pain points vs. ManimStage's codebase, see [`docs/competitive-audit.md`](docs/competitive-audit.md).

---

## Core 2D Capabilities

- **14 2D Building Blocks (Registry Pattern)**:
  - **Math & Text**: `MathTex` (LaTeX quick snippets + instant KaTeX preview), `Text` (zero-LaTeX Unicode)
  - **Graphs & Linkage**: `Axes`, `function_plot` (whitelisted recursive-descent parser), `Area` (static or `ValueTracker`-driven integral area), `NumberLine` (rotatable), non-visual `ValueTracker`
  - **Geometry**: `Circle`, `Rectangle` / `RoundedRectangle`, `Dot` (world coords, `axes.c2p`, or dynamic `axes.i2gp`), `Line` / `DashedLine` (two-point or screen-space dynamic tangent)
  - **Annotations**: `Arrow`, `SurroundingRectangle` (lazy declaration), `Brace` (lazy declaration, plain text or LaTeX)
- **13 Animations + Guided 3-Step Flow**: `Write`, `Create`, `FadeIn`, `GrowFromCenter`, `TransformMatchingTex`, `Indicate`, `Circumscribe`, `SetColor`, `MoveTo`, `Shift`, `Scale`, `SetValue`, `FadeOut`, plus `Wait` cards, parallel action steps, and **One-Click Clear Stage** (`FadeOut` for active visual objects only).
- **Interactive 2D World-Space Canvas**: Direct drag with magnetic snapping (`0.15` world units; hold `Alt` to bypass), geometry handles, coalesced Undo, and instant KaTeX rendering without waiting on `pdflatex`.
- **1-Click Formula Derivation & Static Guardrails**: Auto-isolate shared tokens (`autoIsolateLatexTokens`) for `TransformMatchingTex`, plus pre-render warnings for non-ASCII/CJK characters in `MathTex`, unsafe `substrings_to_isolate` entries, and out-of-frame `16:9`↔`9:16`/`1:1` placements.
- **Resilient Local Render Engine**: **Single-Step Fast Preview** (`self.next_section(skip_animations=...)`), per-step **Still PNG (`-s`)**, dual-lane queue (preemptible preview vs. isolated FIFO export), L1 SHA-256 render cache with full `media/videos` cleanup, **self-healing `partial_movie_files` recovery** (auto-clears corrupted partial caches and retries once cleanly), and 50/50 **Split View** with CodeMirror 6 highlighting.
- **Aspect Ratios & Web-Ready Exports**: `16:9`, `9:16`, and `1:1` square-pixel frames; **MP4** (automatically remuxed with zero-reencode `ffmpeg -movflags +faststart` for instant progressive playback in Safari, WeChat, web embeds, and PowerPoint Online), **GIF / Transparent GIF**, **Transparent WebM (VP9 Alpha)**, and **Transparent PNG** with checkerboard preview.
- **Full `EN / 中文` UI & Zero-LaTeX Degradation**: Instant bilingual switch across UI, Inspector, diagnostics, and Env Doctor. Scenes without `MathTex` render cleanly with zero LaTeX installation (axes and number lines automatically fall back from LaTeX tick labels when `pdflatex` is absent).

### Built-in Templates (`examples/templates/`)

All 8 templates include both pure-ASCII English overlays and Chinese variants:

| Template | Aspect | LaTeX | Highlights |
| :--- | :---: | :---: | :--- |
| `geometry-basics` *(default)* | `16:9` | No | Shapes, arrows, shifts, and lazy highlight box |
| `calculus-dynamic` | `16:9` | No | `ValueTracker` + `always_redraw` integral `Area`, curve `Dot`, screen-space tangent `Line` |
| `quadratic-explorer` | `16:9` | No | `Axes` + dual parabola comparison (`x**2` vs `0.5*x**2 - 1`) |
| `tangent-analysis` | `16:9` | No | `axes.c2p` dot, `DashedLine`, `Scale`, and `Brace` |
| `number-line-interval` | `16:9` | No | `NumberLine`, interval segment, `Brace`, `SetColor`, and `Scale` |
| `sine-derivative` | `16:9` | Yes | Linked `sin(x)` / `cos(x)` plots + `TransformMatchingTex` |
| `pythagorean-proof` | `16:9` | Yes | Chained `TransformMatchingTex` + `Circumscribe` |
| `euler-shorts` | `9:16` | Yes | Portrait complex unit circle + Euler's identity morph |

---

## Manim Compatibility

> **Important:** ManimStage targets **2D Manim Community Edition (`v0.18–v0.22`)** only.  
> It is **NOT compatible with `manimgl`** (3Blue1Brown's OpenGL fork).

---

## Detailed Installation & Quick Start

### Path 1: Online Playground (0-Second Browser Tryout)

Build or deploy the zero-backend static bundle — runs 100% in the browser for 2D layout, live KaTeX preview, and `.py` codegen:

```bash
cd frontend
npm install
VITE_PLAYGROUND_MODE=true npm run build
```

Deploy `frontend/dist` to any static host, or enable GitHub Pages using [`.github/workflows/pages.yml`](.github/workflows/pages.yml) (uses `VITE_BASE_PATH`).

### Path 2: Standalone Desktop App (Recommended for Local Video Rendering)

Download the prebuilt installer from **[GitHub Releases](https://github.com/bayiwei64-dev/manim-stage/releases)** (built by [`.github/workflows/release.yml`](.github/workflows/release.yml)):

- **Windows**: `ManimStage_*_x64-setup.exe` (NSIS installer, no admin privileges required)
- **macOS (Apple Silicon)**: `ManimStage_*_aarch64.dmg`
- **Linux**: `ManimStage_*_amd64.AppImage`

Everything needed for local video rendering (**Python 3.12**, **Manim Community Edition**, and **FFmpeg**) is bundled inside the app—no terminal, no `pip`, and no system `PATH` configuration required.

- **Windows SmartScreen Note**: Because open-source releases are currently unsigned, Windows Defender SmartScreen may show *"Windows protected your PC"* on first launch. Click **More info → Run anyway** to proceed.
- **On-Demand LaTeX (`MathTex` / TinyTeX)**: To keep the installer compact, LaTeX is not bundled upfront. All non-LaTeX scenes render immediately; whenever you want `MathTex`, open **Env Doctor** (or click the prompt inside the formula inspector) and click **One-Click Install Math Engine (TinyTeX)**.
- **Building the Windows Installer Locally**: With Rust (`x86_64-pc-windows-msvc`), Node.js 20+, and Python 3.12 installed, run `.\scripts\build_desktop.ps1`.

### Path 3: Developer / CLI Install

#### Prerequisites (Source / CLI Mode)

- **Python 3.11+** (`requires-python >= 3.11`)
- **Manim Community Edition (`v0.18–v0.22`)** (installed automatically by `pip install -e backend`)
- **FFmpeg** (required for MP4, WebM, and GIF encoding)
- **LaTeX** *(optional)* — only needed for `MathTex` and LaTeX tick labels (`TeX Live` / `MiKTeX` on Windows, `MacTeX` on macOS, `TeX Live` on Linux)
- **Node.js 20+ (LTS)** *(only needed for frontend development or building `frontend/dist`; single-port `manim-stage` serves prebuilt static assets with zero Node.js at runtime)*

#### Option A: Hot-Reload Dev Launchers

- **Windows**: Double-click [`start.bat`](start.bat) or run `.\scripts\dev.ps1`
- **macOS / Linux**:
  ```bash
  chmod +x ./scripts/dev.sh && ./scripts/dev.sh
  ```

The launchers prefer `uv` when available and fall back to `python -m venv` + `pip`. Open **http://127.0.0.1:5173** (API docs at `http://127.0.0.1:8765/api/docs`, also redirected from `/docs`).

#### Option B: Single-Port CLI (`manim-stage`)

Build the frontend once, install the backend package, and serve everything from a single local port:

```bash
cd frontend && npm install && npm run build
cd ..
pip install -e backend
manim-stage
```

Opens **http://127.0.0.1:8765** automatically (CLI flags: `--host`, `--port`, `--no-browser`, `--static-dir`).

### Environment Variables

| Variable | Purpose |
| :--- | :--- |
| `MANIM_STAGE_WORKDIR` | Override isolated pure-ASCII render/cache workdir (legacy `MANIM_STUDIO_WORKDIR` is still read as a fallback) |
| `MANIM_STAGE_PORT` | Dynamic backend port exported by the CLI and Tauri desktop sidecar so CORS/CSRF origin checks follow custom ports |
| `MANIM_STAGE_STATIC_DIR` | Override the built `frontend/dist` directory served by `manim-stage` |
| `MANIM_STAGE_ALLOWED_ORIGINS` | Comma-separated extra localhost `Origin`s allowed by CORS / write-API guard |
| `VITE_PLAYGROUND_MODE` | Set `true` at Vite build time to disable backend calls and run as a static Playground |
| `VITE_BASE_PATH` | Optional Vite asset base path for subpath static hosting (e.g. `"/manim-stage/"`) |

---

## Scope & Non-Goals

ManimStage intentionally keeps a tight 2D scope so the compiler and UI stay predictable and maintainable:

- **No 3D scenes or cameras** (`ThreeDScene`, 3D surfaces, or OpenGL / `manimgl` rendering)
- **No AI / LLM prompt-to-Manim generation** inside the workbench
- **No voiceover, TTS, audio tracks, or multi-track NLE video editing** (export MP4 / Transparent WebM / PNG and composite in your preferred video editor)

---

## Local Security Model

ManimStage is a **local-first, single-user workstation tool** bound to `127.0.0.1:8765` by default—do not expose it to `0.0.0.0` or untrusted networks. Key protections:

- **DNS Rebinding Defense**: `HostAllowlistMiddleware` (`backend/app/security.py`) rejects non-localhost `Host` headers (`400`) — even in the Tauri desktop app, `tauri.localhost` is allowed only as an `Origin`, never as a `Host`.
- **Write-API CSRF Guard**: `WriteApiGuardMiddleware` requires `X-ManimStage-Client: 1` and a strict localhost / Tauri `Origin` match on `POST` / `DELETE` `/api/*` endpoints (`403`), plus `Content-Type: application/json` on `POST /api/render` (`415`).
- **Whitelisted Expression Parser**: Function expressions in Scene JSON are parsed by a recursive-descent validator (`frontend/src/core/codegen/exprSanitizer.ts`) without `eval`.
- **Honest Note on Free Code Edit**: Unlocking the optional **Free Code Edit** mode intentionally executes your locally edited Python script via `manim`—the same trust boundary as running `manim` in a terminal or running a local Jupyter notebook.

Read the full policy in [`SECURITY.md`](SECURITY.md).

---

## Architecture & Contributor Docs

```mermaid
flowchart LR
    subgraph Frontend["ManimStage Frontend (React + TypeScript + Vite)"]
        Canvas["2D World-Space Canvas & KaTeX Preview"]
        Store["Zustand + Immer + Zundo (Scene JSON IR)"]
        Core["Pure TS Core Engine (14 2D Objects, 13 Animations, Validator, Sanitizer, Compiler)"]
        Stage["Video Player, CodeMirror 6 & Storyboard"]
        Canvas <--> Store
        Store --> Core
        Core -->|"Clean .py + SourceMap + Diagnostics"| Stage
    end

    subgraph Backend["Local Backend (FastAPI on 127.0.0.1:8765 / dynamic sidecar port)"]
        Sec["Security Middleware (Host Allowlist + CSRF Guard)"]
        Pre["AST Preflight & Env Doctor"]
        Mgr["Render Manager (Dual-Lane Queue, SHA-256 Cache, +faststart, Self-Healing Retry, SSE)"]
        WorkDir["Pure-ASCII Workdir (cache, media, jobs)"]
        Sec --> Pre --> Mgr --> WorkDir
    end

    Manim["Local Manim CE + FFmpeg + Optional LaTeX / TinyTeX"]

    Core -->|"POST /api/render"| Sec
    Mgr -->|"SSE Progress + MP4 / WebM / GIF / PNG"| Stage
    WorkDir <--> Manim
```

- **5-Minute Contributor Code Tour**: [`docs/architecture.md`](docs/architecture.md)
- **Contributing Guide & Local CI Checks**: [`CONTRIBUTING.md`](CONTRIBUTING.md)
- **Add a New 2D Manim Node (Registry Walkthrough)**: [`docs/contributing-a-node.md`](docs/contributing-a-node.md)
- **Scene IR v1.0 JSON Schema (Draft 2020-12)**: [`schema/scene.v1.schema.json`](schema/scene.v1.schema.json)
- **Community & Competitive Pain-Point Audit**: [`docs/competitive-audit.md`](docs/competitive-audit.md)

---

## Development Note

Parts of ManimStage's implementation, test coverage, and documentation were developed with AI-assisted engineering workflows under human architectural direction, code review, and automated plus live-browser QA verification.

---

## License & Disclaimer

Licensed under the [MIT License](LICENSE).

*Disclaimer: ManimStage is an independent, unofficial open-source project. It is not affiliated with, endorsed by, or sponsored by the Manim Community or 3Blue1Brown.*
