import type { AspectRatio, RenderQuality } from "../core";
import { t, type Language } from "../i18n/messages";

export type OutputFormat = "mp4" | "gif" | "webm" | "png";
export type ToolStatus = "ok" | "missing" | "warning" | "na";

interface TauriInternals {
  invoke?: <T = unknown>(
    cmd: string,
    args?: Record<string, unknown>
  ) => Promise<T>;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: TauriInternals;
    __MANIM_STAGE_DESKTOP__?: boolean;
    __MANIM_STAGE_API_BASE__?: string;
  }
}

let currentApiLang: Language = "en";
let apiBaseUrl = "";

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

function parsePortFromUrl(url: string): number {
  try {
    const parsed = new URL(url);
    if (parsed.port) {
      const p = Number(parsed.port);
      if (Number.isFinite(p) && p > 0) return p;
    }
    return parsed.protocol === "https:" ? 443 : 80;
  } catch {
    return 0;
  }
}

export function isDesktopApp(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.__TAURI_INTERNALS__ || window.__MANIM_STAGE_DESKTOP__);
}

export function setApiBaseUrl(url: string): void {
  apiBaseUrl = normalizeBaseUrl(url);
}

export function getApiBaseUrl(): string {
  return apiBaseUrl;
}

/**
 * Resolves a relative API/media path against the active desktop backend base URL.
 * - Leaves absolute `http://`, `https://`, `blob:`, `data:`, `tauri:`, and protocol-relative `//` URLs untouched.
 * - When `apiBaseUrl` is empty (web dev, CLI, Playground), returns `path` unchanged.
 */
export function resolveApiUrl(path: string): string {
  if (!path) return path;
  if (/^(https?:\/\/|blob:|data:|tauri:)/i.test(path) || path.startsWith("//")) {
    return path;
  }
  if (!apiBaseUrl) {
    return path;
  }
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${apiBaseUrl}${normalizedPath}`;
}

export interface DesktopBackendInfo {
  baseUrl: string;
  port: number;
  ready: boolean;
  error: string | null;
}

export interface InitDesktopBackendOptions {
  timeoutMs?: number;
  pollIntervalMs?: number;
  onProgress?: (info: DesktopBackendInfo) => void;
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function checkBackendHealth(
  baseUrlOverride?: string,
  timeoutMs = 2500
): Promise<boolean> {
  const base =
    baseUrlOverride !== undefined ? normalizeBaseUrl(baseUrlOverride) : apiBaseUrl;
  const healthUrl = base ? `${base}/api/health` : "/api/health";
  const controller =
    typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer =
    controller && timeoutMs > 0
      ? setTimeout(() => controller.abort(), timeoutMs)
      : null;

  try {
    const res = await fetch(healthUrl, {
      method: "GET",
      headers: buildApiHeaders(),
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (!res.ok) return false;
    const contentType = res.headers.get("content-type") ?? "";
    if (contentType.toLowerCase().includes("application/json")) {
      const data = (await res.json()) as { status?: string };
      return data?.status === "ok" || data?.status === undefined;
    }
    return true;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Discovers and awaits readiness of the local Python backend when running inside
 * the Tauri v2 desktop shell. Returns immediately in web/CLI/Playground modes
 * or when `window.__MANIM_STAGE_API_BASE__` is injected.
 */
export async function initDesktopBackend(
  options: InitDesktopBackendOptions = {}
): Promise<DesktopBackendInfo> {
  const timeoutMs = options.timeoutMs ?? 30_000;
  const pollIntervalMs = options.pollIntervalMs ?? 250;

  if (typeof window !== "undefined") {
    const injected = window.__MANIM_STAGE_API_BASE__;
    if (typeof injected === "string" && injected.trim().length > 0) {
      const baseUrl = normalizeBaseUrl(injected);
      setApiBaseUrl(baseUrl);
      const info: DesktopBackendInfo = {
        baseUrl,
        port: parsePortFromUrl(baseUrl),
        ready: true,
        error: null,
      };
      options.onProgress?.(info);
      return info;
    }
  }

  const invoke =
    typeof window !== "undefined"
      ? window.__TAURI_INTERNALS__?.invoke
      : undefined;

  if (typeof invoke !== "function") {
    return {
      baseUrl: apiBaseUrl,
      port: apiBaseUrl ? parsePortFromUrl(apiBaseUrl) : 0,
      ready: true,
      error: null,
    };
  }

  const deadline = Date.now() + timeoutMs;
  let lastInfo: DesktopBackendInfo | null = null;
  let lastError: string | null = null;

  while (Date.now() <= deadline) {
    try {
      const raw = await invoke<
        Partial<DesktopBackendInfo> & { base_url?: string }
      >("get_backend_info");

      const port = Number(raw?.port ?? 0) || 0;
      const rawBase =
        typeof raw?.baseUrl === "string" && raw.baseUrl.trim()
          ? raw.baseUrl
          : typeof raw?.base_url === "string" && raw.base_url.trim()
          ? raw.base_url
          : port > 0
          ? `http://127.0.0.1:${port}`
          : "";
      const baseUrl = normalizeBaseUrl(rawBase);

      const info: DesktopBackendInfo = {
        baseUrl,
        port: port || (baseUrl ? parsePortFromUrl(baseUrl) : 0),
        ready: Boolean(raw?.ready),
        error:
          typeof raw?.error === "string" && raw.error.trim().length > 0
            ? raw.error.trim()
            : null,
      };
      lastInfo = info;
      if (baseUrl) {
        setApiBaseUrl(baseUrl);
      }
      options.onProgress?.(info);

      if (info.error) {
        return { ...info, ready: false };
      }

      if (info.ready && info.baseUrl) {
        const healthy = await checkBackendHealth(info.baseUrl, 2500);
        if (healthy) {
          return info;
        }
        lastError = "Local backend reported ready, waiting for /api/health...";
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }

    if (Date.now() + pollIntervalMs > deadline) {
      break;
    }
    await sleepMs(pollIntervalMs);
  }

  return {
    baseUrl: lastInfo?.baseUrl ?? apiBaseUrl,
    port: lastInfo?.port ?? 0,
    ready: false,
    error:
      lastInfo?.error ??
      lastError ??
      "Timed out waiting for local ManimStage engine to start.",
  };
}

