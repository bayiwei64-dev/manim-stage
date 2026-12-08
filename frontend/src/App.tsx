import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
} from "lucide-react";
import { compileScene, type RenderQuality } from "./core";
import { getLocalizedDiagnostic, useI18n } from "./i18n";
import { useAutosave } from "./hooks/useAutosave";
import { useBreakpoint } from "./hooks/useBreakpoint";
import { useFlowStep } from "./hooks/useFlowStep";
import { useGlobalShortcuts } from "./hooks/useGlobalShortcuts";
import { useSceneStore } from "./store/useSceneStore";
import { useWorkbenchStore } from "./store/useWorkbenchStore";
import { initDesktopBackend, isDesktopApp } from "./services/api";
import { AppShell } from "./components/Shell/AppShell";
import { DesktopSplash } from "./components/Shell/DesktopSplash";
import { TopBar } from "./components/TopBar/TopBar";
import { StepBar } from "./components/StepBar/StepBar";
import { IconRail } from "./components/Rail/IconRail";
import { DrawerHost } from "./components/Drawer/DrawerHost";
import { AllBlocksPanel } from "./components/Drawer/AllBlocksPanel";
import { CenterStage } from "./components/Stage/CenterStage";
import { Storyboard } from "./components/Storyboard/Storyboard";
import { CodeDrawer } from "./components/Code/CodeDrawer";
import { LogDrawer } from "./components/Logs/LogDrawer";
import { SceneSettingsModal } from "./components/Modals/SceneSettingsModal";
import { EnvDoctorModal } from "./components/Modals/EnvDoctorModal";
import { TemplateGalleryModal } from "./components/Modals/TemplateGalleryModal";
import { ProjectsModal } from "./components/Modals/ProjectsModal";
import { ShortcutsModal } from "./components/Modals/ShortcutsModal";
import { PlaygroundModal } from "./components/Modals/PlaygroundModal";

const MIN_STORYBOARD_HEIGHT = 132;
const MAX_STORYBOARD_HEIGHT = 360;

