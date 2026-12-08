import type { StoreApi } from "zustand";
import { compileScene, type RenderQuality } from "../../core";
import { t } from "../../i18n/messages";
import {
  cancelRender,
  submitRender,
  subscribeRenderEvents,
  triggerMediaDownload,
} from "../../services/api";
import { useSceneStore } from "../useSceneStore";
import { advanceCoachOnRender } from "./storage";
import type { WorkbenchState } from "./types";

type SetState = StoreApi<WorkbenchState>["setState"];
type GetState = StoreApi<WorkbenchState>["getState"];

let activeUnsubscribeSse: (() => void) | null = null;
let exportUnsubscribeSse: (() => void) | null = null;

export function cleanupRenderStreams(): void {
  if (activeUnsubscribeSse) {
    activeUnsubscribeSse();
    activeUnsubscribeSse = null;
  }
  if (exportUnsubscribeSse) {
    exportUnsubscribeSse();
    exportUnsubscribeSse = null;
  }
}

function cleanupPreviewSse(): void {
  if (activeUnsubscribeSse) {
    activeUnsubscribeSse();
    activeUnsubscribeSse = null;
  }
}

function cleanupExportSse(): void {
  if (exportUnsubscribeSse) {
    exportUnsubscribeSse();
    exportUnsubscribeSse = null;
  }
}

export function cancelOutstandingRenderJobs(state: WorkbenchState): void {
  cleanupRenderStreams();
  const jobsToCancel = new Set<string>();
  if (
    state.activeJobId &&
    (state.renderStatus === "queued" || state.renderStatus === "running")
  ) {
    jobsToCancel.add(state.activeJobId);
  }
  if (state.exportJobId) {
    jobsToCancel.add(state.exportJobId);
  }
  for (const jobId of jobsToCancel) {
    void cancelRender(jobId, state.lang);
  }
}

function appendLogLine(prevLogs: string[], line: string): string[] {
  const next = [...prevLogs, line];
  if (next.length > 400) {
    next.splice(0, next.length - 400);
  }
  return next;
}

function compileTransientStep(
  state: WorkbenchState,
  set: SetState,
  stepId: string,
  omitBackgroundColor: boolean
): {
  code: string;
  sceneClassName: string;
  aspectRatio: ReturnType<typeof useSceneStore.getState>["document"]["settings"]["aspectRatio"];
  requiresLatex: boolean;
} | null {
  if (state.isPlayground) {
    set({ playgroundModalOpen: true });
    return null;
  }
  if (state.codeEditUnlocked) {
    state.showToast(t(state.lang, "timelineFreeCodeDisabledTip"), "warning");
    return null;
  }

  const doc = useSceneStore.getState().document;
  const target = doc.timeline.find((s) => s.id === stepId);
  if (
    !target ||
    target.disabled ||
    (target.kind === "play" && target.actions.length === 0)
  ) {
    state.showToast(t(state.lang, "toastStepPreviewEmpty"), "warning");
    return null;
  }

  const transient = compileScene(doc, {
    latexAvailable: state.envReport ? state.envReport.readyForLatex : true,
    previewStepId: stepId,
    omitBackgroundColor,
  });
  if (transient.hasErrors) {
    const first = transient.diagnostics.find((d) => d.severity === "error");
    state.showToast(
      first
        ? t(state.lang, "toastCompileError", { message: first.message })
        : t(state.lang, "toastFixErrorsFirst"),
      "error"
    );
    return null;
  }

  return {
    code: transient.code,
    sceneClassName: doc.settings.sceneClassName,
    aspectRatio: doc.settings.aspectRatio,
    requiresLatex: transient.requiresLatex,
  };
}

function formatExportLabel(
  format: "webm" | "gif" | "png",
  transparent: boolean,
  lang: WorkbenchState["lang"]
): string {
  if (format === "webm") {
    return transparent
      ? lang === "zh"
        ? "透明 WebM"
        : "Transparent WebM"
      : "WebM";
  }
  if (format === "png") {
    return transparent
      ? lang === "zh"
        ? "透明静帧 PNG"
        : "Transparent PNG"
      : "PNG";
  }
  return transparent
    ? lang === "zh"
      ? "透明 GIF"
      : "Transparent GIF"
    : "GIF";
}

