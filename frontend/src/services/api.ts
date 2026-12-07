import type { AspectRatio, RenderQuality } from "../core";

export type OutputFormat = "mp4" | "gif";
export type ToolStatus = "ok" | "missing" | "warning" | "na";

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

function makeOfflineError(actionLabel: string, raw: unknown): RenderError {
  const detail = raw instanceof Error ? raw.message : String(raw ?? "无法连接本地后端服务");
  return {
    category: "env",
    lineNumber: null,
    title: `无法连接本地渲染后端（${actionLabel}失败）`,
    detail,
    suggestion:
      "请确认本地 FastAPI 渲染服务已在 http://127.0.0.1:8765 启动（可运行根目录 scripts/dev.ps1 或 uvicorn app.main:app --port 8765）。",
    rawLog: detail,
  };
}

export async function fetchEnvStatus(refresh = false): Promise<EnvReport> {
  const url = refresh ? "/api/env?refresh=true" : "/api/env";
  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`环境检测接口返回错误 (${res.status})`);
  }
  return (await res.json()) as EnvReport;
}

export async function recheckEnvStatus(): Promise<EnvReport> {
  const res = await fetch("/api/env/recheck", {
    method: "POST",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`环境复检接口返回错误 (${res.status})`);
  }
  return (await res.json()) as EnvReport;
}

export async function getCacheStats(): Promise<CacheStatsResponse> {
  const res = await fetch("/api/media/cache/stats", {
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`缓存统计接口返回错误 (${res.status})`);
  }
  return (await res.json()) as CacheStatsResponse;
}

export async function clearRenderCache(): Promise<ClearCacheResponse> {
  const res = await fetch("/api/media/cache", {
    method: "DELETE",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`清理缓存接口返回错误 (${res.status})`);
  }
  return (await res.json()) as ClearCacheResponse;
}

export async function submitRender(req: RenderRequest): Promise<SubmitRenderResult> {
  try {
    const res = await fetch("/api/render", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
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
      return { ok: true, data: json as unknown as RenderResponse };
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
        title: res.status === 422 ? "渲染预检未通过" : `渲染请求失败 (${res.status})`,
        detail,
        suggestion:
          res.status === 422
            ? "请检查场景参数或 Python 源码是否存在语法错误或缺少必需依赖。"
            : "请检查本地渲染服务日志，或点击顶部环境徽章查看依赖状态。",
        rawLog: text,
      },
    };
  } catch (err) {
    return { ok: false, error: makeOfflineError("提交渲染", err) };
  }
}

export async function cancelRender(jobId: string): Promise<void> {
  try {
    await fetch(`/api/render/${encodeURIComponent(jobId)}`, {
      method: "DELETE",
      headers: { Accept: "application/json" },
    });
  } catch {
    // Best-effort cancellation; UI will still reset cleanly
  }
}

export function subscribeRenderEvents(
  jobId: string,
  handlers: RenderStreamHandlers
): () => void {
  const es = new EventSource(`/api/render/${encodeURIComponent(jobId)}/events`);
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
    if (data) handlers.onDone?.(data);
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
        title: "渲染事件流连接中断",
        detail: "与本地渲染服务的 SSE 实时日志连接意外断开。",
        suggestion: "请确认后端服务仍在运行，然后重新点击「渲染预览」。",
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

export function buildDownloadMediaUrl(mediaUrl: string, filename: string): string {
  const isGif = mediaUrl.toLowerCase().includes(".gif") || filename.toLowerCase().endsWith(".gif");
  const ext = isGif ? ".gif" : ".mp4";
  const safeName = filename.toLowerCase().endsWith(ext)
    ? filename
    : `${filename.replace(/\.(mp4|gif)$/i, "")}${ext}`;
  const sep = mediaUrl.includes("?") ? "&" : "?";
  return `${mediaUrl}${sep}download=1&filename=${encodeURIComponent(safeName)}`;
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