export const App: React.FC = () => {
  const { lang, t } = useI18n();
  const bp = useBreakpoint();

  const document = useSceneStore((s) => s.document);

  const isPlayground = useWorkbenchStore((s) => s.isPlayground);
  const isBuildPlayground = useWorkbenchStore((s) => s.isBuildPlayground);
  const isDesktopMode = !isBuildPlayground && isDesktopApp();
  const [desktopPhase, setDesktopPhase] = useState<
    "booting" | "ready" | "error"
  >(isDesktopMode ? "booting" : "ready");
  const [desktopError, setDesktopError] = useState<string | null>(null);
  const [desktopStatusKey, setDesktopStatusKey] = useState<
    "starting" | "connecting" | "ready"
  >("starting");
  const [desktopBootAttempt, setDesktopBootAttempt] = useState(0);

  const activeStep = useWorkbenchStore((s) => s.activeStep);
  const setActiveStep = useWorkbenchStore((s) => s.setActiveStep);
  const preferredExport = useWorkbenchStore((s) => s.preferredExport);

  const codeEditUnlocked = useWorkbenchStore((s) => s.codeEditUnlocked);
  const customCode = useWorkbenchStore((s) => s.customCode);
  const envReport = useWorkbenchStore((s) => s.envReport);
  const autoRender = useWorkbenchStore((s) => s.autoRender);
  const renderStatus = useWorkbenchStore((s) => s.renderStatus);
  const exportingMedia = useWorkbenchStore((s) => s.exportingMedia);
  const lastRenderedCode = useWorkbenchStore((s) => s.lastRenderedCode);

  const checkEnv = useWorkbenchStore((s) => s.checkEnv);
  const startRender = useWorkbenchStore((s) => s.startRender);
  const exportTransparentMedia = useWorkbenchStore(
    (s) => s.exportTransparentMedia
  );
  const selectObject = useWorkbenchStore((s) => s.selectObject);
  const selectAction = useWorkbenchStore((s) => s.selectAction);
  const selectStep = useWorkbenchStore((s) => s.selectStep);
  const setPlaygroundModalOpen = useWorkbenchStore(
    (s) => s.setPlaygroundModalOpen
  );
  const toast = useWorkbenchStore((s) => s.toast);
  const dismissToast = useWorkbenchStore((s) => s.dismissToast);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const compiled = useMemo(
    () =>
      compileScene(document, {
        latexAvailable: envReport ? envReport.readyForLatex : true,
      }),
    [document, envReport]
  );

  const effectiveCode =
    codeEditUnlocked && customCode !== null ? customCode : compiled.code;

  const isRendering =
    renderStatus === "queued" || renderStatus === "running" || exportingMedia;

  // Guided 3-step auto-advance & coach progression
  const flow = useFlowStep(effectiveCode);

  // Debounced 1500ms autosave for active local project
  const { saveNow, retrySave } = useAutosave();

  // Storyboard height: step-aware default with manual drag override (132-360px)
  const defaultStoryboardHeight =
    activeStep === 2
      ? bp.metrics.storyboardExpandedHeight
      : bp.metrics.storyboardCompactHeight;
  const [customStoryboardHeight, setCustomStoryboardHeight] = useState<
    number | null
  >(null);
  const [isResizingStoryboard, setIsResizingStoryboard] = useState(false);

  // Reset manual storyboard override when switching step so Step ② expands smoothly
  useEffect(() => {
    setCustomStoryboardHeight(null);
  }, [activeStep]);

  const storyboardHeight = customStoryboardHeight ?? defaultStoryboardHeight;

  const handleStoryboardResizeStart = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      setIsResizingStoryboard(true);
      const startY = e.clientY;
      const startH = storyboardHeight;

      const onMove = (ev: PointerEvent) => {
        const next = Math.max(
          MIN_STORYBOARD_HEIGHT,
          Math.min(MAX_STORYBOARD_HEIGHT, startH - (ev.clientY - startY))
        );
        setCustomStoryboardHeight(next);
      };

      const onUp = () => {
        setIsResizingStoryboard(false);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [storyboardHeight]
  );

  const handleStoryboardHeightReset = useCallback(() => {
    setCustomStoryboardHeight(null);
  }, []);

  // Tauri v2 desktop backend discovery & readiness gate (never runs in web/CLI/Playground)
  useEffect(() => {
    if (!isDesktopMode) return;
    let cancelled = false;
    setDesktopPhase("booting");
    setDesktopError(null);
    setDesktopStatusKey("starting");

    void initDesktopBackend({
      timeoutMs: 30_000,
      pollIntervalMs: 250,
      onProgress: (info) => {
        if (cancelled) return;
        if (info.baseUrl) {
          setDesktopStatusKey("connecting");
        }
      },
    }).then((info) => {
      if (cancelled) return;
      if (info.ready && !info.error) {
        setDesktopStatusKey("ready");
        setDesktopPhase("ready");
      } else {
        setDesktopError(info.error || "Unknown startup error");
        setDesktopPhase("error");
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isDesktopMode, desktopBootAttempt]);

  // Startup initialization
  useEffect(() => {
    if (desktopPhase !== "ready") return;
    void checkEnv({ autoOpenOnMissing: true });
    const initialObjects = useSceneStore.getState().document.objects;
    if (initialObjects.length > 0) {
      selectObject(initialObjects[0].id);
    }
  }, [desktopPhase, checkEnv, selectObject]);

  // Unified guarded render / export trigger
  const handleTriggerRender = useCallback(
    (opts?: { qualityOverride?: RenderQuality }) => {
      if (isPlayground) {
        setPlaygroundModalOpen(true);
        return;
      }

      if (!codeEditUnlocked && compiled.hasErrors) {
        const firstErr = compiled.diagnostics.find(
          (d) => d.severity === "error"
        );
        if (firstErr) {
          if (firstErr.actionId && firstErr.stepId) {
            selectAction(firstErr.stepId, firstErr.actionId);
          } else if (firstErr.nodeId) {
            selectObject(firstErr.nodeId);
          } else if (firstErr.stepId) {
            selectStep(firstErr.stepId);
          }
          showToast(
            t("toastCompileError", {
              message: getLocalizedDiagnostic(firstErr, lang),
            }),
            "error"
          );
        } else {
          showToast(t("toastFixErrorsFirst"), "error");
        }
        return;
      }

      const requiresLatex = codeEditUnlocked
        ? /\b(MathTex|Tex)\s*\(/.test(effectiveCode)
        : compiled.requiresLatex;

      // Draft preview override (PlayerBar ▶ / Auto-preview) or standard MP4 render
      if (opts?.qualityOverride || preferredExport === "mp4") {
        void startRender({
          code: effectiveCode,
          sceneClassName: document.settings.sceneClassName,
          aspectRatio: document.settings.aspectRatio,
          outputFormat: "mp4",
          transparent: false,
          requiresLatex,
          qualityOverride: opts?.qualityOverride,
        });
        return;
      }

      // Non-MP4 preferredExport routes through exportTransparentMedia with explicit transparent flag
      if (preferredExport === "gif") {
        void exportTransparentMedia("gif", { transparent: false });
      } else if (preferredExport === "webm_t") {
        void exportTransparentMedia("webm", { transparent: true });
      } else if (preferredExport === "gif_t") {
        void exportTransparentMedia("gif", { transparent: true });
      } else if (preferredExport === "png_t") {
        void exportTransparentMedia("png", { transparent: true });
      }
    },
    [
      isPlayground,
      setPlaygroundModalOpen,
      codeEditUnlocked,
      compiled.hasErrors,
      compiled.diagnostics,
      compiled.requiresLatex,
      effectiveCode,
      preferredExport,
      document.settings.sceneClassName,
      document.settings.aspectRatio,
      selectAction,
      selectObject,
      selectStep,
      showToast,
      startRender,
      exportTransparentMedia,
      lang,
      t,
    ]
  );

  // Debounced Auto-Render (1200ms, disabled in Playground mode)
  const lastAutoTriggeredCodeRef = useRef<string | null>(null);
  useEffect(() => {
    if (!autoRender || isPlayground) {
      lastAutoTriggeredCodeRef.current = null;
      return;
    }
    if (isRendering) return;
    if (!codeEditUnlocked && compiled.hasErrors) return;
    if (effectiveCode === lastRenderedCode) return;
    if (effectiveCode === lastAutoTriggeredCodeRef.current) return;

    const timer = setTimeout(() => {
      lastAutoTriggeredCodeRef.current = effectiveCode;
      handleTriggerRender({ qualityOverride: "draft" });
    }, 1200);

    return () => clearTimeout(timer);
  }, [
    autoRender,
    isPlayground,
    effectiveCode,
    lastRenderedCode,
    isRendering,
    codeEditUnlocked,
    compiled.hasErrors,
    handleTriggerRender,
  ]);

  useGlobalShortcuts({
    onTriggerRender: handleTriggerRender,
    onSaveNow: saveNow,
  });

  if (isDesktopMode && desktopPhase !== "ready") {
    const splashStatus =
      desktopStatusKey === "connecting"
        ? t("desktopSplashConnecting")
        : desktopStatusKey === "ready"
          ? t("desktopSplashReady")
          : t("desktopSplashStarting");
    return (
      <DesktopSplash
        phase={desktopPhase}
        statusMessage={splashStatus}
        error={desktopError}
        onRetry={() => setDesktopBootAttempt((n) => n + 1)}
      />
    );
  }

  return (
    <>
      <AppShell
        topBar={
          <TopBar
            effectiveCode={effectiveCode}
            onSaveNow={() => saveNow()}
            onRetrySave={() => retrySave()}
            onTriggerRender={() => {
              setActiveStep(3, "auto");
              handleTriggerRender();
            }}
          />
        }
        stepBar={
          <StepBar
            compiled={compiled}
            effectiveCode={effectiveCode}
            step1Done={flow.step1Done}
            step2Done={flow.step2Done}
            step3Done={flow.step3Done}
            nudgeStep2={flow.nudgeStep2}
            onTriggerRender={handleTriggerRender}
          />
        }
        rail={<IconRail />}
        drawer={
          <DrawerHost
            compiled={compiled}
            effectiveCode={effectiveCode}
            onTriggerRender={handleTriggerRender}
          />
        }
        expandedDrawer={<AllBlocksPanel />}
        stage={
          <CenterStage
            compiled={compiled}
            effectiveCode={effectiveCode}
            onTriggerRender={handleTriggerRender}
          />
        }
        storyboard={
          <Storyboard
            compiled={compiled}
            height={storyboardHeight}
            onTriggerRender={handleTriggerRender}
          />
        }
        mainOverlays={
          <>
            <CodeDrawer compiled={compiled} effectiveCode={effectiveCode} />
            <LogDrawer />
          </>
        }
        storyboardHeight={storyboardHeight}
        onStoryboardResizeStart={handleStoryboardResizeStart}
        onStoryboardHeightReset={handleStoryboardHeightReset}
        isResizingStoryboard={isResizingStoryboard}
      />

      {/* Warm-Light Modals */}
      <SceneSettingsModal />
      <EnvDoctorModal />
      <TemplateGalleryModal />
      <ProjectsModal />
      <ShortcutsModal />
      <PlaygroundModal effectiveCode={effectiveCode} />

      {/* Warm-Light Bottom-Center Toast with optional Undo action */}
      {toast ? (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-toast pointer-events-none px-4">
          <div
            role={toast.tone === "error" ? "alert" : "status"}
            aria-live={toast.tone === "error" ? "assertive" : "polite"}
            className="pointer-events-auto flex items-center gap-2.5 pl-3.5 pr-2.5 py-2 rounded-[16px] bg-ms-surface border border-ms-line shadow-ms-3 text-[13.5px] font-semibold text-ms-ink animate-ms-pop max-w-[90vw]"
          >
            {toast.tone === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-mint-700 shrink-0" />
            ) : toast.tone === "warning" ? (
              <AlertTriangle className="w-4 h-4 text-sun-800 shrink-0" />
            ) : toast.tone === "error" ? (
              <XCircle className="w-4 h-4 text-rose2-700 shrink-0" />
            ) : (
              <Info className="w-4 h-4 text-sky2-700 shrink-0" />
            )}

            <span className="leading-snug">{toast.message}</span>

            {toast.action ? (
              <button
                type="button"
                onClick={() => {
                  toast.action?.onClick();
                  dismissToast();
                }}
                className="ml-1 h-7 px-3 rounded-full bg-primary-50 hover:bg-[#E4DCFF] text-primary-700 text-[12.5px] font-bold transition-colors shrink-0"
              >
                {toast.action.label}
              </button>
            ) : null}

            <button
              type="button"
              onClick={dismissToast}
              aria-label={t("closeBtn")}
              className="p-1 rounded-full text-ms-faint hover:text-ms-ink hover:bg-ms-sunken transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
};

export default App;
