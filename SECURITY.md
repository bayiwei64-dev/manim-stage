# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `2.2.x` | Yes |
| `< 2.2.0` | No — please upgrade to `2.2.x` |

---

## Threat Model & Intended Deployment

**ManimStage is a local-first, single-user workstation tool.** By default, the FastAPI backend binds strictly to `127.0.0.1:8765` and executes your local `manim` installation to render animations.

> **Do NOT bind ManimStage to `0.0.0.0` or expose the backend to a LAN, shared server, or the public internet.**  
> ManimStage does not provide user authentication, multi-tenant isolation, or an OS-level Python sandbox.

If you want to host a public, zero-backend version of the editor for visual composition and `.py` export only, build and deploy the static Online Playground (`VITE_PLAYGROUND_MODE=true npm run build`), which runs entirely in the browser and never executes Python.

---

## Local Security Controls

Because local developer servers are still reachable by scripts running in other browser tabs on the same machine, ManimStage implements defense-in-depth protections for its localhost API and visual JSON compiler:

### 1. DNS Rebinding Protection (`backend/app/security.py`)

`HostAllowlistMiddleware` runs as the outermost HTTP middleware and inspects every incoming `Host` header. Any hostname outside the strict localhost allowlist (`127.0.0.1`, `localhost`, `::1`, `[::1]`) is rejected with HTTP `400`.

### 2. Cross-Origin Write-API & CSRF Guard (`backend/app/security.py`, `backend/app/main.py`)

Mutating `/api/*` endpoints (`POST /api/render`, `DELETE /api/render/{jobId}`, `DELETE /api/media/cache`) are protected by `WriteApiGuardMiddleware` and `CORSMiddleware`:

- **Custom Client Header**: Every `POST` and `DELETE` request under `/api/` must include `X-ManimStage-Client: 1` (HTTP `403` otherwise), blocking simple cross-origin requests and raw HTML form submissions.
- **Strict Origin Allowlist**: Whenever an `Origin` header is present, it must match the configured localhost origins (`127.0.0.1`, `localhost`, or `[::1]` on ports `8765` and `5173`, plus optional entries from `MANIM_STAGE_ALLOWED_ORIGINS`). `allow_credentials` is explicitly `False`.
- **Content-Type & Payload Limits**: `POST /api/render` strictly requires `Content-Type: application/json` (HTTP `415` otherwise) and enforces a `250,000`-character upper bound on submitted source code (`backend/app/models/render.py`).

### 3. Whitelisted Math Expression Parser (`frontend/src/core/codegen/exprSanitizer.ts`)

Function-plot expressions in Scene JSON (`function_plot`) are **never** passed to `eval` or `new Function`. Instead, `sanitizeMathExpression` runs a recursive-descent tokenizer and parser with strict limits (`MAX_EXPR_LENGTH = 500`, `MAX_AST_DEPTH = 64`):

- **Allowed**: Numeric literals, variable `x`, constants (`pi`, `e`, `tau`), arithmetic operators (`+`, `-`, `*`, `/`, `**`, `^`), and 17 whitelisted NumPy functions (`sin`, `cos`, `tan`, `arcsin`, `arccos`, `arctan`, `sinh`, `cosh`, `tanh`, `exp`, `log`, `log10`, `log2`, `sqrt`, `abs`, `floor`, `ceil`).
- **Rejected**: Attribute access (`.`), dunder identifiers (`__`), list/index brackets (`[` / `]`), string literals, and any non-whitelisted identifier or function call.

### 4. Isolated Render Working Directory & Resource Caps (`backend/app/config.py`)

All temporary scene scripts, Manim media outputs, and cached renders are written to a dedicated pure-ASCII working directory (`MANIM_STAGE_WORKDIR`), with per-quality subprocess timeouts (`90s` for draft/preview, `300s` for HD) and bounded cache eviction (`60` files / `500 MiB`).

---

## Honest Scope: Local Python & LaTeX Execution

ManimStage's expression parser hardens visual Scene JSON against accidental or malformed expressions, **not** as a security sandbox against malicious local code:

- **Free Code Edit mode executes local Python by design.** When you explicitly unlock Free Code Edit in the Settings menu, `POST /api/render` passes your edited `.py` script directly to your local `manim` process—the same execution model as running `manim` in a terminal or running cells in a local Jupyter notebook.
- **Do not render untrusted scripts or untrusted scene files without reviewing them first.** Inspect the generated `.py` source before clicking Render if you import a `.manim-stage.json` file from an untrusted third party. Note also that scenes containing `MathTex` invoke your local `pdflatex` / `dvisvgm` toolchain.

---

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately through **GitHub Security Advisories** (`Security` tab -> **Report a vulnerability**) on this repository.

Please include:

1. Affected ManimStage version and operating system
2. Clear reproduction steps or a minimal proof-of-concept
3. Expected security boundary vs. observed behavior

Maintainers aim to acknowledge private reports within **72 hours** and coordinate a fix before public disclosure.
