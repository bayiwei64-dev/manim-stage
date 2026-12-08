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

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  if (target.closest(".cm-editor")) return true;
  return false;
}

export const App: React.FC = () => {
  const { lang, t } = useI18n();
  const bp = useBreakpoint();

  const document = useSceneStore((s) => s.document);
  const duplicateObject = useSceneStore((s) => s.duplicateObject);
  const deleteObject = useSceneStore((s) => s.deleteObject);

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
  const toggleDrawerCollapsed = useWorkbenchStore(
    (s) => s.toggleDrawerCollapsed
  );
  const allBlocksOpen = useWorkbenchStore((s) => s.allBlocksOpen);
  const setAllBlocksOpen = useWorkbenchStore((s) => s.setAllBlocksOpen);
  const codeDrawerOpen = useWorkbenchStore((s) => s.codeDrawerOpen);
  const setCodeDrawerOpen = useWorkbenchStore((s) => s.setCodeDrawerOpen);
  const toggleCodeDrawer = useWorkbenchStore((s) => s.toggleCodeDrawer);
  const showLogDrawer = useWorkbenchStore((s) => s.showLogDrawer);
  const setShowLogDrawer = useWorkbenchStore((s) => s.setShowLogDrawer);
  const sceneSettingsOpen = useWorkbenchStore((s) => s.sceneSettingsOpen);
  const setSceneSettingsOpen = useWorkbenchStore((s) => s.setSceneSettingsOpen);
  const preferredExport = useWorkbenchStore((s) => s.preferredExport);

  const selection = useWorkbenchStore((s) => s.selection);
  const codeEditUnlocked = useWorkbenchStore((s) => s.codeEditUnlocked);
  const customCode = useWorkbenchStore((s) => s.customCode);
  const envReport = useWorkbenchStore((s) => s.envReport);
  const focusMode = useWorkbenchStore((s) => s.focusMode);
  const setFocusMode = useWorkbenchStore((s) => s.setFocusMode);
  const autoRender = useWorkbenchStore((s) => s.autoRender);
  const renderStatus = useWorkbenchStore((s) => s.renderStatus);
  const exportingMedia = useWorkbenchStore((s) => s.exportingMedia);
  const lastRenderedCode = useWorkbenchStore((s) => s.lastRenderedCode);

  const shortcutsModalOpen = useWorkbenchStore((s) => s.shortcutsModalOpen);
  const templateGalleryOpen = useWorkbenchStore((s) => s.templateGalleryOpen);
  const projectsModalOpen = useWorkbenchStore((s) => s.projectsModalOpen);
  const envModalOpen = useWorkbenchStore((s) => s.envModalOpen);
  const playgroundModalOpen = useWorkbenchStore((s) => s.playgroundModalOpen);

  const checkEnv = useWorkbenchStore((s) => s.checkEnv);
  const startRender = useWorkbenchStore((s) => s.startRender);
  const exportTransparentMedia = useWorkbenchStore(
    (s) => s.exportTransparentMedia
  );
  const selectObject = useWorkbenchStore((s) => s.selectObject);
  const selectAction = useWorkbenchStore((s) => s.selectAction);
  const selectStep = useWorkbenchStore((s) => s.selectStep);
  const selectSettings = useWorkbenchStore((s) => s.selectSettings);
  const setStageView = useWorkbenchStore((s) => s.setStageView);
  const toggleFocusMode = useWorkbenchStore((s) => s.toggleFocusMode);
  const setShortcutsModalOpen = useWorkbenchStore(
    (s) => s.setShortcutsModalOpen
  );
  const setTemplateGalleryOpen = useWorkbenchStore(
    (s) => s.setTemplateGalleryOpen
  );
  const setProjectsModalOpen = useWorkbenchStore((s) => s.setProjectsModalOpen);
  const setEnvModalOpen = useWorkbenchStore((s) => s.setEnvModalOpen);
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

  // Guided 3-step auto-advance & coach progression (§4.2 & §4.4)
  const flow = useFlowStep(effectiveCode);

  // Debounced 1500ms autosave for active local project (§5.2)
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

  // Startup initialization (§6 #53)
  useEffect(() => {
    if (desktopPhase !== "ready") return;
    void checkEnv({ autoOpenOnMissing: true });
    const initialObjects = useSceneStore.getState().document.objects;
    if (initialObjects.length > 0) {
      selectObject(initialObjects[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desktopPhase]);

  // Unified guarded render / export trigger (§5.5 & §5.24)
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

      // Non-MP4 preferredExport routes through exportTransparentMedia with EXPLICIT transparent flag (§5.5)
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

  // Global keyboard shortcuts (§5.24, §8.2, §9.2)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const keyLower = e.key.toLowerCase();

      // Ctrl+Enter works everywhere (including CodeMirror & inputs)
      if (mod && e.key === "Enter") {
        e.preventDefault();
        setActiveStep(3, "auto");
        handleTriggerRender();
        return;
      }

      // Ctrl+S works BEFORE isEditableElement check (§5.24)
      if (mod && keyLower === "s") {
        e.preventDefault();
        saveNow();
        return;
      }

      // Escape: close modals/drawers first; blur if inside an input (§5.24); else close card
      if (e.key === "Escape") {
        const hadModal =
          shortcutsModalOpen ||
          templateGalleryOpen ||
          projectsModalOpen ||
          envModalOpen ||
          playgroundModalOpen ||
          sceneSettingsOpen;

        if (hadModal) {
          setShortcutsModalOpen(false);
          setTemplateGalleryOpen(false);
          setProjectsModalOpen(false);
          setEnvModalOpen(false);
          setPlaygroundModalOpen(false);
          setSceneSettingsOpen(false);
          return;
        }
        if (allBlocksOpen) {
          setAllBlocksOpen(false);
          return;
        }
        if (codeDrawerOpen) {
          setCodeDrawerOpen(false);
          return;
        }
        if (showLogDrawer) {
          setShowLogDrawer(false);
          return;
        }
        if (focusMode) {
          setFocusMode(false);
          return;
        }
        if (isEditableElement(e.target)) {
          (e.target as HTMLElement).blur();
          return;
        }
        if (selection.kind !== "settings") {
          selectSettings();
        }
        return;
      }

      if (isEditableElement(e.target)) return;

      // Alt+1 / Alt+2 / Alt+3 matched via e.code for macOS compatibility (§5.24)
      if (e.altKey && !mod) {
        if (e.code === "Digit1") {
          e.preventDefault();
          setActiveStep(1, "user");
          return;
        }
        if (e.code === "Digit2") {
          e.preventDefault();
          setActiveStep(2, "user");
          return;
        }
        if (e.code === "Digit3") {
          e.preventDefault();
          setActiveStep(3, "user");
          return;
        }
      }

      if (mod && keyLower === "z" && !e.shiftKey) {
        e.preventDefault();
        useSceneStore.temporal.getState().undo();
        return;
      }
      if (mod && ((keyLower === "z" && e.shiftKey) || keyLower === "y")) {
        e.preventDefault();
        useSceneStore.temporal.getState().redo();
        return;
      }
      if (mod && keyLower === "d") {
        if (selection.kind === "object") {
          e.preventDefault();
          const copyId = duplicateObject(selection.objectId, lang);
          if (copyId) {
            selectObject(copyId);
            showToast(t("toastDuplicatedObject"), "info");
          }
        }
        return;
      }

      if (mod || e.altKey) return;

      if (e.key === "Delete" || e.key === "Backspace") {
        if (selection.kind === "object") {
          e.preventDefault();
          const objs = useSceneStore.getState().document.objects;
          const target = objs.find((o) => o.id === selection.objectId);
          if (target) {
            deleteObject(target.id);
            const remaining = objs.filter((o) => o.id !== target.id);
            if (remaining.length > 0) {
              selectObject(remaining[0].id);
            } else {
              selectSettings();
            }
            showToast(t("toastDeletedUndo", { name: target.name }), "info", {
              label: t("toastUndoAction"),
              onClick: () => useSceneStore.temporal.getState().undo(),
            });
          }
        }
        return;
      }

      if (e.key === "[") {
        e.preventDefault();
        toggleDrawerCollapsed();
      } else if (e.key === "1") {
        setStageView("canvas");
      } else if (e.key === "2") {
        setStageView("video");
      } else if (e.key === "3") {
        toggleCodeDrawer(false);
      } else if (e.key === "4") {
        toggleCodeDrawer(true);
      } else if (keyLower === "f") {
        toggleFocusMode();
      } else if (e.key === "?") {
        e.preventDefault();
        setShortcutsModalOpen(!shortcutsModalOpen);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleTriggerRender,
    saveNow,
    selection,
    duplicateObject,
    deleteObject,
    selectObject,
    selectSettings,
    setActiveStep,
    setStageView,
    toggleDrawerCollapsed,
    toggleCodeDrawer,
    toggleFocusMode,
    shortcutsModalOpen,
    templateGalleryOpen,
    projectsModalOpen,
    envModalOpen,
    playgroundModalOpen,
    sceneSettingsOpen,
    allBlocksOpen,
    codeDrawerOpen,
    showLogDrawer,
    focusMode,
    setShortcutsModalOpen,
    setTemplateGalleryOpen,
    setProjectsModalOpen,
    setEnvModalOpen,
    setPlaygroundModalOpen,
    setSceneSettingsOpen,
    setAllBlocksOpen,
    setCodeDrawerOpen,
    setShowLogDrawer,
    setFocusMode,
    showToast,
    lang,
    t,
  ]);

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

      {/* Warm-Light Bottom-Center Toast with optional Undo action (§5.22 & §8.3) */}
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
