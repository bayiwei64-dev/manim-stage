# Manim Community & Competitive Pain-Point Audit

> **Scope:** Strictly-2D Manim CE authoring, rendering, export, and code-interoperability audit comparing real community pain points against ManimStage's actual codebase (`backend/`, `frontend/`, Manim CE `v0.22.1`).
> **Non-Goals (Explicit Red Lines):** No 3D scenes/cameras/`ThreeDScene`/`manimgl`, no AI/LLM prompt-to-Manim generation, and no voiceover/TTS or multi-track NLE video editing.

---

## 1. Competitive Landscape Snapshot

| Tool / Project | Stack & Model | Core Strength | Recurring Community Pain Points / Limitations |
| :--- | :--- | :--- | :--- |
| **`ManimCommunity/manim`** (CLI) | Python + Cairo/PyAV + LaTeX | Full programmatic power & active ecosystem | Steep LaTeX/FFmpeg setup; `partial_movie_files` corruption (`InvalidDataError`); slow edit-render-check loop; cryptic TeX `.log` errors; CJK-in-`MathTex` crashes; `frame_width` vs pixel aspect confusion |
| **`Rickaym/manim-sideview`** | VS Code Extension | Fast sidebar preview inside VS Code | `"Predicted file output does not exist"` with custom `manim.cfg`; paths with spaces breaking CLI args; CLI vs extension `PATH`/venv disconnects; stale `partial_movie_files` ghost frames |
| **`MathItYT/manim-studio`** | Local PyQt6 Desktop GUI | Live GUI widget inspection for Manim | Requires manual Python + Manim + PyQt6 + Git install; missing documentation (*"documentation is not available by the moment"*); manual *"Generate Python File"* save/resume cycle; shifting feature set across rewrites |
| **`jeertmans/manim-slides`** | Python CLI + Reveal.js / PPTX | Interactive slide breaks (`next_slide()`) | PowerPoint `.pptx` export is experimental; **Issue #392 (*"PowerPoint: Cannot Play Media"*)** — PowerPoint memory exhaustion freezes embedded video slides; large `.pptx` file bloat |
| **`ManimCommunity/manim_editor`** | Web Presenter (Section API) | Browser-based playback of Manim sections | Post-render presenter only (no authoring); browser-specific playback bugs (Firefox 1-frame lag, Chromium/Safari section stutter); expired external demo links |
| **`Manimator` (AI variants)** | LLM Paper-to-Manim pipelines | Automated draft script generation | Heavy frontier-LLM dependency; frequent spatial overlap, layout miscalculation, and off-screen clipping in generated scenes |

---

## 2. Top 10 Real Manim Community Pain Points vs. ManimStage Today

