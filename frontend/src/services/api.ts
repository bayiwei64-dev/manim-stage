export {
  checkBackendHealth,
  getApiBaseUrl,
  getApiLanguage,
  initDesktopBackend,
  isDesktopApp,
  resolveApiUrl,
  setApiBaseUrl,
  setApiLanguage,
} from "./api/client";

export {
  cancelTinyTexInstall,
  clearRenderCache,
  fetchEnvStatus,
  fetchTinyTexStatus,
  getCacheStats,
  isTinyTexInstalling,
  recheckEnvStatus,
  startTinyTexInstall,
} from "./api/envApi";

export {
  buildDownloadMediaUrl,
  cancelRender,
  detectExtensionFromUrl,
  downloadTextFile,
  submitRender,
  subscribeRenderEvents,
  triggerMediaDownload,
} from "./api/renderApi";

export type {
  CacheStatsResponse,
  ClearCacheResponse,
  DesktopBackendInfo,
  EnvFetchResult,
  EnvReport,
  InitDesktopBackendOptions,
  OutputFormat,
  RenderCancelledEvent,
  RenderDoneEvent,
  RenderError,
  RenderErrorCategory,
  RenderErrorEvent,
  RenderLogEvent,
  RenderRequest,
  RenderRequestPayload,
  RenderResponse,
  RenderStatusEvent,
  RenderStreamHandlers,
  SubmitRenderResult,
  TinyTexInstallState,
  TinyTexStatus,
  ToolCheckResult,
  ToolStatus,
} from "./api/types";