export function setApiLanguage(lang: Language): void {
  currentApiLang = lang;
}

export function getApiLanguage(): Language {
  return currentApiLang;
}

function buildApiHeaders(
  lang: Language = currentApiLang,
  extra?: Record<string, string>
): Record<string, string> {
  return {
    Accept: "application/json",
    "X-ManimStage-Client": "1",
    "X-ManimStage-Lang": lang,
    ...extra,
  };
}

export interface ToolCheckResult {
  name: string;
  status: ToolStatus;
  version: string | null;
  path: string | null;
  detail: string;
  fixCommand: string | null;
}

export interface EnvReport {
  readyForBasic: boolean;
  readyForLatex: boolean;
  workDir: string;
  workDirAsciiOk: boolean;
  platform: string;
  tools: {
    python: ToolCheckResult;
    manim: ToolCheckResult;
    ffmpeg: ToolCheckResult;
    latex: ToolCheckResult;
    dvisvgm: ToolCheckResult;
    miktexAutoInstall: ToolCheckResult;
  };
}

export type EnvFetchResult =
  | { playground: false; report: EnvReport }
  | { playground: true; reason: string };

export type RenderErrorCategory =
  | "syntax"
  | "latex"
  | "runtime"
  | "env"
  | "timeout"
  | "cancelled"
  | "unknown";

export interface RenderError {
  category: RenderErrorCategory;
  lineNumber: number | null;
  title: string;
  detail: string;
  suggestion: string;
  rawLog: string;
}

export interface RenderRequest {
  code: string;
  sceneClassName: string;
  quality: RenderQuality;
  aspectRatio?: AspectRatio;
  outputFormat?: OutputFormat;
  transparent?: boolean;
  requiresLatex?: boolean;
  disableCache?: boolean;
}

export type RenderRequestPayload = RenderRequest;

export interface RenderResponse {
  jobId: string;
  status: "cached" | "queued";
  cacheHit: boolean;
  contentHash: string;
  videoUrl: string | null;
  outputFormat?: OutputFormat;
  transparent?: boolean;
  durationMs: number | null;
}

export interface RenderStatusEvent {
  jobId: string;
  status: "queued" | "running";
  progress: number;
  stage: string;
}

export interface RenderLogEvent {
  jobId: string;
  line: string;
}

export interface RenderDoneEvent {
  jobId: string;
  status: "done";
  cacheHit: boolean;
  contentHash: string;
  videoUrl: string;
  outputFormat?: OutputFormat;
  transparent?: boolean;
  durationMs: number;
}

export interface RenderErrorEvent {
  jobId: string;
  status: "error";
  error: RenderError;
}

export interface RenderCancelledEvent {
  jobId: string;
  status: "cancelled";
  reason: string;
}

export interface CacheStatsResponse {
  count: number;
  totalBytes: number;
  workDir: string;
}

export interface ClearCacheResponse {
  deletedCount: number;
  freedBytes: number;
}