| # | Pain Point | Real Community Evidence | ManimStage Status | Codebase Verification (What Exists vs. What Is Missing) |
| :-: | :--- | :--- | :---: | :--- |
| **1** | **Install & Environment Dependency Hell** (`FFmpeg`, `LaTeX`, `dvisvgm`, `PATH` disconnects, non-ASCII Windows paths) | `ManimCommunity/manim` (`ValueError: latex error converting to dvi`, missing `ffmpeg`); `r/manim` #1 beginner drop-off; `manim-sideview` PATH/space failures; `manim-studio` manual PyQt6 setup | **Solved** | `backend/app/services/env_doctor.py` probes Python/Manim/Cairo/Pango/FFmpeg/LaTeX/dvisvgm/MiKTeX with OS fix commands; `backend/app/config.py` enforces pure-ASCII isolated `workDir` + auto-discovers bundled FFmpeg/WinGet/MiKTeX/TinyTeX; `backend/app/services/tinytex_installer.py` provides 1-click silent TinyTeX + 14 Manim TeX packages; 5 of 8 templates require zero LaTeX. |
| **2** | **Corrupted `partial_movie_files` Cache Poisoning, Stuck/Orphan Renders & Disk Bloat** | `ManimCommunity/manim` (`InvalidDataError: [Errno 1094995529] Invalid data found when processing input` from interrupted partial renders); `manim-sideview` & `r/manim` ghost frames & orphan processes | **Solved (v2.2.0)** | Preemptible single-flight preview queue + `kill_process_tree()` (`taskkill /F /T` / `psutil` / `killpg`) + per-quality timeouts + LRU-pruned L1 `cache_dir` (`render_manager.py`, `render_cache.py`, `render_process.py`); 1-shot auto-recovery purges `media_dir/videos` and retries with `--disable_caching` on `InvalidDataError` / corrupted `partial_movie_files`; dedicated bilingual diagnosis in `error_parser.py`; `DELETE /api/media/cache` (`routers/media.py`) clears both `cache_dir` and `media_dir/videos` scratch files. |
| **3** | **Cryptic LaTeX Compilation Errors & CJK/Unicode-in-`MathTex` Traps** | `r/manim` & `ManimCommunity/manim` (digging through buried `.log` files for brace/command typos; `Unicode character ... not set up for use with LaTeX` / `xelatex error converting to xdv` when users type Chinese in `MathTex`) | **Solved (v2.2.0)** | 0ms live KaTeX preview + snippet bar (`LatexField.tsx`), automatic TeX `.log` extraction + bilingual `RenderError` + sourceMap click-to-locate (`error_parser.py`), `UNBALANCED_LATEX_BRACES` and `NON_ASCII_IN_MATHTEX` static guardrails (`validator/objectRules.ts`), plus dedicated `inputenc` / Unicode TeX error guidance in `error_parser.py` recommending the native Pango `Text` block. |
| **4** | **Slow Edit-Render-Check Loop & Blind Coordinate Trial-and-Error** | `r/manim` top workflow frustration (compile-wait-tweak loop); `manim-sideview` `"Predicted file output does not exist"` on custom configs; `manim` `-n` skipping prior setup state | **Solved** | 0ms interactive 2D `SchematicOverlay.tsx` (drag/resize/snap guides + live KaTeX overlay), `PlacementEditor.tsx` (coordinates / 9-edge grid / `next_to`), state-safe single-step preview via `self.next_section(skip_animations=True/False)` (`compiler.ts`), `-s` still-frame PNG (`RenderMenu.tsx`), and resilient media discovery (`render_manager.py`). |
| **5** | **Off-Screen Clipping & Broken Aspect-Ratio Switching (`16:9` ↔ `9:16` / `1:1`)** | `ManimCommunity/manim` & StackOverflow (`frame_width` vs pixel dimensions causing cut-off elements or stretched portrait videos); `Manimator` layout clipping | **Solved (v2.2.0)** | `OBJECT_OUT_OF_FRAME` static bounds check in `validator/objectRules.ts` validates coordinates, `axes` lengths, and static `arrow`/`line` endpoints against `getFrameBounds(doc.settings.aspectRatio)`; `compiler.ts` emits a standalone square-pixel CLI resolution hint (`-r 480,854` / `-r 600,600`) above `config.frame_width` for non-`16:9` `.py` exports when `includeComments` is enabled. |
| **6** | **`TransformMatchingTex` Fragility & `substrings_to_isolate` Footguns** | `r/manim` & `ManimCommunity/manim` (`{{ }}` / `substrings_to_isolate` crashing `pdflatex` when slicing inside `\sin`/`\frac` or failing silently to morph when tokens don't match) | **Solved (v2.2.0)** | `FormulaDeriveWizard.tsx` + `autoIsolateLatexTokens()` + `findUnsafeIsolatedSubstrings()` (`latexTokens.ts`) + `useSmartMatch()` (`inspectorLogic.ts`); static `UNSAFE_ISOLATE_SUBSTRING` (`validator/objectRules.ts`) and `EMPTY_TRANSFORM_MATCH_ISOLATION` (`validator/timelineRules.ts`) warnings catch unbalanced delimiters, bare argument commands, `\command` collisions, and zero-overlap morph pairs before rendering. |
| **7** | **Video Export Compatibility (QuickTime / PowerPoint / Safari / WeChat MP4, GIF Quality, Alpha Overlays)** | `manim-slides` Issue #392 (PowerPoint media playback failures); `ManimCommunity/manim` `yuv420p` compatibility, GIF dithering, and giant `.mov` PNG transparent exports | **Solved (v2.2.0)** | Manim CE `0.22.1` encodes `libx264` + `yuv420p` MP4 and 2-pass `palettegen (stats_mode=diff)` GIF; ManimStage exports transparent WebM (`yuva420p` + VP9), transparent GIF, and transparent PNG (`-s -t`) while AST-stripping `background_color`, and runs a zero-reencode FFmpeg `movflags=+faststart` remux (`remux_mp4_faststart` in `render_process.py`) before atomic publish for instant progressive playback in Safari, WeChat/Feishu, web embeds, and PowerPoint Online. |
| **8** | **Code Readability, Vendor Lock-In & Round-Trip Escape Hatch** | `manim-studio` clunky manual export/resume cycle; visual editors injecting noisy tool markers or proprietary runtimes | **Solved (v2.2.0)** | Clean `from manim import *` output with zero injected marker comments (out-of-band `SourceMap`), CodeMirror 6 `CodeDrawer` with bidirectional highlight, 1-click Copy/Download `.py`, Free-Edit unlock + Restore Visual Sync, and clean square-pixel CLI resolution hints for non-`16:9` standalone `.py` exports (omitted when `includeComments: false`). |
| **9** | **Beginner Onboarding & Blank-File Paralysis** | `r/manim` steep initial cliff (Python OOP + coordinates + LaTeX all at once); `manim-studio` missing docs | **Solved** | Guided 3-step workflow (`Add -> Animate -> Render`), `EmptyStage.tsx` with first-run Coach bubble & 3 live-preview starter cards (`No LaTeX` badges), 8 curated bilingual templates, and zero-backend `VITE_PLAYGROUND_MODE` web demo. |
| **10** | **Slide / Document Asset Delivery Friction** | `manim-slides` & `manim_editor` (educators wanting lightweight reusable animation/still assets without fragile slide runtimes) | **Solved** | Direct MP4/GIF/transparent WebM/transparent GIF/transparent still PNG (`-s -t`) exports plus single-shot still capture in `RenderDrawer.tsx`, `RenderResultPanel.tsx`, and `RenderMenu.tsx`. |

---

## 3. Strictly-2D Improvements Shipped in v2.2.0 (4 Landed Items)

All 4 surgical improvements below were implemented and verified with automated pytest and Vitest coverage in `v2.2.0`. They close every genuine `Gap` and `Partially Solved` defect uncovered in the audit while staying 100% strictly 2D and preserving full backwards compatibility.

---

### Improvement 1 (Backend — Shipped in v2.2.0): Self-Healing `partial_movie_files` Recovery & Full Cache Purge

- **Status:** Solved / Shipped in v2.2.0
- **Pain Point Addressed:** #2 — Corrupted `partial_movie_files` (`InvalidDataError`) after preempted renders + unbounded `work_dir/media/` disk growth.
- **Implementation Files:**
  - `backend/app/services/render_manager.py`, `backend/app/services/render_process.py`, `backend/app/services/render_cache.py`
  - `backend/app/services/error_parser.py`
  - `backend/app/routers/media.py`
- **Shipped Behavior:**
  1. **Corrupted-cache detection & 1-shot auto-recovery (`render_manager.py` / `render_process.py`):** `_looks_like_partial_cache_corruption(log_text: str) -> bool` matches `InvalidDataError`, `Invalid data found when processing input`, `moov atom not found`, or (`partial_movie_files` + `error`). Inside `_execute_job`, if Manim exits non-zero, `job.disable_cache` is `False`, cancellation/timeout did not fire, and corruption is detected:
     - Purges `self._work_dirs.media_dir / "videos"` (only scratch partial movie files; preserves `Tex`/`texts` SVGs).
     - Emits a localized SSE status update (`"Detected corrupted partial cache; retrying cleanly..."` / `"检测到 Manim 局部缓存损坏，正在自动清理并重试..."`).
     - Re-runs Manim **at most once** with `disable_cache=True` (`--disable_caching`).
  2. **Structured error parsing (`error_parser.py`):** Dedicated branch before the generic fallback for `InvalidDataError` / `Invalid data found when processing input` / `partial_movie_files` corruption (category `"runtime"`), with bilingual title/detail and actionable suggestion (*enable "Bypass Cache" or click "Clear Cache" in Env Doctor*).
  3. **Complete cache cleanup (`routers/media.py`):** `DELETE /api/media/cache` removes both `cache_dir` media artifacts and scratch video/partial files under `work_dirs.media_dir / "videos"` (keeping the directory intact) and includes all freed bytes in `ClearCacheResponse`.
- **Verification Tests:**
  - `backend/tests/test_error_parser.py`: Verifies `av.error.InvalidDataError` returns `category="runtime"` with localized partial-cache title and suggestion (`en` & `zh`).
  - `backend/tests/test_render_manager.py`: Verifies 1-shot retry with `--disable_caching` on `InvalidDataError` + `partial_movie_files`, and clean termination if attempt 2 fails.
  - `backend/tests/test_media_api.py`: Verifies `DELETE /api/media/cache` removes files from both `cache_dir` and `media_dir/videos/.../partial_movie_files/` and sums `freedBytes`.

---

### Improvement 2 (Backend — Shipped in v2.2.0): Zero-Reencode MP4 `+faststart` Remux

- **Status:** Solved / Shipped in v2.2.0
- **Pain Point Addressed:** #7 — Delayed/broken progressive MP4 playback in Safari, WeChat/Feishu, browser embeds, and PowerPoint Online because Manim CE `0.22.1` places the `moov` atom at EOF.
- **Implementation Files:**
  - `backend/app/services/render_process.py`, `backend/app/services/render_manager.py`
- **Shipped Behavior:**
  1. `remux_mp4_faststart(input_mp4: Path, env: dict[str, str], timeout: float = 15.0) -> Path`:
     - Locates `ffmpeg` via `shutil.which("ffmpeg", path=env.get("PATH"))`; if unavailable, returns `input_mp4` immediately.
     - Runs `[ffmpeg, "-y", "-i", str(input_mp4), "-c", "copy", "-movflags", "+faststart", str(fast_path)]` with `stdin=subprocess.DEVNULL`, `CREATE_NO_WINDOW` on Windows, and `timeout=15.0`.
     - On success with non-empty `fast_path`, publishes `fast_path` atomically and cleans up temporary files; on any error/timeout, gracefully falls back to `input_mp4`.
  2. Invoked inside `_execute_job` **only when `ext == "mp4"`**, immediately before `_atomic_publish()`.
- **Verification Tests:**
  - `backend/tests/test_render_manager.py`: Verifies `-c copy -movflags +faststart` invocation, atomic publish of remuxed output, and graceful fallback when `ffmpeg` fails, times out, or is absent.

---

### Improvement 3 (Frontend + Backend — Shipped in v2.2.0): Static Guardrails for CJK/Unicode in `MathTex` & Unsafe `substringsToIsolate`

- **Status:** Solved / Shipped in v2.2.0
- **Pain Point Addressed:** #3 & #6 — Silent KaTeX false-confidence on Chinese/Unicode text inside `MathTex` (which crashes `pdflatex`) and unsafe/missing `substringsToIsolate` in `TransformMatchingTex`.
- **Implementation Files:**
  - `frontend/src/core/helpers/latexTokens.ts`
  - `frontend/src/core/codegen/validator/objectRules.ts`, `frontend/src/core/codegen/validator/timelineRules.ts`
  - `backend/app/services/error_parser.py`
- **Shipped Behavior:**
  1. **Token safety rules (`latexTokens.ts`):** `findUnsafeIsolatedSubstrings(latex: string, substrings: string[])` flags:
     - Unbalanced `{}`/`()` (`unbalanced`).
     - Bare argument-taking LaTeX commands such as `\frac`, `\sqrt`, `\text`, `\left`, `\begin` (`argument_command`).
     - Pure ASCII letter tokens (`^[A-Za-z]+$`) that collide with a `\command` name present in `latex` (`command_collision`).
  2. **Pure-TS static warnings (`validator/objectRules.ts`, `validator/timelineRules.ts`):**
     - `NON_ASCII_IN_MATHTEX` (`warning`): Flags non-ASCII/CJK characters inside `MathTex` and recommends the native Pango `Text` block.
     - `UNSAFE_ISOLATE_SUBSTRING` (`warning`): Flags unsafe manual `substringsToIsolate` entries and suggests Smart Match.
     - `EMPTY_TRANSFORM_MATCH_ISOLATION` (`warning`): Flags enabled `transform_matching_tex` actions linking distinct `MathTex` formulas with zero shared isolated substrings.
  3. **Backend TeX log diagnosis (`error_parser.py`):** Matches `unicode character` / `package inputenc error` / `invalid utf-8` in `_build_latex_error` and returns dedicated bilingual guidance to use a `Text` block.
- **Verification Tests:**
  - `frontend/tests/` (Vitest): Covers `NON_ASCII_IN_MATHTEX`, `UNSAFE_ISOLATE_SUBSTRING`, `EMPTY_TRANSFORM_MATCH_ISOLATION`, and zero false positives across built-in templates.
  - `backend/tests/test_error_parser.py`: Covers `Package inputenc Error: Unicode character ...` bilingual diagnosis.

---

### Improvement 4 (Frontend — Shipped in v2.2.0): Out-of-Frame Bounds Warning (`OBJECT_OUT_OF_FRAME`) & Standalone Non-16:9 CLI Hint

- **Status:** Solved / Shipped in v2.2.0
- **Pain Point Addressed:** #5 & #8 — Silent off-screen clipping when editing coordinates or switching `16:9` → `9:16` / `1:1`, plus stretched standalone CLI renders for exported portrait/square `.py` files.
- **Implementation Files:**
  - `frontend/src/core/codegen/validator/objectRules.ts`
  - `frontend/src/core/codegen/compiler.ts`
- **Shipped Behavior:**
  1. **Frame-bounds static warning (`validator/objectRules.ts`):** Computes `getFrameBounds(doc.settings.aspectRatio)` and emits non-blocking `OBJECT_OUT_OF_FRAME` warnings when coordinate-placed objects sit outside `[-halfW, halfW] × [-halfH, halfH]`, when `axes` exceed frame dimensions, or when both endpoints of a static `arrow`/`line` fall outside the frame.
  2. **Standalone CLI resolution hint (`compiler.ts`):** When `doc.settings.aspectRatio !== "16:9"` and `includeComments` is `true`, emits a single clean comment immediately above `config.frame_width` showing the matching square-pixel CLI flag (e.g., `-r 480,854` for `9:16` or `-r 600,600` for `1:1`), without hardcoding `config.pixel_width` and keeping `includeComments: false` 100% comment-free.
- **Verification Tests:**
  - `frontend/tests/` (Vitest): Verifies `OBJECT_OUT_OF_FRAME` across `9:16` vs `16:9`, zero warnings across all 8 `BUILTIN_TEMPLATES`, and exact standalone CLI resolution hint behavior with `includeComments: true/false`.
