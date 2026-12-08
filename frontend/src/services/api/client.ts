import type { Language } from "../../i18n/messages";
import type { DesktopBackendInfo, InitDesktopBackendOptions } from "./types";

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

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

export function setApiLanguage(lang: Language): void {
  currentApiLang = lang;
}

export function getApiLanguage(): Language {
  return currentApiLang;
}

export function buildApiHeaders(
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
