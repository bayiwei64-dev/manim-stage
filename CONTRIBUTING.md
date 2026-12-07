# Contributing to ManimStage / 参与贡献指南

Thank you for your interest in **ManimStage** (`2.1.0`)! Contributions of new Manim Registry nodes, teaching templates, UX improvements, translations, and backend enhancements are all warmly welcome.

---

## 1. Development Environment / 开发环境准备

Make sure you have:

- **Python 3.11+** (`requires-python >= 3.11`) with `venv`/`pip` (or `uv`)
- **Node.js 18+** & `npm`
- **FFmpeg** (required for local Manim MP4 / WebM / GIF rendering tests)
- **LaTeX** (optional — needed for `MathTex` and tick-number rendering)

```bash
# Backend setup
cd backend
python -m venv .venv
# Windows: .\.venv\Scripts\Activate.ps1  |  macOS/Linux: source .venv/bin/activate
pip install -e ".[dev]"

# Frontend setup
cd ../frontend
npm install
```

---

## 2. Architecture Boundaries / 架构边界与规范

1. **Pure TypeScript Core Engine (`frontend/src/core/`)**:
   - Keep `core/` 100% free of React, DOM, and browser APIs so IR, Registry, Validator, Sanitizer, and Compiler run cleanly in Node/Vitest.
   - Generated `.py` must remain clean PEP8 Manim CE code (**never** inject `# @node:` marker comments into Python output — use out-of-band `CompileResult.sourceMap`).
   - All user math expressions must flow through `sanitizeMathExpression` (recursive-descent AST validator, zero `eval`).
   - Every new Registry descriptor, inspector field, and diagnostic must provide both Chinese and English labels (`displayNameEn`, `labelEn`, `messageEn`, etc.).
2. **Registry Pattern Extensibility**:
   - Follow [docs/contributing-a-node.md](docs/contributing-a-node.md) to add new Manim objects or animations via descriptors rather than hardcoding `if (obj.type === ...)` branches in UI or compiler code.
3. **Local Security & Cross-Platform Safety**:
   - Keep backend rendering strictly inside a pure-ASCII isolated directory (`MANIM_STAGE_WORKDIR`) so non-ASCII repository paths never break `pdflatex` / `dvisvgm`.
   - Preserve Host allowlist and `X-ManimStage-Client` write-API CSRF protections on `127.0.0.1:8765`.
   - Avoid Windows/macOS-only font assumptions; ensure English (`lang === "en"`) templates stay pure ASCII.

---

## 3. Pre-PR Verification Checklist / 提交前自检

```bash
# 1. Frontend unit tests, standard build, and Online Playground build
cd frontend
npm test
npm run build
VITE_PLAYGROUND_MODE=true npm run build

# 2. Backend unit & live Manim integration tests
cd ../backend
pytest tests -v
```

If you modify Scene IR v1.0 fields, update all four in lockstep:
- `frontend/src/core/ir/types.ts`
- `frontend/src/core/ir/schema.ts`
- `schema/scene.v1.schema.json`
- `examples/templates/*.json` (and `frontend/src/templates/localize.ts` for any template edits)

---

## 4. Contributing a Teaching Template / 贡献教学模板

1. Export your scene from ManimStage as a `.manim-stage.json` file;
2. Save it to `examples/templates/<your-template-id>.json`, register it in `frontend/src/templates/`, and add its pure-ASCII English overlay in `frontend/src/templates/localize.ts`;
3. Run `cd frontend && npm test` (`templates.test.ts` automatically validates Zod schema, zero-error/zero-warning compilation, JSON sync, and pure-ASCII English output);
4. Open a PR with a brief description or demo GIF!
