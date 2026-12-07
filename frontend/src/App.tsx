import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Lightbulb,
  X,
  XCircle,
} from "lucide-react";
import { compileScene } from "./core";
import { useSceneStore } from "./store/useSceneStore";
import { useWorkbenchStore } from "./store/useWorkbenchStore";
import { TopBar } from "./components/TopBar/TopBar";
import { LeftSidebar } from "./components/Sidebar/LeftSidebar";
import { CenterStage } from "./components/Stage/CenterStage";
import { RightInspector } from "./components/Inspector/RightInspector";
import { TimelinePanel } from "./components/Timeline/TimelinePanel";
import { EnvDoctorModal } from "./components/Modals/EnvDoctorModal";
import { TemplateGalleryModal } from "./components/Modals/TemplateGalleryModal";
import { ProjectsModal } from "./components/Modals/ProjectsModal";
import { ShortcutsModal } from "./components/Modals/ShortcutsModal";

const DEFAULT_LEFT_WIDTH = 264;
const DEFAULT_RIGHT_WIDTH = 332;
const DEFAULT_TIMELINE_HEIGHT = 224;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  if (target.closest(".cm-editor")) return true;
  return false;
}

export const App: React.FC = () => {
  const document = useSceneStore((s) => s.document);
  const duplicateObject = useSceneStore((s) => s.duplicateObject);
  const deleteObject = useSceneStore((s) => s.deleteObject);

  const {
    selection,
    codeEditUnlocked,
    customCode,
    envReport,
    focusMode,
    autoRender,
    renderStatus,
    lastRenderedCode,
    onboardingDismissed,
    shortcutsModalOpen,
    checkEnv,
    startRender,
    exportGif,
    selectObject,
    selectAction,
    selectStep,
    selectSettings,
    setStageView,
    toggleFocusMode,
    setShortcutsModalOpen,
    setTemplateGalleryOpen,
    setProjectsModalOpen,
    setEnvModalOpen,
    dismissOnboarding,
    toast,
    dismissToast,
    showToast,
  } = useWorkbenchStore();

  // Resizable panel dimensions
  const [leftWidth, setLeftWidth] = useState(DEFAULT_LEFT_WIDTH);
  const [rightWidth, setRightWidth] = useState(DEFAULT_RIGHT_WIDTH);
  const [timelineHeight, setTimelineHeight] = useState(DEFAULT_TIMELINE_HEIGHT);
  const [activeResize, setActiveResize] = useState<
    "left" | "right" | "timeline" | null
  >(null);

  // Compile SceneDocument -> deterministic Manim CE Python + sourceMap + diagnostics
  const compiled = useMemo(
    () =>
      compileScene(document, {
        latexAvailable: envReport ? envReport.readyForLatex : true,
      }),
    [document, envReport]
  );

  const effectiveCode =
    codeEditUnlocked && customCode !== null ? customCode : compiled.code;

  const isRendering = renderStatus === "queued" || renderStatus === "running";

  // Startup initialization
  useEffect(() => {
    void checkEnv({ autoOpenOnMissing: true });
    const initialObjects = useSceneStore.getState().document.objects;
    if (initialObjects.length > 0) {
      selectObject(initialObjects[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTriggerRender = useCallback(() => {
    if (!codeEditUnlocked && compiled.hasErrors) {
      const firstErr = compiled.diagnostics.find((d) => d.severity === "error");
      if (firstErr) {
        if (firstErr.actionId && firstErr.stepId) {
          selectAction(firstErr.stepId, firstErr.actionId);
        } else if (firstErr.nodeId) {
          selectObject(firstErr.nodeId);
        } else if (firstErr.stepId) {
          selectStep(firstErr.stepId);
        }
        showToast(`无法渲染：${firstErr.message}`, "error");
      } else {
        showToast("当前场景存在配置错误，请先修正右侧面板红字提示", "error");
      }
      return;
    }

    const requiresLatex = codeEditUnlocked
      ? /\b(MathTex|Tex)\s*\(/.test(effectiveCode)
      : compiled.requiresLatex;

    void startRender({
      code: effectiveCode,
      sceneClassName: document.settings.sceneClassName,
      aspectRatio: document.settings.aspectRatio,
      outputFormat: "mp4",
      requiresLatex,
    });
  }, [
    codeEditUnlocked,
    compiled.hasErrors,
    compiled.diagnostics,
    compiled.requiresLatex,
    effectiveCode,
    document.settings.sceneClassName,
    document.settings.aspectRatio,
    selectAction,
    selectObject,
    selectStep,
    showToast,
    startRender,
  ]);

  const handleExportGif = useCallback(() => {
    if (!codeEditUnlocked && compiled.hasErrors) {
      showToast("场景存在配置错误，请先修正后再导出 GIF", "error");
      return;
    }
    const requiresLatex = codeEditUnlocked
      ? /\b(MathTex|Tex)\s*\(/.test(effectiveCode)
      : compiled.requiresLatex;
    const safeName = (
      document.meta.title ||
      document.settings.sceneClassName ||
      "animation"
    )
      .replace(/[\\/:*?"<>|]/g, "_")
      .trim();

    void exportGif({
      code: effectiveCode,
      sceneClassName: document.settings.sceneClassName,
      aspectRatio: document.settings.aspectRatio,
      requiresLatex,
      filename: `${safeName || "animation"}.gif`,
    });
  }, [
    codeEditUnlocked,
    compiled.hasErrors,
    compiled.requiresLatex,
    effectiveCode,
    document.meta.title,
    document.settings.sceneClassName,
    document.settings.aspectRatio,
    exportGif,
    showToast,
  ]);

  // Debounced Auto-Render (1200ms) when autoRender is ON and code changes cleanly
  const lastAutoTriggeredCodeRef = useRef<string | null>(null);
  useEffect(() => {
    if (!autoRender) {
      lastAutoTriggeredCodeRef.current = null;
      return;
    }
    if (isRendering) return;
    if (!codeEditUnlocked && compiled.hasErrors) return;
    if (effectiveCode === lastRenderedCode) return;
    if (effectiveCode === lastAutoTriggeredCodeRef.current) return;

    const timer = setTimeout(() => {
      lastAutoTriggeredCodeRef.current = effectiveCode;
      handleTriggerRender();
    }, 1200);

    return () => clearTimeout(timer);
  }, [
    autoRender,
    effectiveCode,
    lastRenderedCode,
    isRendering,
    codeEditUnlocked,
    compiled.hasErrors,
    handleTriggerRender,
  ]);

  // Drag resize handlers
  const beginResize = useCallback(
    (which: "left" | "right" | "timeline") => (e: React.PointerEvent) => {
      e.preventDefault();
      setActiveResize(which);
      const startX = e.clientX;
      const startY = e.clientY;
      const startLeft = leftWidth;
      const startRight = rightWidth;
      const startTimeline = timelineHeight;

      const onMove = (ev: PointerEvent) => {
        if (which === "left") {
          const next = Math.max(220, Math.min(360, startLeft + (ev.clientX - startX)));
          setLeftWidth(next);
        } else if (which === "right") {
          const next = Math.max(280, Math.min(440, startRight - (ev.clientX - startX)));
          setRightWidth(next);
        } else {
          const next = Math.max(170, Math.min(340, startTimeline - (ev.clientY - startY)));
          setTimelineHeight(next);
        }
      };

      const onUp = () => {
        setActiveResize(null);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [leftWidth, rightWidth, timelineHeight]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.key === "Enter") {
        e.preventDefault();
        handleTriggerRender();
        return;
      }

      if (e.key === "Escape") {
        setShortcutsModalOpen(false);
        setTemplateGalleryOpen(false);
        setProjectsModalOpen(false);
        setEnvModalOpen(false);
        return;
      }

      if (isEditableElement(e.target)) return;

      const keyLower = e.key.toLowerCase();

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
          const copyId = duplicateObject(selection.objectId);
          if (copyId) {
            selectObject(copyId);
            showToast("已复制选中对象 (Ctrl+D)", "info");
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
            showToast(`已删除对象「${target.name}」`, "info");
          }
        }
        return;
      }

      if (e.key === "1") {
        setStageView("canvas");
      } else if (e.key === "2") {
        setStageView("video");
      } else if (e.key === "3") {
        setStageView("split");
      } else if (e.key === "4") {
        setStageView("code");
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
    selection,
    duplicateObject,
    deleteObject,
    selectObject,
    selectSettings,
    setStageView,
    toggleFocusMode,
    shortcutsModalOpen,
    setShortcutsModalOpen,
    setTemplateGalleryOpen,
    setProjectsModalOpen,
    setEnvModalOpen,
    showToast,
  ]);

  return (
    <div
      className={`h-screen w-screen overflow-hidden flex flex-col bg-[#0B1120] text-slate-100 ${
        activeResize === "timeline"
          ? "cursor-row-resize select-none"
          : activeResize
          ? "cursor-col-resize select-none"
          : ""
      }`}
    >
      {/* Top Bar */}
      <TopBar
        compiled={compiled}
        effectiveCode={effectiveCode}
        onTriggerRender={handleTriggerRender}
        onExportGif={handleExportGif}
      />

      {/* Subtle Dismissible Beginner Quick-Guide Banner */}
      {!onboardingDismissed && !focusMode && (
        <div className="shrink-0 bg-gradient-to-r from-[#111E36] via-[#152544] to-[#111E36] border-b border-sky-400/20 px-4 py-1.5 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-slate-200 min-w-0">
            <Lightbulb className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="truncate">
              <strong className="text-sky-300">新手 3 步上手：</strong>
              直接拖拽画布调位置 → 选中公式点「✨ 推导下一步」→ 按{" "}
              <kbd className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-slate-800 border border-slate-600 text-sky-200">
                Ctrl+Enter
              </kbd>{" "}
              渲染视频
            </span>
          </div>
          <button
            type="button"
            onClick={dismissOnboarding}
            className="shrink-0 px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border border-sky-400/30 transition-colors"
          >
            我知道了
          </button>
        </div>
      )}

      {/* Main Resizable 4-Pane Workbench */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Pane: Block Library + Scene Outliner */}
        {!focusMode && (
          <>
            <LeftSidebar compiled={compiled} width={leftWidth} />
            <div
              role="separator"
              aria-orientation="vertical"
              onPointerDown={beginResize("left")}
              onDoubleClick={() => setLeftWidth(DEFAULT_LEFT_WIDTH)}
              title="拖拽调整左侧栏宽度（双击恢复默认）"
              className={`studio-resizer-x ${
                activeResize === "left" ? "studio-resizer-active" : ""
              }`}
            />
          </>
        )}

        {/* Center Column: Stage + Resizable Bottom Timeline */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          <CenterStage
            compiled={compiled}
            effectiveCode={effectiveCode}
            onTriggerRender={handleTriggerRender}
          />

          <div
            role="separator"
            aria-orientation="horizontal"
            onPointerDown={beginResize("timeline")}
            onDoubleClick={() => setTimelineHeight(DEFAULT_TIMELINE_HEIGHT)}
            title="拖拽调整底部时间轴高度（双击恢复默认）"
            className={`studio-resizer-y ${
              activeResize === "timeline" ? "studio-resizer-active" : ""
            }`}
          />

          <div
            style={{ height: `${timelineHeight}px` }}
            className="shrink-0 min-h-0 overflow-hidden"
          >
            <TimelinePanel compiled={compiled} height={timelineHeight} />
          </div>
        </main>

        {/* Right Pane: Context-Sensitive Inspector */}
        {!focusMode && (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              onPointerDown={beginResize("right")}
              onDoubleClick={() => setRightWidth(DEFAULT_RIGHT_WIDTH)}
              title="拖拽调整属性面板宽度（双击恢复默认）"
              className={`studio-resizer-x ${
                activeResize === "right" ? "studio-resizer-active" : ""
              }`}
            />
            <RightInspector compiled={compiled} width={rightWidth} />
          </>
        )}
      </div>

      {/* Studio Modals */}
      <EnvDoctorModal />
      <TemplateGalleryModal />
      <ProjectsModal />
      <ShortcutsModal />

      {/* Non-intrusive Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm">
          <div
            className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border shadow-2xl backdrop-blur-md text-xs font-medium ${
              toast.tone === "success"
                ? "bg-[#0F2420]/95 border-emerald-500/40 text-emerald-100"
                : toast.tone === "warning"
                ? "bg-[#261D0D]/95 border-amber-500/40 text-amber-100"
                : toast.tone === "error"
                ? "bg-[#261019]/95 border-rose-500/45 text-rose-100"
                : "bg-[#131C31]/95 border-sky-400/35 text-slate-100"
            }`}
          >
            {toast.tone === "success" && (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            {toast.tone === "warning" && (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            {toast.tone === "error" && (
              <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            {toast.tone === "info" && (
              <Info className="w-4 h-4 text-sky-400 shrink-0" />
            )}
            <span className="leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={dismissToast}
              className="ml-1 text-slate-400 hover:text-white shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