export type TinyTexInstallState =
  | "idle"
  | "downloading"
  | "extracting"
  | "configuring"
  | "installed"
  | "error";

export interface TinyTexStatus {
  state: TinyTexInstallState;
  progress: number;
  stage: string;
  message: string;
  installDir: string;
  installed: boolean;
  error: string | null;
}

export type SubmitRenderResult =
  | { ok: true; data: RenderResponse }
  | { ok: false; error: RenderError };

export interface RenderStreamHandlers {
  onStatus?: (event: RenderStatusEvent) => void;
  onLog?: (event: RenderLogEvent) => void;
  onDone?: (event: RenderDoneEvent) => void;
  onError?: (event: RenderErrorEvent) => void;
  onCancelled?: (event: RenderCancelledEvent) => void;
  onConnectionError?: (error: RenderError) => void;
}

function makeOfflineError(lang: Language, raw: unknown): RenderError {
  const endpoint = apiBaseUrl || "http://127.0.0.1:8765";
  const detail =
    raw instanceof Error
      ? raw.message
      : String(raw ?? (lang === "zh" ? "无法连接本地渲染服务" : "Unable to reach local backend"));
  return {
    category: "env",
    lineNumber: null,
    title:
      lang === "zh"
        ? "无法连接本地渲染后端"
        : "Cannot connect to local ManimStage backend",
    detail,
    suggestion:
      lang === "zh"
        ? `请确认本地 FastAPI 渲染服务已在 ${endpoint} 启动（可运行 start.bat / scripts/dev.sh 或 manim-stage）。`
        : `Start the local ManimStage backend at ${endpoint} (run \`manim-stage\`, \`start.bat\`, or \`./scripts/dev.sh\`).`,
    rawLog: detail,
  };
}

function isValidEnvPayload(data: unknown): data is EnvReport {
  return (
    typeof data === "object" &&
    data !== null &&
    typeof (data as EnvReport).readyForBasic === "boolean" &&
    typeof (data as EnvReport).tools === "object" &&
    (data as EnvReport).tools !== null
  );
}

/**
 * Fetches backend environment report. If served statically without a backend
 * (network error, HTTP error, or non-JSON HTML response like GitHub Pages),
 * gracefully returns `{ playground: true }` instead of throwing.
 */
