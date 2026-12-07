import React, { useCallback, useEffect, useMemo } from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { compileScene } from "./core";
import { useSceneStore } from "./store/useSceneStore";
import { useWorkbenchStore } from "./store/useWorkbenchStore";
import { TopBar } from "./components/TopBar/TopBar";
import { LeftSidebar } from "./components/Sidebar/LeftSidebar";
import { CenterStage } from "./components/Stage/CenterStage";
import { RightInspector } from "./components/Inspector/RightInspector";
import { TimelinePanel } from "./components/Timeline/TimelinePanel";
import { EnvDoctorModal } from "./components/Modals/EnvDoctorModal";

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

  const {
    codeEditUnlocked,
    customCode,
    envReport,
    checkEnv,
    startRender,
    selectObject,
    selectAction,
    selectStep,
    toast,
    dismissToast,
    showToast,
  } = useWorkbenchStore();

  // Compile SceneDocument -> deterministic Manim CE Python + out-of-band sourceMap + diagnostics
  const compiled = useMemo(
    () =>
      compileScene(document, {
        latexAvailable: envReport ? envReport.readyForLatex : true,
      }),
    [document, envReport]
  );

  const effectiveCode =
    codeEditUnlocked && customCode !== null ? customCode : compiled.code;

  // Startup initialization: run Env Doctor check + select first object for immediate discoverability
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
      requiresLatex,
    });
  }, [
    codeEditUnlocked,
    compiled.hasErrors,
    compiled.diagnostics,
    compiled.requiresLatex,
    effectiveCode,
    document.settings.sceneClassName,
    selectAction,
    selectObject,
    selectStep,
    showToast,
    startRender,
  ]);

  // Global keyboard shortcuts: Ctrl+Enter (Render), Ctrl+Z (Undo), Ctrl+Shift+Z / Ctrl+Y (Redo)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;

      if (e.key === "Enter") {
        e.preventDefault();
        handleTriggerRender();
        return;
      }

      if (isEditableElement(e.target)) return;

      const keyLower = e.key.toLowerCase();
      if (keyLower === "z" && !e.shiftKey) {
        e.preventDefault();
        useSceneStore.temporal.getState().undo();
      } else if ((keyLower === "z" && e.shiftKey) || keyLower === "y") {
        e.preventDefault();
        useSceneStore.temporal.getState().redo();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleTriggerRender]);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0B1120] text-slate-100">
      {/* Top Bar */}
      <TopBar
        compiled={compiled}
        effectiveCode={effectiveCode}
        onTriggerRender={handleTriggerRender}
      />

      {/* Main 4-Pane Workbench */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Pane: Block Library + Scene Outliner */}
        <LeftSidebar compiled={compiled} />

        {/* Center Column: Stage (Video / CodeMirror) + Bottom Timeline */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          <CenterStage
            compiled={compiled}
            effectiveCode={effectiveCode}
            onTriggerRender={handleTriggerRender}
          />
          <TimelinePanel compiled={compiled} />
        </main>

        {/* Right Pane: Context-Sensitive Inspector */}
        <RightInspector compiled={compiled} />
      </div>

      {/* Env Doctor Modal */}
      <EnvDoctorModal />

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
