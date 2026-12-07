import { create } from "zustand";
import type { RenderQuality } from "../core";
import { DEFAULT_TEMPLATE_ID } from "../templates";
import {
  cancelRender,
  fetchEnvStatus,
  recheckEnvStatus,
  submitRender,
  subscribeRenderEvents,
  type EnvReport,
  type RenderError,
} from "../services/api";

export type SelectionTarget =
  | { kind: "object"; objectId: string }
  | { kind: "action"; stepId: string; actionId: string }
  | { kind: "step"; stepId: string }
  | { kind: "settings" };

export type InspectorTab = "object" | "animation" | "scene";
export type StageMode = "video" | "code";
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

let activeUnsubscribeSse: (() => void) | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let toastCounter = 0;

function cleanupSse() {
  if (activeUnsubscribeSse) {
    activeUnsubscribeSse();
    activeUnsubscribeSse = null;
  }
}

export interface WorkbenchState {
  // Selection & Navigation
  selection: SelectionTarget;
  activeInspectorTab: InspectorTab;
  stageMode: StageMode;
  showSchematicOverlay: boolean;
  showLogDrawer: boolean;
  activeTemplateId: string;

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
  lastRenderedCode: string | null;
  lastRenderDurationMs: number | null;
  lastRenderCacheHit: boolean;
  renderError: RenderError | null;
  highlightedErrorLine: number | null;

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
  setStageMode: (mode: StageMode) => void;
  setShowSchematicOverlay: (show: boolean) => void;
  setShowLogDrawer: (show: boolean) => void;
  setActiveTemplateId: (id: string) => void;

  unlockCodeEdit: (initialCode: string) => void;
  setCustomCode: (code: string) => void;
  restoreVisualSync: () => void;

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
  }) => Promise<void>;
  stopRender: () => Promise<void>;

  showToast: (message: string, tone?: ToastMessage["tone"]) => void;
  dismissToast: () => void;
}

export const useWorkbenchStore = create<WorkbenchState>((set, get) => ({
  selection: { kind: "settings" },
  activeInspectorTab: "object",
  stageMode: "video",
  showSchematicOverlay: false,
  showLogDrawer: false,
  activeTemplateId: DEFAULT_TEMPLATE_ID,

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
  lastRenderedCode: null,
  lastRenderDurationMs: null,
  lastRenderCacheHit: false,
  renderError: null,
  highlightedErrorLine: null,

  envReport: null,
  envLoading: false,
  envOfflineError: null,
  envModalOpen: false,

  toast: null,

  selectObject: (objectId) =>
    set({
      selection: { kind: "object", objectId },
      activeInspectorTab: "object",
    }),

  selectAction: (stepId, actionId) =>
    set({
      selection: { kind: "action", stepId, actionId },
      activeInspectorTab: "animation",
    }),

  selectStep: (stepId) =>
    set({
      selection: { kind: "step", stepId },
      activeInspectorTab: "animation",
    }),

  selectSettings: () =>
    set({
      selection: { kind: "settings" },
      activeInspectorTab: "scene",
    }),

  setActiveInspectorTab: (tab) => set({ activeInspectorTab: tab }),
  setStageMode: (mode) => set({ stageMode: mode }),
  setShowSchematicOverlay: (show) => set({ showSchematicOverlay: show }),
  setShowLogDrawer: (show) => set({ showLogDrawer: show }),
  setActiveTemplateId: (id) => set({ activeTemplateId: id }),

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

  startRender: async ({ code, sceneClassName, requiresLatex }) => {
    const state = get();
    cleanupSse();

    // If a previous job is still running, cancel it cleanly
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

    if (status === "cached" && videoUrl) {
      set({
        renderStatus: "done",
        activeJobId: jobId,
        renderProgress: 100,
        renderStage: "命中本地缓存，极速就绪",
        videoUrl,
        lastRenderedCode: code,
        lastRenderDurationMs: durationMs ?? 0,
        lastRenderCacheHit: cacheHit,
        renderError: null,
        highlightedErrorLine: null,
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
        set({
          renderStatus: "done",
          activeJobId: null,
          renderProgress: 100,
          renderStage: "渲染完成",
          videoUrl: evt.videoUrl,
          lastRenderedCode: code,
          lastRenderDurationMs: evt.durationMs,
          lastRenderCacheHit: evt.cacheHit,
          renderError: null,
          highlightedErrorLine: null,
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
    }, 3200);
  },

  dismissToast: () => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: null });
  },
}));
