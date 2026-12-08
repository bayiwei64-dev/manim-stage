import type { Language } from "../../i18n/messages";
import { buildApiHeaders, getApiLanguage, resolveApiUrl } from "./client";
import type {
  CacheStatsResponse,
  ClearCacheResponse,
  EnvFetchResult,
  EnvReport,
  TinyTexInstallState,
  TinyTexStatus,
} from "./types";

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
  lang: Language = getApiLanguage()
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
  lang: Language = getApiLanguage()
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
  lang: Language = getApiLanguage()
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
  lang: Language = getApiLanguage()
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
  lang: Language = getApiLanguage()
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
  lang: Language = getApiLanguage()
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
  lang: Language = getApiLanguage()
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
