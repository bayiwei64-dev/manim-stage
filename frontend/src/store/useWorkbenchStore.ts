import { create } from "zustand";
import { compileScene, type AspectRatio, type RenderQuality } from "../core";
import { DEFAULT_TEMPLATE_ID } from "../templates";
import {
  persistLanguage,
  resolveInitialLanguage,
  t,
  type Language,
} from "../i18n/messages";
import {
  cancelRender,
  fetchEnvStatus,
  recheckEnvStatus,
  setApiLanguage,
  submitRender,
  subscribeRenderEvents,
  triggerMediaDownload,
  type EnvReport,
  type OutputFormat,
  type RenderError,
} from "../services/api";
import { migrateLegacyStorage } from "./storageMigration";
import { useSceneStore } from "./useSceneStore";

migrateLegacyStorage();

const ONBOARDING_STORAGE_KEY = "manim-stage:onboarding-dismissed:v1";
const BUILD_PLAYGROUND_MODE = import.meta.env.VITE_PLAYGROUND_MODE === "true";

function readOnboardingDismissed(): boolean {
  try {
    return window.localStorage.getItem(ONBOARDING_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

const INITIAL_LANG: Language = resolveInitialLanguage();
setApiLanguage(INITIAL_LANG);
if (typeof document !== "undefined") {
  document.documentElement.lang = INITIAL_LANG === "zh" ? "zh-CN" : "en";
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
let exportUnsubscribeSse: (() => void) | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let toastCounter = 0;
let seekNonceCounter = 0;

function cleanupSse() {
  if (activeUnsubscribeSse) {
    activeUnsubscribeSse();
    activeUnsubscribeSse = null;
  }
}

function cleanupExportSse() {
  if (exportUnsubscribeSse) {
    exportUnsubscribeSse();
    exportUnsubscribeSse = null;
  }
}

export interface WorkbenchState {
  // Language & Playground
  lang: Language;
  isPlayground: boolean;
  isBuildPlayground: boolean;
  playgroundModalOpen: boolean;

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
  lastRenderTransparent: boolean;
  lastRenderedCode: string | null;
  lastRenderDurationMs: number | null;
  lastRenderCacheHit: boolean;
  renderError: RenderError | null;
  highlightedErrorLine: number | null;
  gifExporting: boolean;
  exportingMedia: boolean;

  // Env Doctor
  envReport: EnvReport | null;
  envLoading: boolean;
  envOfflineError: string | null;
  envModalOpen: boolean;

  // Toast
  toast: ToastMessage | null;

  // Actions
  setLang: (lang: Language) => void;
  setPlaygroundModalOpen: (open: boolean) => void;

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
  checkEnv: (opts?: {
    forceRecheck?: boolean;
    autoOpenOnMissing?: boolean;
  }) => Promise<boolean>;

  startRender: (params: {
    code: string;
    sceneClassName: string;
    requiresLatex: boolean;
    aspectRatio?: AspectRatio;
    outputFormat?: OutputFormat;
    transparent?: boolean;
    qualityOverride?: RenderQuality;
    isTransientStepRender?: boolean;
  }) => Promise<void>;
  renderStepPreview: (stepId: string) => Promise<void>;
  renderStepStillFrame: (stepId: string, transparent?: boolean) => Promise<void>;
  exportTransparentMedia: (
    format: "webm" | "gif" | "png",
    opts?: { transparent?: boolean }
  ) => Promise<void>;
  exportGif: (params: {
    code: string;
    sceneClassName: string;
    requiresLatex: boolean;
    aspectRatio?: AspectRatio;
    filename: string;
    transparent?: boolean;
  }) => Promise<void>;
  stopRender: () => Promise<void>;

  showToast: (message: string, tone?: ToastMessage["tone"]) => void;
  dismissToast: () => void;
}

export const useWorkbenchStore = create<WorkbenchState>((set, get) => ({
  lang: INITIAL_LANG,
  isPlayground: BUILD_PLAYGROUND_MODE,
  isBuildPlayground: BUILD_PLAYGROUND_MODE,
  playgroundModalOpen: false,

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
  lastRenderTransparent: false,
  lastRenderedCode: null,
  lastRenderDurationMs: null,
  lastRenderCacheHit: false,
  renderError: null,
  highlightedErrorLine: null,
  gifExporting: false,
  exportingMedia: false,

  envReport: null,
  envLoading: false,
  envOfflineError: null,
  envModalOpen: false,

  toast: null,

  setLang: (lang) => {
    persistLanguage(lang);
    setApiLanguage(lang);
    set({ lang });
    if (!get().isPlayground && !BUILD_PLAYGROUND_MODE) {
      void get().checkEnv({ forceRecheck: false, autoOpenOnMissing: false });
    }
  },

  setPlaygroundModalOpen: (open) => set({ playgroundModalOpen: open }),

  selectObject: (objectId) =>
    set((state) => ({
      selection: { kind: "object", objectId },
      activeInspectorTab: "object",
      deriveTargetObjectId:
        state.deriveTargetObjectId === objectId
          ? state.deriveTargetObjectId
          : null,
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
  setAutoRender: (enabled) => {
    if (get().isPlayground && enabled) {
      set({ autoRender: false, playgroundModalOpen: true });
      return;
    }
    set({ autoRender: enabled });
  },

  setPlaybackTime: (time) => set({ playbackTime: Math.max(0, time) }),
  requestSeek: (time) => {
    seekNonceCounter += 1;
    set({
      playbackTime: Math.max(0, time),
      seekRequest: { time: Math.max(0, time), nonce: seekNonceCounter },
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
      // ignore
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
    const { activeJobId, renderStatus, lang } = get();
    cleanupSse();
    cleanupExportSse();
    if (
      activeJobId &&
      (renderStatus === "queued" || renderStatus === "running")
    ) {
      void cancelRender(activeJobId, lang);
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
      lastRenderTransparent: false,
      lastRenderedCode: null,
      lastRenderDurationMs: null,
      lastRenderCacheHit: false,
      renderError: null,
      highlightedErrorLine: null,
      gifExporting: false,
      exportingMedia: false,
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
    // Build-time Online Playground mode: completely skip /api/env fetch (0 network calls, 0 console errors)
    if (BUILD_PLAYGROUND_MODE) {
      set({
        isPlayground: true,
        autoRender: false,
        envLoading: false,
        envReport: null,
        envOfflineError: null,
      });
      return false;
    }

    const lang = get().lang;
    set({ envLoading: true, envOfflineError: null });
    const res = opts.forceRecheck
      ? await recheckEnvStatus(lang)
      : await fetchEnvStatus(false, lang);

    if (res.playground) {
      // Calm runtime degradation to Playground mode (no red banner, no forced modal)
      set({
        isPlayground: true,
        autoRender: false,
        envReport: null,
        envLoading: false,
        envOfflineError: null,
      });
      return false;
    }

    set({
      isPlayground: false,
      envReport: res.report,
      envLoading: false,
      envOfflineError: null,
      envModalOpen:
        opts.autoOpenOnMissing && !res.report.readyForBasic
          ? true
          : get().envModalOpen,
    });
    return true;
  },

  startRender: async ({
    code,
    sceneClassName,
    requiresLatex,
    aspectRatio = "16:9",
    outputFormat = "mp4",
    transparent = false,
    qualityOverride,
    isTransientStepRender = false,
  }) => {
    const state = get();
    if (state.isPlayground) {
      set({ playgroundModalOpen: true });
      return;
    }

    const lang = state.lang;
    cleanupSse();

    if (
      state.activeJobId &&
      (state.renderStatus === "queued" || state.renderStatus === "running")
    ) {
      void cancelRender(state.activeJobId, lang);
    }

    set({
      renderStatus: "queued",
      activeJobId: null,
      renderProgress: 5,
      renderStage:
        lang === "zh" ? "正在提交渲染任务..." : "Submitting render job...",
      renderLogs: [],
      renderError: null,
      highlightedErrorLine: null,
    });

    const result = await submitRender(
      {
        code,
        sceneClassName,
        quality: qualityOverride ?? state.quality,
        aspectRatio,
        outputFormat,
        transparent,
        requiresLatex,
        disableCache: state.disableCache,
      },
      lang
    );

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
    const doneTransparent = Boolean(result.data.transparent ?? transparent);

    if (status === "cached" && videoUrl) {
      const nextView = get().stageView === "canvas" ? "video" : get().stageView;
      set({
        renderStatus: "done",
        activeJobId: jobId,
        renderProgress: 100,
        renderStage:
          lang === "zh"
            ? "命中本地缓存，极速就绪"
            : "Cache hit — instant preview ready",
        videoUrl,
        lastOutputFormat: doneFormat,
        lastRenderTransparent: doneTransparent,
        ...(isTransientStepRender ? {} : { lastRenderedCode: code }),
        lastRenderDurationMs: durationMs ?? 0,
        lastRenderCacheHit: cacheHit,
        renderError: null,
        highlightedErrorLine: null,
        stageView: nextView,
      });
      get().showToast(t(lang, "toastCacheHit"), "success");
      return;
    }

    set({
      activeJobId: jobId,
      renderStatus: "running",
      renderProgress: 12,
      renderStage:
        lang === "zh"
          ? "已进入渲染队列，等待 Manim 启动..."
          : "Queued — starting Manim CE...",
    });

    activeUnsubscribeSse = subscribeRenderEvents(
      jobId,
      {
        onStatus: (evt) => {
          if (get().activeJobId !== evt.jobId) return;
          set({
            renderStatus: evt.status === "queued" ? "queued" : "running",
            renderProgress: Math.max(5, Math.min(99, evt.progress)),
            renderStage:
              evt.stage ||
              (lang === "zh" ? "Manim 渲染中..." : "Rendering with Manim..."),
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
          const nextView =
            get().stageView === "canvas" ? "video" : get().stageView;
          set({
            renderStatus: "done",
            activeJobId: null,
            renderProgress: 100,
            renderStage: lang === "zh" ? "渲染完成" : "Render complete",
            videoUrl: evt.videoUrl,
            lastOutputFormat: evt.outputFormat ?? outputFormat,
            lastRenderTransparent: Boolean(evt.transparent ?? transparent),
            ...(isTransientStepRender ? {} : { lastRenderedCode: code }),
            lastRenderDurationMs: evt.durationMs,
            lastRenderCacheHit: evt.cacheHit,
            renderError: null,
            highlightedErrorLine: null,
            stageView: nextView,
          });
          const sec = (evt.durationMs / 1000).toFixed(1);
          get().showToast(t(get().lang, "toastRenderDone", { sec }), "success");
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
            renderStage: evt.reason || t(get().lang, "toastRenderCancelled"),
          });
          get().showToast(
            evt.reason || t(get().lang, "toastRenderCancelled"),
            "info"
          );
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
      },
      lang
    );
  },

  renderStepPreview: async (stepId) => {
    const state = get();
    if (state.isPlayground) {
      set({ playgroundModalOpen: true });
      return;
    }
    if (state.codeEditUnlocked) {
      state.showToast(t(state.lang, "timelineFreeCodeDisabledTip"), "warning");
      return;
    }
    const doc = useSceneStore.getState().document;
    const target = doc.timeline.find((s) => s.id === stepId);
    if (
      !target ||
      target.disabled ||
      (target.kind === "play" && target.actions.length === 0)
    ) {
      state.showToast(t(state.lang, "toastStepPreviewEmpty"), "warning");
      return;
    }

    const transient = compileScene(doc, {
      latexAvailable: state.envReport ? state.envReport.readyForLatex : true,
      previewStepId: stepId,
    });
    if (transient.hasErrors) {
      const first = transient.diagnostics.find((d) => d.severity === "error");
      state.showToast(
        first
          ? t(state.lang, "toastCompileError", { message: first.message })
          : t(state.lang, "toastFixErrorsFirst"),
        "error"
      );
      return;
    }

    await state.startRender({
      code: transient.code,
      sceneClassName: doc.settings.sceneClassName,
      aspectRatio: doc.settings.aspectRatio,
      outputFormat: "mp4",
      transparent: false,
      requiresLatex: transient.requiresLatex,
      qualityOverride: "draft",
      isTransientStepRender: true,
    });
  },

  renderStepStillFrame: async (stepId, transparent = false) => {
    const state = get();
    if (state.isPlayground) {
      set({ playgroundModalOpen: true });
      return;
    }
    if (state.codeEditUnlocked) {
      state.showToast(t(state.lang, "timelineFreeCodeDisabledTip"), "warning");
      return;
    }
    const doc = useSceneStore.getState().document;
    const target = doc.timeline.find((s) => s.id === stepId);
    if (
      !target ||
      target.disabled ||
      (target.kind === "play" && target.actions.length === 0)
    ) {
      state.showToast(t(state.lang, "toastStepPreviewEmpty"), "warning");
      return;
    }

    const transient = compileScene(doc, {
      latexAvailable: state.envReport ? state.envReport.readyForLatex : true,
      previewStepId: stepId,
      omitBackgroundColor: transparent,
    });
    if (transient.hasErrors) {
      const first = transient.diagnostics.find((d) => d.severity === "error");
      state.showToast(
        first
          ? t(state.lang, "toastCompileError", { message: first.message })
          : t(state.lang, "toastFixErrorsFirst"),
        "error"
      );
      return;
    }

    await state.startRender({
      code: transient.code,
      sceneClassName: doc.settings.sceneClassName,
      aspectRatio: doc.settings.aspectRatio,
      outputFormat: "png",
      transparent,
      requiresLatex: transient.requiresLatex,
      qualityOverride: "preview",
      isTransientStepRender: true,
    });
  },

  exportTransparentMedia: async (format, opts) => {
    const state = get();
    if (state.isPlayground) {
      set({ playgroundModalOpen: true });
      return;
    }
    if (state.exportingMedia || state.gifExporting) return;

    const transparent = opts?.transparent ?? true;
    const lang = state.lang;
    const doc = useSceneStore.getState().document;

    let codeToRender: string;
    let requiresLatex: boolean;

    if (state.codeEditUnlocked && state.customCode !== null) {
      codeToRender = state.customCode;
      requiresLatex = /\b(MathTex|Tex)\s*\(/.test(codeToRender);
    } else {
      const compiled = compileScene(doc, {
        latexAvailable: state.envReport ? state.envReport.readyForLatex : true,
        omitBackgroundColor: transparent,
      });
      if (compiled.hasErrors) {
        state.showToast(t(lang, "toastFixErrorsFirst"), "error");
        return;
      }
      codeToRender = compiled.code;
      requiresLatex = compiled.requiresLatex;
    }

    const label =
      format === "webm"
        ? transparent
          ? lang === "zh"
            ? "透明 WebM"
            : "Transparent WebM"
          : "WebM"
        : format === "png"
        ? transparent
          ? lang === "zh"
            ? "透明静帧 PNG"
            : "Transparent PNG"
          : "PNG"
        : transparent
        ? lang === "zh"
          ? "透明 GIF"
          : "Transparent GIF"
        : "GIF";

    cleanupExportSse();
    set({ exportingMedia: true, gifExporting: format === "gif" });
    state.showToast(t(lang, "toastExportStarted", { label }), "info");

    const exportQuality: RenderQuality =
      format === "gif" && state.quality === "hd1080"
        ? "hd720"
        : format === "png" && state.quality === "draft"
        ? "preview"
        : state.quality;

    const safeBase = (
      doc.meta.title ||
      doc.settings.sceneClassName ||
      "animation"
    )
      .replace(/[\\/:*?"<>|]/g, "_")
      .trim();
    const filename = `${safeBase || "animation"}${transparent ? "_alpha" : ""}.${format}`;

    const result = await submitRender(
      {
        code: codeToRender,
        sceneClassName: doc.settings.sceneClassName,
        quality: exportQuality,
        aspectRatio: doc.settings.aspectRatio,
        outputFormat: format,
        transparent,
        requiresLatex,
        disableCache: state.disableCache,
      },
      lang
    );

    if (!result.ok) {
      set({
        exportingMedia: false,
        gifExporting: false,
        renderError: result.error,
        highlightedErrorLine: result.error.lineNumber,
      });
      state.showToast(
        t(lang, "toastExportFailed", { label, title: result.error.title }),
        "error"
      );
      return;
    }

    if (result.data.status === "cached" && result.data.videoUrl) {
      const nextView = get().stageView === "canvas" ? "video" : get().stageView;
      set({
        exportingMedia: false,
        gifExporting: false,
        videoUrl: result.data.videoUrl,
        lastOutputFormat: format,
        lastRenderTransparent: transparent,
        renderStatus: "done",
        lastRenderCacheHit: true,
        lastRenderDurationMs: result.data.durationMs ?? 0,
        stageView: nextView,
      });
      triggerMediaDownload(result.data.videoUrl, filename);
      get().showToast(t(lang, "toastExportReadyCache", { label }), "success");
      return;
    }

    exportUnsubscribeSse = subscribeRenderEvents(
      result.data.jobId,
      {
        onDone: (evt) => {
          cleanupExportSse();
          const nextView =
            get().stageView === "canvas" ? "video" : get().stageView;
          set({
            exportingMedia: false,
            gifExporting: false,
            videoUrl: evt.videoUrl,
            lastOutputFormat: evt.outputFormat ?? format,
            lastRenderTransparent: Boolean(evt.transparent ?? transparent),
            renderStatus: "done",
            lastRenderCacheHit: evt.cacheHit,
            lastRenderDurationMs: evt.durationMs,
            stageView: nextView,
          });
          triggerMediaDownload(evt.videoUrl, filename);
          const sec = (evt.durationMs / 1000).toFixed(1);
          get().showToast(t(get().lang, "toastExportDone", { label, sec }), "success");
        },
        onError: (evt) => {
          cleanupExportSse();
          set({
            exportingMedia: false,
            gifExporting: false,
            renderError: evt.error,
            highlightedErrorLine: evt.error.lineNumber,
          });
          get().showToast(
            t(get().lang, "toastExportFailed", { label, title: evt.error.title }),
            "error"
          );
        },
        onCancelled: () => {
          cleanupExportSse();
          set({ exportingMedia: false, gifExporting: false });
          get().showToast(t(get().lang, "toastRenderCancelled"), "info");
        },
        onConnectionError: (err) => {
          cleanupExportSse();
          set({ exportingMedia: false, gifExporting: false, renderError: err });
          get().showToast(
            t(get().lang, "toastExportFailed", { label, title: err.title }),
            "error"
          );
        },
      },
      lang
    );
  },

  exportGif: async ({ transparent = false }) => {
    await get().exportTransparentMedia("gif", { transparent });
  },

  stopRender: async () => {
    const { activeJobId, lang } = get();
    cleanupSse();
    set({
      renderStatus: "cancelled",
      activeJobId: null,
      renderProgress: 0,
      renderStage: lang === "zh" ? "正在取消..." : "Cancelling...",
    });
    if (activeJobId) {
      await cancelRender(activeJobId, lang);
    }
    set({ renderStage: lang === "zh" ? "已取消" : "Cancelled" });
    get().showToast(t(lang, "toastRenderCancelled"), "info");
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
