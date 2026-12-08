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
| **2** | **Corrupted `partial_movie_files` Cache Poisoning, Stuck/Orphan Renders & Disk Bloat** | `ManimCommunity/manim` (`InvalidDataError: [Errno 1094995529] Invalid data found when processing input` from interrupted partial renders); `manim-sideview` & `r/manim` ghost frames & orphan processes | **Partially Solved** | **Solved:** Preemptible single-flight preview queue + `kill_process_tree()` (`taskkill /F /T` / `psutil` / `killpg`) + per-quality timeouts + LRU-pruned L1 `cache_dir` (`render_manager.py`).<br>**Gap:** `work_dirs.media_dir` (`partial_movie_files`, `Tex`, `texts`) is shared across jobs and **never pruned or cleared**—even `DELETE /api/media/cache` (`backend/app/routers/media.py`) only deletes `cache_dir`! Worse, preemptive `kill_process_tree()` can truncate a partial `.mp4`, yet `render_manager.py` has **no auto-retry** with `--disable_caching` and `error_parser.py` has **no `InvalidDataError` diagnosis**. |
| **3** | **Cryptic LaTeX Compilation Errors & CJK/Unicode-in-`MathTex` Traps** | `r/manim` & `ManimCommunity/manim` (digging through buried `.log` files for brace/command typos; `Unicode character ... not set up for use with LaTeX` / `xelatex error converting to xdv` when users type Chinese in `MathTex`) | **Partially Solved** | **Solved:** 0ms live KaTeX preview + snippet bar (`LatexField.tsx`), automatic TeX `.log` extraction + bilingual `RenderError` + sourceMap click-to-locate (`error_parser.py`), `UNBALANCED_LATEX_BRACES` check (`validator.ts`).<br>**Gap:** KaTeX renders Chinese/CJK inside `MathTex` (`strict: false`), giving false confidence before `pdflatex` crashes with `inputenc` / `Unicode character` errors. Neither `validator.ts` nor `error_parser.py` detects or explains non-ASCII/CJK characters in `MathTex`. |
| **4** | **Slow Edit-Render-Check Loop & Blind Coordinate Trial-and-Error** | `r/manim` top workflow frustration (compile-wait-tweak loop); `manim-sideview` `"Predicted file output does not exist"` on custom configs; `manim` `-n` skipping prior setup state | **Solved** | 0ms interactive 2D `SchematicOverlay.tsx` (drag/resize/snap guides + live KaTeX overlay), `PlacementEditor.tsx` (coordinates / 9-edge grid / `next_to`), state-safe single-step preview via `self.next_section(skip_animations=True/False)` (`compiler.ts`), `-s` still-frame PNG (`RenderMenu.tsx`), and resilient media discovery (`render_manager.py`). |
| **5** | **Off-Screen Clipping & Broken Aspect-Ratio Switching (`16:9` ↔ `9:16` / `1:1`)** | `ManimCommunity/manim` & StackOverflow (`frame_width` vs pixel dimensions causing cut-off elements or stretched portrait videos); `Manimator` layout clipping | **Gap** | **Gap 1:** `validator.ts` performs **zero bounds checks** against `getFrameBounds(doc.settings.aspectRatio)`—switching from `16:9` (`halfW ≈ 7.11`) to `9:16` (`halfW = 2.25`) silently leaves objects off-screen with no diagnostic.<br>**Gap 2:** In `compiler.ts` (lines 417–422), non-`16:9` `.py` exports emit `config.frame_width` & `config.frame_height` without any pixel-resolution CLI hint; verified on Manim CE `0.22.1` that running `manim -pql exported.py Scene` outside ManimStage keeps `1920×1080` pixels and stretches portrait/square output. |
| **6** | **`TransformMatchingTex` Fragility & `substrings_to_isolate` Footguns** | `r/manim` & `ManimCommunity/manim` (`{{ }}` / `substrings_to_isolate` crashing `pdflatex` when slicing inside `\sin`/`\frac` or failing silently to morph when tokens don't match) | **Partially Solved** | **Solved:** `FormulaDeriveWizard.tsx` + `autoIsolateLatexTokens()` (`latexTokens.ts`) + `useSmartMatch()` (`inspectorLogic.ts`) safely isolate shared tokens.<br>**Gap:** `validator.ts` performs **zero validation** on manual `substringsToIsolate` entries (e.g., bare `\frac`, unbalanced `{`, or isolating `"i"` when `\sin`/`\pi` is present, which splits the command and crashes `pdflatex`) and emits **no warning** when `TransformMatchingTex` links two formulas with zero shared isolated substrings. |
| **7** | **Video Export Compatibility (QuickTime / PowerPoint / Safari / WeChat MP4, GIF Quality, Alpha Overlays)** | `manim-slides` Issue #392 (PowerPoint media playback failures); `ManimCommunity/manim` `yuv420p` compatibility, GIF dithering, and giant `.mov` PNG transparent exports | **Partially Solved** | **Solved:** Verified directly in Manim CE `0.22.1` (`video_encoder.py` & `scene_file_writer.py`): MP4 already encodes `libx264` + `yuv420p`, GIF already uses 2-pass `palettegen (stats_mode=diff)` + `paletteuse`, and ManimStage exports transparent WebM (`yuva420p` + VP9 speed flags), transparent GIF, and transparent PNG (`-s -t`) while AST-stripping `background_color`.<br>**Gap:** Manim CE `0.22.1` opens MP4 with `av.open(path, "w")` **without `movflags=+faststart`**, placing the `moov` atom at the end of the file and delaying/breaking progressive playback in Safari, WeChat/Feishu previews, web embeds, and PowerPoint Online. |
| **8** | **Code Readability, Vendor Lock-In & Round-Trip Escape Hatch** | `manim-studio` clunky manual export/resume cycle; visual editors injecting noisy tool markers or proprietary runtimes | **Partially Solved** | **Solved:** Clean `from manim import *` output with zero injected marker comments (out-of-band `SourceMap`), CodeMirror 6 `CodeDrawer` with bidirectional highlight, 1-click Copy/Download `.py`, and Free-Edit unlock + Restore Visual Sync.<br>**Minor Gap:** Non-`16:9` standalone `.py` exports need a crisp CLI resolution comment (addressed under #5). |
| **9** | **Beginner Onboarding & Blank-File Paralysis** | `r/manim` steep initial cliff (Python OOP + coordinates + LaTeX all at once); `manim-studio` missing docs | **Solved** | Guided 3-step workflow (`Add -> Animate -> Render`), `EmptyStage.tsx` with first-run Coach bubble & 3 live-preview starter cards (`No LaTeX` badges), 8 curated bilingual templates, and zero-backend `VITE_PLAYGROUND_MODE` web demo. |
| **10** | **Slide / Document Asset Delivery Friction** | `manim-slides` & `manim_editor` (educators wanting lightweight reusable animation/still assets without fragile slide runtimes) | **Solved** | Direct MP4/GIF/transparent WebM/transparent GIF/transparent still PNG (`-s -t`) exports plus single-shot still capture in `RenderDrawer.tsx`, `RenderResultPanel.tsx`, and `RenderMenu.tsx`. |

---

## 3. Recommended Highest-ROI, Low-Risk Strictly-2D Improvements (4 Concrete Items)

These 4 surgical improvements directly close every genuine `Gap` and `Partially Solved` defect uncovered above, stay 100% strictly 2D, preserve full backwards compatibility, and map cleanly onto `@backend-hygiene` (Items 1–2 + backend parser part of Item 3) and `@frontend-hygiene` (Item 3 frontend + Item 4).

---

### Improvement 1 (Backend): Self-Healing `partial_movie_files` Recovery & Full Cache Purge

- **Pain Point Addressed:** #2 — Corrupted `partial_movie_files` (`InvalidDataError`) after preempted renders + unbounded `work_dir/media/` disk growth.
- **Target Files:**
  - `backend/app/services/render_manager.py` (or extracted `render_process.py` / `render_cache.py`)
  - `backend/app/services/error_parser.py`
  - `backend/app/routers/media.py`
- **Concrete Behavior:**
  1. **Corrupted-cache detection & 1-shot auto-recovery (`render_manager.py`):** Define a small helper `_looks_like_partial_cache_corruption(log_text: str) -> bool` matching `InvalidDataError`, `Invalid data found when processing input`, `moov atom not found`, or (`partial_movie_files` + `error`). Inside `_execute_job`, if Manim exits non-zero, `job.disable_cache` is `False`, cancellation/timeout did not fire, and `_looks_like_partial_cache_corruption(combined_log)` is `True`:
     - Best-effort purge `self._work_dirs.media_dir / "videos"` (only scratch partial movie files; keep `Tex`/`texts` SVGs).
     - Emit a localized SSE status update (`"Detected corrupted partial cache; retrying cleanly..."` / `"检测到 Manim 局部缓存损坏，正在自动清理并重试..."`).
     - Re-run Manim **at most once** with `disable_cache=True` (`--disable_caching`).
  2. **Structured error parsing (`error_parser.py`):** Add a dedicated branch before the generic fallback for `InvalidDataError` / `Invalid data found when processing input` / `partial_movie_files` corruption (category `"runtime"`), with clear bilingual title/detail and actionable suggestion (*enable "Bypass Cache" or click "Clear Cache" in Env Doctor*).
  3. **Complete cache cleanup (`routers/media.py`):** Update `DELETE /api/media/cache` so that in addition to deleting `cache_dir` media artifacts, it also best-effort removes scratch video/partial files under `work_dirs.media_dir / "videos"` (keeping the directory itself intact) and includes those freed bytes in `ClearCacheResponse`.
- **Acceptance Tests:**
  - `backend/tests/test_error_parser.py`: Log containing `av.error.InvalidDataError: [Errno 1094995529] Invalid data found when processing input` returns `category="runtime"` with localized partial-cache title and suggestion (`en` & `zh`).
  - `backend/tests/test_render_manager.py`: Mock `popen_factory` fails attempt 1 with `InvalidDataError` + `partial_movie_files`, succeeds attempt 2 -> assert `popen_factory` was called twice, `--disable_caching` is present on attempt 2, and final job status is `"done"`. Also verify attempt 2 failure terminates cleanly with error (no infinite retry loop).
  - `backend/tests/test_media_api.py`: Populate dummy files in both `cache_dir` and `media_dir/videos/scene/480p15/partial_movie_files/`, call `DELETE /api/media/cache`, assert both are removed and `freedBytes` includes both.

---

### Improvement 2 (Backend): Zero-Reencode MP4 `+faststart` Remux

- **Pain Point Addressed:** #7 — Delayed/broken progressive MP4 playback in Safari, WeChat/Feishu, browser embeds, and PowerPoint Online because Manim CE `0.22.1` places the `moov` atom at EOF.
- **Target Files:**
  - `backend/app/services/render_manager.py` (or extracted `render_process.py`)
- **Concrete Behavior:**
  1. Add a focused helper `remux_mp4_faststart(input_mp4: Path, env: dict[str, str], timeout: float = 15.0) -> Path`:
     - Locate `ffmpeg` via `shutil.which("ffmpeg", path=env.get("PATH"))`; if unavailable, return `input_mp4` immediately.
     - Run `[ffmpeg, "-y", "-i", str(input_mp4), "-c", "copy", "-movflags", "+faststart", str(fast_path)]` with `stdin=subprocess.DEVNULL`, `CREATE_NO_WINDOW` on Windows, and `timeout=15.0`.
     - If exit code is `0` and `fast_path.is_file()` and `fast_path.stat().st_size > 0`, return `fast_path` (cleaning up `fast_path` after `_atomic_publish`).
     - On any error/timeout, best-effort delete partial `fast_path` and gracefully fall back to returning `input_mp4` (never fails a successful render).
  2. Invoke `remux_mp4_faststart` inside `_execute_job` **only when `ext == "mp4"`**, immediately before `_atomic_publish()`.
- **Acceptance Tests:**
  - `backend/tests/test_render_manager.py`:
    - Unit test with mocked `subprocess.run` asserting exact `-c copy -movflags +faststart` flags and that the remuxed file is published.
    - Unit test asserting graceful fallback to original `input_mp4` when `ffmpeg` returns exit code 1, raises `TimeoutExpired`, or is missing from `PATH`.
    - Optional integration check (when real `ffmpeg` is available): confirm `moov` atom offset `< mdat` atom offset in remuxed MP4 bytes.

---

### Improvement 3 (Frontend + Backend): Static Guardrails for CJK/Unicode in `MathTex` & Unsafe `substringsToIsolate`

- **Pain Point Addressed:** #3 & #6 — Silent KaTeX false-confidence on Chinese/Unicode text inside `MathTex` (which crashes `pdflatex`) and unsafe/missing `substringsToIsolate` in `TransformMatchingTex`.
- **Target Files:**
  - `frontend/src/core/helpers/latexTokens.ts` (pure TS)
  - `frontend/src/core/codegen/validator.ts` (or extracted `validator/` submodule; pure TS)
  - `backend/app/services/error_parser.py`
- **Concrete Behavior:**
  1. **Reuse token safety rules (`latexTokens.ts`):** Export a pure helper `findUnsafeIsolatedSubstrings(latex: string, substrings: string[]): Array<{ token: string; reason: "unbalanced" | "argument_command" | "command_collision" }>` checking the 3 provably-crashy conditions (avoiding false positives on valid templates like `pythagoreanProof.ts`'s `a^{2}` with `["a", "b", "c", "="]`):
     - Unbalanced `{}`/`()` (`!isBalanced(tok)`).
     - Bare argument-taking LaTeX command (e.g., `\frac`, `\sqrt`, `\text`, `\left`, `\begin`).
     - Pure ASCII letter token (`^[A-Za-z]+$`) that appears inside an actual `\command` name present in `latex` (e.g., isolating `"i"` when `\sin` or `\pi` is in `latex`).
  2. **Pure-TS static warnings (`validator.ts`):**
     - `NON_ASCII_IN_MATHTEX` (`warning`): When a `math_tex` object's `latex` matches `/[^\x00-\x7F]/`, warn (bilingually) that `pdflatex` cannot compile CJK/non-ASCII characters inside `MathTex` and recommend using the native Pango `Text` block for non-ASCII labels.
     - `UNSAFE_ISOLATE_SUBSTRING` (`warning`): When `findUnsafeIsolatedSubstrings(obj.props.latex, obj.props.substringsToIsolate)` returns entries, warn which token(s) risk breaking `pdflatex` and suggest clicking Smart Match.
     - `EMPTY_TRANSFORM_MATCH_ISOLATION` (`warning`): When an enabled `transform_matching_tex` action links two valid `math_tex` objects whose `substringsToIsolate` arrays have zero overlapping tokens (and the formulas differ), emit a helpful warning suggesting Smart Match for smooth symbol morphing.
  3. **Backend TeX log diagnosis (`error_parser.py`):** In `_build_latex_error`, match `unicode character` / `package inputenc error` / `invalid utf-8` and produce a clear bilingual title/suggestion telling users that `MathTex` (`pdflatex`) does not support CJK/Unicode text and to use a `Text` block instead.
- **Acceptance Tests:**
  - `frontend/tests/` (Vitest):
    - `MathTex` with `latex: "\\text{面积} = a^2"` emits `NON_ASCII_IN_MATHTEX` warning; pure ASCII `latex: "a^{2} + b^{2} = c^{2}"` does not.
    - `MathTex` with `latex: "\\sin(x) + \\frac{1}{2}"` and `substringsToIsolate: ["i", "\\frac", "{x"]` flags all 3 via `UNSAFE_ISOLATE_SUBSTRING`; `pythagoreanProof`, `eulerShorts`, and `sineDerivative` templates emit **0** `UNSAFE_ISOLATE_SUBSTRING` or `EMPTY_TRANSFORM_MATCH_ISOLATION` warnings.
    - `transform_matching_tex` linking two `MathTex` objects with `substringsToIsolate: []` emits `EMPTY_TRANSFORM_MATCH_ISOLATION`.
  - `backend/tests/test_error_parser.py`: TeX log containing `! Package inputenc Error: Unicode character 面 (U+9762) not set up for use with LaTeX.` returns `category="latex"` with the dedicated bilingual CJK/Unicode guidance.

---

### Improvement 4 (Frontend): Out-of-Frame Bounds Warning (`OBJECT_OUT_OF_FRAME`) & Standalone Non-16:9 CLI Hint

- **Pain Point Addressed:** #5 & #8 — Silent off-screen clipping when editing coordinates or switching `16:9` → `9:16` / `1:1`, plus stretched standalone CLI renders for exported portrait/square `.py` files.
- **Target Files:**
  - `frontend/src/core/codegen/validator.ts` (or extracted `validator/` submodule; pure TS)
  - `frontend/src/core/codegen/compiler.ts` (pure TS)
- **Concrete Behavior:**
  1. **Frame-bounds static warning (`validator.ts`):** Compute `const frame = getFrameBounds(doc.settings.aspectRatio)`.
     - For visual objects using `placement.mode === "coordinates"`, if `Math.abs(placement.x) > frame.halfW || Math.abs(placement.y) > frame.halfH`, emit a non-blocking `warning` (`OBJECT_OUT_OF_FRAME`) with bilingual message noting the active aspect ratio and advising dragging the object inside the stage or resetting placement to center.
     - For `axes`, if `xLength > frame.width || yLength > frame.height`, also emit `OBJECT_OUT_OF_FRAME` (advising reducing axis length for `9:16` / `1:1` canvases).
     - For static `arrow` / `line` (`mode !== "tangent"`), if *both* `start` and `end` lie outside `[-halfW, halfW] × [-halfH, halfH]`, emit `OBJECT_OUT_OF_FRAME`.
  2. **Standalone CLI resolution hint (`compiler.ts`):** When `doc.settings.aspectRatio !== "16:9"` and `includeComments` is `true`, emit one clean comment immediately above `config.frame_width` showing the matching square-pixel CLI flag (e.g., `# Portrait 9:16 (run standalone: manim -pql -r 480,854 scene.py <SceneClass>)` or `# Square 1:1 (run standalone: manim -pql -r 600,600 scene.py <SceneClass>)`). Never hardcode `config.pixel_width` at module level (which would clobber ManimStage's `--resolution` flag), and keep `includeComments: false` 100% comment-free.
- **Acceptance Tests:**
  - `frontend/tests/` (Vitest):
    - Circle at `(4.5, 0)` on `9:16` (`halfW = 2.25`) emits `OBJECT_OUT_OF_FRAME`; the same circle on `16:9` (`halfW ≈ 7.11`) emits **0** `OBJECT_OUT_OF_FRAME` warnings.
    - All 8 built-in templates (`BUILTIN_TEMPLATES`) produce **0** `OBJECT_OUT_OF_FRAME` warnings.
    - Compiling a `9:16` scene emits the square-pixel `-r 480,854` CLI comment when `includeComments: true` and omits it when `includeComments: false`, without injecting any tool-specific marker syntax or overriding `config.pixel_width`.
