import type { AspectRatio, RenderQuality } from "../../core";

export type OutputFormat = "mp4" | "gif" | "webm" | "png";
export type ToolStatus = "ok" | "missing" | "warning" | "na";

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