export function createRenderActions(
  set: SetState,
  get: GetState
): Pick<
  WorkbenchState,
  | "startRender"
  | "renderStepPreview"
  | "renderStepStillFrame"
  | "exportTransparentMedia"
  | "exportGif"
  | "stopRender"
> {
  return {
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
      const effectiveQuality = qualityOverride ?? state.quality;
      cancelOutstandingRenderJobs(state);
      const nextCoach = advanceCoachOnRender(state.coachStage);

      set({
        renderStatus: "queued",
        activeJobId: null,
        exportJobId: null,
        exportProgress: 0,
        exportingMedia: false,
        renderProgress: 5,
        renderStage:
          lang === "zh" ? "正在提交渲染任务..." : "Submitting render job...",
        renderLogs: [],
        renderError: null,
        highlightedErrorLine: null,
        lastRenderQuality: effectiveQuality,
        isTransientRenderActive: isTransientStepRender,
        coachStage: nextCoach,
      });

      const result = await submitRender(
        {
          code,
          sceneClassName,
          quality: effectiveQuality,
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
          isTransientRenderActive: false,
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
          activeJobId: null,
          renderProgress: 100,
          renderStage:
            lang === "zh"
              ? "命中本地缓存，极速就绪"
              : "Cache hit — instant preview ready",
          videoUrl,
          lastOutputFormat: doneFormat,
          lastRenderTransparent: doneTransparent,
          lastRenderQuality: effectiveQuality,
          ...(isTransientStepRender ? {} : { lastRenderedCode: code }),
          lastRenderDurationMs: durationMs ?? 0,
          lastRenderCacheHit: cacheHit,
          isTransientRenderActive: false,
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
            set((prev) => ({
              renderLogs: appendLogLine(prev.renderLogs, evt.line),
            }));
          },
          onDone: (evt) => {
            if (get().activeJobId !== evt.jobId) return;
            cleanupPreviewSse();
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
              lastRenderQuality: effectiveQuality,
              ...(isTransientStepRender ? {} : { lastRenderedCode: code }),
              lastRenderDurationMs: evt.durationMs,
              lastRenderCacheHit: evt.cacheHit,
              isTransientRenderActive: false,
              renderError: null,
              highlightedErrorLine: null,
              stageView: nextView,
            });
            const sec = (evt.durationMs / 1000).toFixed(1);
            get().showToast(t(get().lang, "toastRenderDone", { sec }), "success");
          },
          onError: (evt) => {
            if (get().activeJobId !== evt.jobId) return;
            cleanupPreviewSse();
            set({
              renderStatus: "error",
              activeJobId: null,
              renderProgress: 0,
              renderStage: "",
              isTransientRenderActive: false,
              renderError: evt.error,
              highlightedErrorLine: evt.error.lineNumber,
            });
          },
          onCancelled: (evt) => {
            if (get().activeJobId !== evt.jobId) return;
            cleanupPreviewSse();
            set({
              renderStatus: "cancelled",
              activeJobId: null,
              renderProgress: 0,
              renderStage: evt.reason || t(get().lang, "toastRenderCancelled"),
              isTransientRenderActive: false,
            });
            get().showToast(
              evt.reason || t(get().lang, "toastRenderCancelled"),
              "info"
            );
          },
          onConnectionError: (err) => {
            cleanupPreviewSse();
            set({
              renderStatus: "error",
              activeJobId: null,
              renderProgress: 0,
              renderStage: "",
              isTransientRenderActive: false,
              renderError: err,
            });
          },
        },
        lang
      );
    },

    renderStepPreview: async (stepId) => {
      const state = get();
      const payload = compileTransientStep(state, set, stepId, false);
      if (!payload) return;

      await state.startRender({
        ...payload,
        outputFormat: "mp4",
        transparent: false,
        qualityOverride: "draft",
        isTransientStepRender: true,
      });
    },

    renderStepStillFrame: async (stepId, transparent = false) => {
      const state = get();
      const payload = compileTransientStep(state, set, stepId, transparent);
      if (!payload) return;

      await state.startRender({
        ...payload,
        outputFormat: "png",
        transparent,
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
      if (state.exportingMedia) return;

      const transparent = opts?.transparent ?? true;
      const lang = state.lang;
      const doc = useSceneStore.getState().document;
      const latexAvailable = state.envReport
        ? state.envReport.readyForLatex
        : true;

      let codeToRender: string;
      let canonicalEffectiveCode: string;
      let requiresLatex: boolean;

      if (state.codeEditUnlocked && state.customCode !== null) {
        codeToRender = state.customCode;
        canonicalEffectiveCode = state.customCode;
        requiresLatex = /\b(MathTex|Tex)\s*\(/.test(codeToRender);
      } else {
        const compiled = compileScene(doc, {
          latexAvailable,
          omitBackgroundColor: transparent,
        });
        if (compiled.hasErrors) {
          state.showToast(t(lang, "toastFixErrorsFirst"), "error");
          return;
        }
        codeToRender = compiled.code;
        requiresLatex = compiled.requiresLatex;
        // Compute canonical effectiveCode so Step ③'s `lastExportedCode === effectiveCode`
        // check succeeds even when transparent export omitted background_color.
        canonicalEffectiveCode = transparent
          ? compileScene(doc, { latexAvailable, omitBackgroundColor: false }).code
          : compiled.code;
      }

      const label = formatExportLabel(format, transparent, lang);
      cancelOutstandingRenderJobs(state);

      const exportQuality: RenderQuality =
        format === "gif" && state.quality === "hd1080"
          ? "hd720"
          : format === "png" && state.quality === "draft"
            ? "preview"
            : state.quality;

      const nextCoach = advanceCoachOnRender(state.coachStage);

      set({
        exportingMedia: true,
        exportJobId: null,
        exportProgress: 5,
        renderStatus: "queued",
        activeJobId: null,
        renderProgress: 5,
        renderStage:
          lang === "zh"
            ? `正在提交 ${label} 导出任务...`
            : `Submitting ${label} export job...`,
        renderLogs: [],
        renderError: null,
        highlightedErrorLine: null,
        lastRenderQuality: exportQuality,
        isTransientRenderActive: false,
        coachStage: nextCoach,
      });
      state.showToast(t(lang, "toastExportStarted", { label }), "info");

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
          exportJobId: null,
          exportProgress: 0,
          renderStatus: "error",
          activeJobId: null,
          renderProgress: 0,
          renderStage: "",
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
          exportJobId: null,
          exportProgress: 100,
          activeJobId: null,
          videoUrl: result.data.videoUrl,
          lastOutputFormat: format,
          lastRenderTransparent: transparent,
          lastRenderQuality: exportQuality,
          lastExportedCode: canonicalEffectiveCode,
          renderStatus: "done",
          renderProgress: 100,
          renderStage:
            lang === "zh"
              ? "命中本地缓存，极速就绪"
              : "Cache hit — instant export ready",
          lastRenderCacheHit: true,
          lastRenderDurationMs: result.data.durationMs ?? 0,
          renderError: null,
          highlightedErrorLine: null,
          stageView: nextView,
        });
        triggerMediaDownload(result.data.videoUrl, filename);
        get().showToast(t(lang, "toastExportReadyCache", { label }), "success");
        return;
      }

      const jobId = result.data.jobId;
      set({
        activeJobId: jobId,
        exportJobId: jobId,
        renderStatus: "running",
        renderProgress: 12,
        exportProgress: 12,
        renderStage:
          lang === "zh"
            ? `正在生成 ${label}...`
            : `Generating ${label}...`,
      });

      exportUnsubscribeSse = subscribeRenderEvents(
        jobId,
        {
          onStatus: (evt) => {
            if (get().exportJobId !== evt.jobId) return;
            const pct = Math.max(5, Math.min(99, evt.progress));
            set({
              renderStatus: evt.status === "queued" ? "queued" : "running",
              renderProgress: pct,
              exportProgress: pct,
              renderStage:
                evt.stage ||
                (lang === "zh"
                  ? `正在生成 ${label}...`
                  : `Generating ${label}...`),
            });
          },
          onLog: (evt) => {
            if (get().exportJobId !== evt.jobId) return;
            set((prev) => ({
              renderLogs: appendLogLine(prev.renderLogs, evt.line),
            }));
          },
          onDone: (evt) => {
            if (get().exportJobId !== evt.jobId) return;
            cleanupExportSse();
            const nextView =
              get().stageView === "canvas" ? "video" : get().stageView;
            set({
              exportingMedia: false,
              exportJobId: null,
              exportProgress: 100,
              activeJobId: null,
              videoUrl: evt.videoUrl,
              lastOutputFormat: evt.outputFormat ?? format,
              lastRenderTransparent: Boolean(evt.transparent ?? transparent),
              lastRenderQuality: exportQuality,
              lastExportedCode: canonicalEffectiveCode,
              renderStatus: "done",
              renderProgress: 100,
              renderStage: lang === "zh" ? "导出完成" : "Export complete",
              lastRenderCacheHit: evt.cacheHit,
              lastRenderDurationMs: evt.durationMs,
              renderError: null,
              highlightedErrorLine: null,
              stageView: nextView,
            });
            triggerMediaDownload(evt.videoUrl, filename);
            const sec = (evt.durationMs / 1000).toFixed(1);
            get().showToast(
              t(get().lang, "toastExportDone", { label, sec }),
              "success"
            );
          },
          onError: (evt) => {
            if (get().exportJobId !== evt.jobId) return;
            cleanupExportSse();
            set({
              exportingMedia: false,
              exportJobId: null,
              exportProgress: 0,
              activeJobId: null,
              renderStatus: "error",
              renderProgress: 0,
              renderStage: "",
              renderError: evt.error,
              highlightedErrorLine: evt.error.lineNumber,
            });
            get().showToast(
              t(get().lang, "toastExportFailed", { label, title: evt.error.title }),
              "error"
            );
          },
          onCancelled: (evt) => {
            if (get().exportJobId !== evt.jobId) return;
            cleanupExportSse();
            set({
              exportingMedia: false,
              exportJobId: null,
              exportProgress: 0,
              activeJobId: null,
              renderStatus: "cancelled",
              renderProgress: 0,
              renderStage: evt.reason || t(get().lang, "toastRenderCancelled"),
            });
            get().showToast(
              evt.reason || t(get().lang, "toastRenderCancelled"),
              "info"
            );
          },
          onConnectionError: (err) => {
            cleanupExportSse();
            set({
              exportingMedia: false,
              exportJobId: null,
              exportProgress: 0,
              activeJobId: null,
              renderStatus: "error",
              renderProgress: 0,
              renderStage: "",
              renderError: err,
            });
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
      const { activeJobId, exportJobId, lang } = get();
      cleanupRenderStreams();
      const jobsToCancel = new Set<string>();
      if (activeJobId) jobsToCancel.add(activeJobId);
      if (exportJobId) jobsToCancel.add(exportJobId);

      set({
        renderStatus: "cancelled",
        activeJobId: null,
        exportJobId: null,
        renderProgress: 0,
        exportProgress: 0,
        exportingMedia: false,
        isTransientRenderActive: false,
        renderStage: lang === "zh" ? "正在取消..." : "Cancelling...",
      });

      for (const jobId of jobsToCancel) {
        await cancelRender(jobId, lang);
      }

      set({ renderStage: lang === "zh" ? "已取消" : "Cancelled" });
      get().showToast(t(lang, "toastRenderCancelled"), "info");
    },
  };
}
