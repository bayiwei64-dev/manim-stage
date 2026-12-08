import type { Language } from "../../i18n/messages";
import {
  buildApiHeaders,
  getApiBaseUrl,
  getApiLanguage,
  resolveApiUrl,
} from "./client";
import type {
  OutputFormat,
  RenderCancelledEvent,
  RenderDoneEvent,
  RenderError,
  RenderErrorEvent,
  RenderLogEvent,
  RenderRequest,
  RenderResponse,
  RenderStatusEvent,
  RenderStreamHandlers,
  SubmitRenderResult,
} from "./types";

function makeOfflineError(lang: Language, raw: unknown): RenderError {
  const endpoint = getApiBaseUrl() || "http://127.0.0.1:8765";
  const detail =
    raw instanceof Error
      ? raw.message
      : String(
          raw ??
            (lang === "zh"
              ? "无法连接本地渲染服务"
              : "Unable to reach local backend")
        );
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

export async function submitRender(
  req: RenderRequest,
  lang: Language = getApiLanguage()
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
  lang: Language = getApiLanguage()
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
  lang: Language = getApiLanguage()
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

export function detectExtensionFromUrl(
  mediaUrl: string,
  fallback: OutputFormat = "mp4"
): OutputFormat {
  const clean = mediaUrl.split("?")[0].toLowerCase();
  if (clean.endsWith(".webm")) return "webm";
  if (clean.endsWith(".gif")) return "gif";
  if (clean.endsWith(".png")) return "png";
  if (clean.endsWith(".mp4")) return "mp4";
  return fallback;
}

export function buildDownloadMediaUrl(
  mediaUrl: string,
  filename: string
): string {
  const resolvedUrl = resolveApiUrl(mediaUrl);
  const urlExt = detectExtensionFromUrl(resolvedUrl, "mp4");
  const lowerFile = filename.toLowerCase();
  const ext = lowerFile.endsWith(".webm")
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
