import { create } from "zustand";
import type { AspectRatio, RenderQuality } from "../core";
import { DEFAULT_TEMPLATE_ID } from "../templates";
import {
  cancelRender,
  fetchEnvStatus,
  recheckEnvStatus,
  submitRender,
  subscribeRenderEvents,
  triggerMediaDownload,
  type EnvReport,
  type OutputFormat,
  type RenderError,
} from "../services/api";

const ONBOARDING_STORAGE_KEY = "manim-studio:onboarding-dismissed:v1";

function readOnboardingDismissed(): boolean {
  try {
    return window.localStorage.getItem(ONBOARDING_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export type SelectionTarget =
  | { kind: "object"; objectId: string }
  | { kind: "action"; stepId: string; actionId: string }
  | { kind: "step"; stepId: string }
  | { kind: "settings" };

export type InspectorTab = "object" | "animation" | "scene";
export type StageView = "canvas" | "video" | "split" | "code";
export type RenderStatus =
  | "idle"
  | "queued"
  | "running"
  | "done"
  | "error"
  | "cancelled";

export interface ToastMessage {
  id: number;
  message: string;
  tone: "info" | "success" | "warning" | "error";
}

export interface SeekRequest {
  time: number;
  nonce: number;
}

let activeUnsubscribeSse: (() => void) | null = null;
let gifUnsubscribeSse: (() => void) | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let toastCounter = 0;
let seekNonceCounter = 0;

function cleanupSse() {
  if (activeUnsubscribeSse) {
    activeUnsubscribeSse();
    activeUnsubscribeSse = null;
  }
}

function cleanupGifSse() {
  if (gifUnsubscribeSse) {
    gifUnsubscribeSse();
    gifUnsubscribeSse = null;
  }
}

export interface WorkbenchState {
  // Selection & Navigation
  selection: SelectionTarget;
  activeInspectorTab: InspectorTab;
  stageView: StageView;
  showSchematicOverlay: boolean;
  showLogDrawer: boolean;
  activeTemplateId: string;
  focusMode: boolean;
  autoRender: boolean;

  // Video / Timeline Playback Sync
  playbackTime: number;
  seekRequest: SeekRequest | null;

  // Formula Derivation Wizard
  deriveTargetObjectId: string | null;

  // Modals & Onboarding
  templateGalleryOpen: boolean;
  projectsModalOpen: boolean;
  shortcutsModalOpen: boolean;
  onboardingDismissed: boolean;

  // Code Free-Edit Mode
  codeEditUnlocked: boolean;
  customCode: string | null;

  // Render State
  quality: RenderQuality;
  disableCache: boolean;
  renderStatus: RenderStatus;
  activeJobId: string | null;
  renderProgress: number;
  renderStage: string;
  renderLogs: string[];
  videoUrl: string | null;
  lastOutputFormat: OutputFormat;
  lastRenderedCode: string | null;
  lastRenderDurationMs: number | null;
  lastRenderCacheHit: boolean;
  renderError: RenderError | null;
  highlightedErrorLine: number | null;
  gifExporting: boolean;

  // Env Doctor
  envReport: EnvReport | null;
  envLoading: boolean;
  envOfflineError: string | null;
  envModalOpen: boolean;

  // Toast
  toast: ToastMessage | null;

  // Actions
  selectObject: (objectId: string) => void;
  selectAction: (stepId: string, actionId: string) => void;
  selectStep: (stepId: string) => void;
  selectSettings: () => void;
  setActiveInspectorTab: (tab: InspectorTab) => void;
  setStageView: (view: StageView) => void;
  setShowSchematicOverlay: (show: boolean) => void;
  setShowLogDrawer: (show: boolean) => void;
  setActiveTemplateId: (id: string) => void;
  setFocusMode: (focus: boolean) => void;
  toggleFocusMode: () => void;
  setAutoRender: (enabled: boolean) => void;

  setPlaybackTime: (t: number) => void;
  requestSeek: (t: number) => void;

  openDeriveWizard: (objectId: string | null) => void;

  setTemplateGalleryOpen: (open: boolean) => void;
  setProjectsModalOpen: (open: boolean) => void;
  setShortcutsModalOpen: (open: boolean) => void;
  dismissOnboarding: () => void;

  unlockCodeEdit: (initialCode: string) => void;
  setCustomCode: (code: string) => void;
  restoreVisualSync: () => void;
  resetForDocumentSwitch: () => void;

  setQuality: (quality: RenderQuality) => void;
  setDisableCache: (disable: boolean) => void;
  clearRenderError: () => void;
  setHighlightedErrorLine: (line: number | null) => void;

  setEnvModalOpen: (open: boolean) => void;
  checkEnv: (opts?: { forceRecheck?: boolean; autoOpenOnMissing?: boolean }) => Promise<void>;

  startRender: (params: {
    code: string;
    sceneClassName: string;
    requiresLatex: boolean;
    aspectRatio?: AspectRatio;
    outputFormat?: OutputFormat;
  }) => Promise<void>;
  exportGif: (params: {
    code: string;
    sceneClassName: string;
    requiresLatex: boolean;
    aspectRatio?: AspectRatio;
    filename: string;
  }) => Promise<void>;
  stopRender: () => Promise<void>;

  showToast: (message: string, tone?: ToastMessage["tone"]) => void;
  dismissToast: () => void;
}

export const useWorkbenchStore = create<WorkbenchState>((set, get) => ({
  selection: { kind: "settings" },
  activeInspectorTab: "object",
  stageView: "canvas",
  showSchematicOverlay: false,
  showLogDrawer: false,
  activeTemplateId: DEFAULT_TEMPLATE_ID,
  focusMode: false,
  autoRender: false,

  playbackTime: 0,
  seekRequest: null,

  deriveTargetObjectId: null,

  templateGalleryOpen: false,
  projectsModalOpen: false,
  shortcutsModalOpen: false,
  onboardingDismissed: readOnboardingDismissed(),

  codeEditUnlocked: false,
  customCode: null,

  quality: "draft",
  disableCache: false,
  renderStatus: "idle",
  activeJobId: null,
  renderProgress: 0,
  renderStage: "",
  renderLogs: [],
  videoUrl: null,
  lastOutputFormat: "mp4",
  lastRenderedCode: null,
  lastRenderDurationMs: null,
  lastRenderCacheHit: false,
  renderError: null,
  highlightedErrorLine: null,
  gifExporting: false,

  envReport: null,
  envLoading: false,
  envOfflineError: null,
  envModalOpen: false,

  toast: null,

  selectObject: (objectId) =>
    set((state) => ({
      selection: { kind: "object", objectId },
      activeInspectorTab: "object",
      deriveTargetObjectId:
        state.deriveTargetObjectId === objectId ? state.deriveTargetObjectId : null,
    })),

  selectAction: (stepId, actionId) =>
    set({
      selection: { kind: "action", stepId, actionId },
      activeInspectorTab: "animation",
      deriveTargetObjectId: null,
    }),

  selectStep: (stepId) =>
    set({
      selection: { kind: "step", stepId },
      activeInspectorTab: "animation",
      deriveTargetObjectId: null,
    }),

  selectSettings: () =>
    set({
      selection: { kind: "settings" },
      activeInspectorTab: "scene",
      deriveTargetObjectId: null,
    }),

  setActiveInspectorTab: (tab) => set({ activeInspectorTab: tab }),
  setStageView: (view) => set({ stageView: view }),
  setShowSchematicOverlay: (show) => set({ showSchematicOverlay: show }),
  setShowLogDrawer: (show) => set({ showLogDrawer: show }),
  setActiveTemplateId: (id) => set({ activeTemplateId: id }),
  setFocusMode: (focus) => set({ focusMode: focus }),
  toggleFocusMode: () => set((s) => ({ focusMode: !s.focusMode })),
  setAutoRender: (enabled) => set({ autoRender: enabled }),

  setPlaybackTime: (t) => set({ playbackTime: Math.max(0, t) }),
  requestSeek: (t) => {
    seekNonceCounter += 1;
    set({
      playbackTime: Math.max(0, t),
      seekRequest: { time: Math.max(0, t), nonce: seekNonceCounter },
    });
  },

  openDeriveWizard: (objectId) => {
    if (!objectId) {
      set({ deriveTargetObjectId: null });
      return;
    }
    set({
      selection: { kind: "object", objectId },
      activeInspectorTab: "object",
      deriveTargetObjectId: objectId,
      focusMode: false,
    });
  },

  setTemplateGalleryOpen: (open) => set({ templateGalleryOpen: open }),
  setProjectsModalOpen: (open) => set({ projectsModalOpen: open }),
  setShortcutsModalOpen: (open) => set({ shortcutsModalOpen: open }),
  dismissOnboarding: () => {
    try {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, "1");
    } catch {
      // ignore storage errors
    }
    set({ onboardingDismissed: true });
  },

  unlockCodeEdit: (initialCode) =>
    set({
      codeEditUnlocked: true,
      customCode: initialCode,
    }),

  setCustomCode: (code) => set({ customCode: code }),

  restoreVisualSync: () =>
    set({
      codeEditUnlocked: false,
      customCode: null,
    }),

  resetForDocumentSwitch: () => {
    const { activeJobId, renderStatus } = get();
    cleanupSse();
    cleanupGifSse();
    if (
      activeJobId &&
      (renderStatus === "queued" || renderStatus === "running")
    ) {
      void cancelRender(activeJobId);
    }
    set({
      codeEditUnlocked: false,
      customCode: null,
      renderStatus: "idle",
      activeJobId: null,
      renderProgress: 0,
      renderStage: "",
      renderLogs: [],
      videoUrl: null,
      lastOutputFormat: "mp4",
      lastRenderedCode: null,
      lastRenderDurationMs: null,
      lastRenderCacheHit: false,
      renderError: null,
      highlightedErrorLine: null,
      gifExporting: false,
      playbackTime: 0,
      seekRequest: null,
      deriveTargetObjectId: null,
    });
  },

  setQuality: (quality) => set({ quality }),
  setDisableCache: (disable) => set({ disableCache: disable }),
  clearRenderError: () => set({ renderError: null, highlightedErrorLine: null }),
  setHighlightedErrorLine: (line) => set({ highlightedErrorLine: line }),

  setEnvModalOpen: (open) => set({ envModalOpen: open }),

  checkEnv: async (opts = {}) => {
    set({ envLoading: true, envOfflineError: null });
    try {
      const report = opts.forceRecheck
        ? await recheckEnvStatus()
        : await fetchEnvStatus(false);
      set({
        envReport: report,
        envLoading: false,
        envOfflineError: null,
        envModalOpen:
          opts.autoOpenOnMissing && !report.readyForBasic
            ? true
            : get().envModalOpen,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set({
        envLoading: false,
        envOfflineError: msg,
      });
    }
  },

  startRender: async ({
    code,
    sceneClassName,
    requiresLatex,
    aspectRatio = "16:9",
    outputFormat = "mp4",
  }) => {
    const state = get();
    cleanupSse();

    if (
      state.activeJobId &&
      (state.renderStatus === "queued" || state.renderStatus === "running")
    ) {
      void cancelRender(state.activeJobId);
    }

    set({
      renderStatus: "queued",
      activeJobId: null,
      renderProgress: 5,
      renderStage: "正在提交渲染任务...",
      renderLogs: [],
      renderError: null,
      highlightedErrorLine: null,
    });

    const result = await submitRender({
      code,
      sceneClassName,
      quality: state.quality,
      aspectRatio,
      outputFormat,
      requiresLatex,
      disableCache: state.disableCache,
    });

    if (!result.ok) {
      set({
        renderStatus: "error",
        activeJobId: null,
        renderProgress: 0,
        renderStage: "",
        renderError: result.error,
        highlightedErrorLine: result.error.lineNumber,
      });
      return;
    }

    const { jobId, status, cacheHit, videoUrl, durationMs } = result.data;
    const doneFormat = result.data.outputFormat ?? outputFormat;

    if (status === "cached" && videoUrl) {
      const nextView = get().stageView === "canvas" ? "video" : get().stageView;
      set({
        renderStatus: "done",
        activeJobId: jobId,
        renderProgress: 100,
        renderStage: "命中本地缓存，极速就绪",
        videoUrl,
        lastOutputFormat: doneFormat,
        lastRenderedCode: code,
        lastRenderDurationMs: durationMs ?? 0,
        lastRenderCacheHit: cacheHit,
        renderError: null,
        highlightedErrorLine: null,
        stageView: nextView,
      });
      get().showToast("命中本地渲染缓存，0 秒极速预览！", "success");
      return;
    }

    set({
      activeJobId: jobId,
      renderStatus: "running",
      renderProgress: 12,
      renderStage: "已进入渲染队列，等待 Manim 启动...",
    });

    activeUnsubscribeSse = subscribeRenderEvents(jobId, {
      onStatus: (evt) => {
        if (get().activeJobId !== evt.jobId) return;
        set({
          renderStatus: evt.status === "queued" ? "queued" : "running",
          renderProgress: Math.max(5, Math.min(99, evt.progress)),
          renderStage: evt.stage || "Manim 渲染中...",
        });
      },
      onLog: (evt) => {
        if (get().activeJobId !== evt.jobId) return;
        set((prev) => {
          const next = [...prev.renderLogs, evt.line];
          if (next.length > 400) {
            next.splice(0, next.length - 400);
          }
          return { renderLogs: next };
        });
      },
      onDone: (evt) => {
        if (get().activeJobId !== evt.jobId) return;
        cleanupSse();
        const nextView = get().stageView === "canvas" ? "video" : get().stageView;
        set({
          renderStatus: "done",
          activeJobId: null,
          renderProgress: 100,
          renderStage: "渲染完成",
          videoUrl: evt.videoUrl,
          lastOutputFormat: evt.outputFormat ?? outputFormat,
          lastRenderedCode: code,
          lastRenderDurationMs: evt.durationMs,
          lastRenderCacheHit: evt.cacheHit,
          renderError: null,
          highlightedErrorLine: null,
          stageView: nextView,
        });
        const sec = (evt.durationMs / 1000).toFixed(1);
        get().showToast(`渲染完成（耗时 ${sec}s）`, "success");
      },
      onError: (evt) => {
        if (get().activeJobId !== evt.jobId) return;
        cleanupSse();
        set({
          renderStatus: "error",
          activeJobId: null,
          renderProgress: 0,
          renderStage: "",
          renderError: evt.error,
          highlightedErrorLine: evt.error.lineNumber,
        });
      },
      onCancelled: (evt) => {
        if (get().activeJobId !== evt.jobId) return;
        cleanupSse();
        set({
          renderStatus: "cancelled",
          activeJobId: null,
          renderProgress: 0,
          renderStage: evt.reason || "已取消渲染",
        });
        get().showToast(evt.reason || "已取消本次渲染", "info");
      },
      onConnectionError: (err) => {
        cleanupSse();
        set({
          renderStatus: "error",
          activeJobId: null,
          renderProgress: 0,
          renderStage: "",
          renderError: err,
        });
      },
    });
  },

  exportGif: async ({
    code,
    sceneClassName,
    requiresLatex,
    aspectRatio = "16:9",
    filename,
  }) => {
    if (get().gifExporting) return;
    cleanupGifSse();
    set({ gifExporting: true });
    get().showToast("正在生成高清 GIF 动图，请稍候...", "info");

    const quality = get().quality;
    const gifQuality: RenderQuality =
      quality === "hd1080" ? "hd720" : quality;

    const result = await submitRender({
      code,
      sceneClassName,
      quality: gifQuality,
      aspectRatio,
      outputFormat: "gif",
      requiresLatex,
      disableCache: get().disableCache,
    });

    if (!result.ok) {
      set({
        gifExporting: false,
        renderError: result.error,
        highlightedErrorLine: result.error.lineNumber,
      });
      get().showToast(`GIF 导出失败：${result.error.title}`, "error");
      return;
    }

    const safeName = filename.endsWith(".gif") ? filename : `${filename}.gif`;

    if (result.data.status === "cached" && result.data.videoUrl) {
      set({ gifExporting: false });
      triggerMediaDownload(result.data.videoUrl, safeName);
      get().showToast("GIF 动图已就绪（命中缓存），开始下载！", "success");
      return;
    }

    gifUnsubscribeSse = subscribeRenderEvents(result.data.jobId, {
      onDone: (evt) => {
        cleanupGifSse();
        set({ gifExporting: false });
        triggerMediaDownload(evt.videoUrl, safeName);
        get().showToast(
          `GIF 动图生成完成（${(evt.durationMs / 1000).toFixed(1)}s），已开始下载！`,
          "success"
        );
      },
      onError: (evt) => {
        cleanupGifSse();
        set({
          gifExporting: false,
          renderError: evt.error,
          highlightedErrorLine: evt.error.lineNumber,
        });
        get().showToast(`GIF 导出失败：${evt.error.title}`, "error");
      },
      onCancelled: () => {
        cleanupGifSse();
        set({ gifExporting: false });
        get().showToast("GIF 导出已取消", "info");
      },
      onConnectionError: (err) => {
        cleanupGifSse();
        set({ gifExporting: false, renderError: err });
        get().showToast("GIF 导出连接中断，请重试", "error");
      },
    });
  },

  stopRender: async () => {
    const jobId = get().activeJobId;
    cleanupSse();
    set({
      renderStatus: "cancelled",
      activeJobId: null,
      renderProgress: 0,
      renderStage: "正在取消...",
    });
    if (jobId) {
      await cancelRender(jobId);
    }
    set({ renderStage: "已取消" });
    get().showToast("已中止当前渲染任务", "info");
  },

  showToast: (message, tone = "info") => {
    if (toastTimer) clearTimeout(toastTimer);
    toastCounter += 1;
    const id = toastCounter;
    set({ toast: { id, message, tone } });
    toastTimer = setTimeout(() => {
      if (get().toast?.id === id) {
        set({ toast: null });
      }
    }, 3400);
  },

  dismissToast: () => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: null });
  },
}));