export async function fetchEnvStatus(
  refresh = false,
  lang: Language = currentApiLang
): Promise<EnvFetchResult> {
  const url = resolveApiUrl(refresh ? "/api/env?refresh=true" : "/api/env");
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: buildApiHeaders(lang),
    });
    const contentType = res.headers.get("content-type") ?? "";
    if (!res.ok || !contentType.toLowerCase().includes("application/json")) {
      return {
        playground: true,
        reason: `HTTP ${res.status} (${contentType || "non-json"})`,
      };
    }
    const data: unknown = await res.json();
    if (!isValidEnvPayload(data)) {
      return { playground: true, reason: "Invalid environment payload" };
    }
    return { playground: false, report: data };
  } catch (err) {
    return {
      playground: true,
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function recheckEnvStatus(
  lang: Language = currentApiLang
): Promise<EnvFetchResult> {
  try {
    const res = await fetch(resolveApiUrl("/api/env/recheck"), {
      method: "POST",
      headers: buildApiHeaders(lang),
    });
    const contentType = res.headers.get("content-type") ?? "";
    if (!res.ok || !contentType.toLowerCase().includes("application/json")) {
      return {
        playground: true,
        reason: `HTTP ${res.status} (${contentType || "non-json"})`,
      };
    }
    const data: unknown = await res.json();
    if (!isValidEnvPayload(data)) {
      return { playground: true, reason: "Invalid environment payload" };
    }
    return { playground: false, report: data };
  } catch (err) {
    return {
      playground: true,
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}

const VALID_TINYTEX_STATES = new Set<TinyTexInstallState>([
  "idle",
  "downloading",
  "extracting",
  "configuring",
  "installed",
  "error",
]);

function normalizeTinyTexStatus(data: unknown): TinyTexStatus {
  const obj =
    typeof data === "object" && data !== null
      ? (data as Record<string, unknown>)
      : {};
  const rawState = typeof obj.state === "string" ? obj.state : "idle";
  const state: TinyTexInstallState = VALID_TINYTEX_STATES.has(
    rawState as TinyTexInstallState
  )
    ? (rawState as TinyTexInstallState)
    : "idle";
  const rawProgress = Number(obj.progress ?? 0);
  const progress = Number.isFinite(rawProgress)
    ? Math.max(0, Math.min(100, rawProgress))
    : 0;
  return {
    state,
    progress,
    stage: typeof obj.stage === "string" ? obj.stage : "",
    message: typeof obj.message === "string" ? obj.message : "",
    installDir: typeof obj.installDir === "string" ? obj.installDir : "",
    installed: Boolean(obj.installed || state === "installed"),
    error:
      typeof obj.error === "string" && obj.error.length > 0 ? obj.error : null,
  };
}

export function isTinyTexInstalling(state: TinyTexInstallState): boolean {
  return (
    state === "downloading" ||
    state === "extracting" ||
    state === "configuring"
  );
}

export async function fetchTinyTexStatus(
  lang: Language = currentApiLang
): Promise<TinyTexStatus> {
  const res = await fetch(resolveApiUrl("/api/env/tinytex/status"), {
    method: "GET",
    headers: buildApiHeaders(lang),
  });
  if (!res.ok) {
    throw new Error(`TinyTeX status error (${res.status})`);
  }
  const data: unknown = await res.json();
  return normalizeTinyTexStatus(data);
}

export async function startTinyTexInstall(
  lang: Language = currentApiLang
): Promise<TinyTexStatus> {
  const res = await fetch(resolveApiUrl("/api/env/tinytex/install"), {
    method: "POST",
    headers: buildApiHeaders(lang),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(text || `TinyTeX install error (${res.status})`);
  }
  const data: unknown = await res.json();
  return normalizeTinyTexStatus(data);
}

export async function cancelTinyTexInstall(
  lang: Language = currentApiLang
): Promise<TinyTexStatus> {
  const res = await fetch(resolveApiUrl("/api/env/tinytex/install"), {
    method: "DELETE",
    headers: buildApiHeaders(lang),
  });
  if (!res.ok) {
    throw new Error(`TinyTeX cancel error (${res.status})`);
  }
  const data: unknown = await res.json();
  return normalizeTinyTexStatus(data);
}

export async function getCacheStats(
  lang: Language = currentApiLang
): Promise<CacheStatsResponse> {
  const res = await fetch(resolveApiUrl("/api/media/cache/stats"), {
    method: "GET",
    headers: buildApiHeaders(lang),
  });
  if (!res.ok) {
    throw new Error(`Cache stats error (${res.status})`);
  }
  return (await res.json()) as CacheStatsResponse;
}

export async function clearRenderCache(
  lang: Language = currentApiLang
): Promise<ClearCacheResponse> {
  const res = await fetch(resolveApiUrl("/api/media/cache"), {
    method: "DELETE",
    headers: buildApiHeaders(lang),
  });
  if (!res.ok) {
    throw new Error(`Clear cache error (${res.status})`);
  }
  return (await res.json()) as ClearCacheResponse;
}

export async function submitRender(
  req: RenderRequest,
  lang: Language = currentApiLang
): Promise<SubmitRenderResult> {
  try {
    const res = await fetch(resolveApiUrl("/api/render"), {
      method: "POST",
      headers: buildApiHeaders(lang, {
        "Content-Type": "application/json",
      }),
      body: JSON.stringify(req),
    });

    const text = await res.text();
    let json: Record<string, unknown> | null = null;
    try {
      json = text ? (JSON.parse(text) as Record<string, unknown>) : null;
    } catch {
      json = null;
    }

    if (res.ok && json) {
      const parsed = json as unknown as RenderResponse;
      return {
        ok: true,
        data: {
          ...parsed,
          videoUrl: parsed.videoUrl
            ? resolveApiUrl(parsed.videoUrl)
            : parsed.videoUrl,
        },
      };
    }

    if (json && typeof json.error === "object" && json.error !== null) {
      return { ok: false, error: json.error as RenderError };
    }

    const detail =
      (json && typeof json.detail === "string" ? json.detail : text) ||
      `HTTP ${res.status} ${res.statusText}`;

    return {
      ok: false,
      error: {
        category: res.status === 422 ? "syntax" : "unknown",
        lineNumber: null,
        title:
          res.status === 422
            ? lang === "zh"
              ? "渲染预检未通过"
              : "Render preflight failed"
            : lang === "zh"
            ? `渲染请求失败 (${res.status})`
            : `Render request failed (${res.status})`,
        detail,
        suggestion:
          res.status === 422
            ? lang === "zh"
              ? "请检查场景参数、透明导出格式或 Python 源码是否存在语法错误。"
              : "Check scene parameters, transparent output format, or Python syntax."
            : lang === "zh"
            ? "请检查本地渲染服务日志，或点击顶部环境徽章查看依赖状态。"
            : "Check local backend logs or open Environment Doctor in the top bar.",
        rawLog: text,
      },
    };
  } catch (err) {
    return { ok: false, error: makeOfflineError(lang, err) };
  }
}

export async function cancelRender(
  jobId: string,
  lang: Language = currentApiLang
): Promise<void> {
  try {
    await fetch(resolveApiUrl(`/api/render/${encodeURIComponent(jobId)}`), {
      method: "DELETE",
      headers: buildApiHeaders(lang),
    });
  } catch {
    // Best-effort cancellation
  }
}

export function subscribeRenderEvents(
  jobId: string,
  handlers: RenderStreamHandlers,
  lang: Language = currentApiLang
): () => void {
  const es = new EventSource(
    resolveApiUrl(`/api/render/${encodeURIComponent(jobId)}/events`)
  );
  let finished = false;

  const closeSafely = () => {
    finished = true;
    es.close();
  };

  const parseEvent = <T,>(evt: Event): T | null => {
    const msg = evt as MessageEvent<string>;
    if (!msg.data) return null;
    try {
      return JSON.parse(msg.data) as T;
    } catch {
      return null;
    }
  };

  es.addEventListener("status", (evt) => {
    const data = parseEvent<RenderStatusEvent>(evt);
    if (data) handlers.onStatus?.(data);
  });

  es.addEventListener("log", (evt) => {
    const data = parseEvent<RenderLogEvent>(evt);
    if (data) handlers.onLog?.(data);
  });

  es.addEventListener("done", (evt) => {
    const data = parseEvent<RenderDoneEvent>(evt);
    closeSafely();
    if (data) {
      handlers.onDone?.({
        ...data,
        videoUrl: data.videoUrl ? resolveApiUrl(data.videoUrl) : data.videoUrl,
      });
    }
  });

  es.addEventListener("error", (evt) => {
    const msg = evt as MessageEvent<string>;
    if (typeof msg.data === "string" && msg.data.length > 0) {
      const data = parseEvent<RenderErrorEvent>(evt);
      closeSafely();
      if (data) {
        handlers.onError?.(data);
      }
      return;
    }
    if (!finished) {
      closeSafely();
      handlers.onConnectionError?.({
        category: "unknown",
        lineNumber: null,
        title:
          lang === "zh"
            ? "渲染事件流连接中断"
            : "Render log stream disconnected",
        detail:
          lang === "zh"
            ? "与本地渲染服务的 SSE 实时日志连接意外断开。"
            : "The SSE render stream from the local backend closed unexpectedly.",
        suggestion:
          lang === "zh"
            ? "请确认后端服务仍在运行，然后重新点击「渲染预览」。"
            : "Make sure the local ManimStage backend is running and retry rendering.",
        rawLog: "EventSource connection closed unexpectedly.",
      });
    }
  });

  es.addEventListener("cancelled", (evt) => {
    const data = parseEvent<RenderCancelledEvent>(evt);
    closeSafely();
    if (data) handlers.onCancelled?.(data);
  });

  return () => {
    closeSafely();
  };
}

export function detectExtensionFromUrl(mediaUrl: string, fallback: OutputFormat = "mp4"): OutputFormat {
  const clean = mediaUrl.split("?")[0].toLowerCase();
  if (clean.endsWith(".webm")) return "webm";
  if (clean.endsWith(".gif")) return "gif";
  if (clean.endsWith(".png")) return "png";
  if (clean.endsWith(".mp4")) return "mp4";
  return fallback;
}

export function buildDownloadMediaUrl(mediaUrl: string, filename: string): string {
  const resolvedUrl = resolveApiUrl(mediaUrl);
  const urlExt = detectExtensionFromUrl(resolvedUrl, "mp4");
  const lowerFile = filename.toLowerCase();
  const ext =
    lowerFile.endsWith(".webm")
      ? ".webm"
      : lowerFile.endsWith(".gif")
      ? ".gif"
      : lowerFile.endsWith(".png")
      ? ".png"
      : lowerFile.endsWith(".mp4")
      ? ".mp4"
      : `.${urlExt}`;

  const safeName = lowerFile.endsWith(ext)
    ? filename
    : `${filename.replace(/\.(mp4|gif|webm|png)$/i, "")}${ext}`;
  const sep = resolvedUrl.includes("?") ? "&" : "?";
  return `${resolvedUrl}${sep}download=1&filename=${encodeURIComponent(safeName)}`;
}

export function triggerMediaDownload(mediaUrl: string, filename: string): void {
  const url = buildDownloadMediaUrl(mediaUrl, filename);
  const a = window.document.createElement("a");
  a.href = url;
  a.download = filename;
  window.document.body.appendChild(a);
  a.click();
  window.document.body.removeChild(a);
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = "text/plain;charset=utf-8"
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export { t };
