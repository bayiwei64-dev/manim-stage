import React, { useEffect, useMemo, useRef } from "react";
import {
  ChevronDown,
  ChevronUp,
  Code2,
  Film,
  Grid2x2,
  Loader2,
  Play,
  Sparkles,
  Terminal,
  Zap,
} from "lucide-react";
import {
  findLinesByNodeId,
  findSourceNodeByLine,
  type CompileResult,
} from "../../core";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { downloadTextFile } from "../../services/api";
import { SchematicOverlay } from "./SchematicOverlay";
import { CodeViewer } from "./CodeViewer";
import { ErrorBanner } from "./ErrorBanner";

interface CenterStageProps {
  compiled: CompileResult;
  effectiveCode: string;
  onTriggerRender: () => void;
}

export const CenterStage: React.FC<CenterStageProps> = ({
  compiled,
  effectiveCode,
  onTriggerRender,
}) => {
  const document = useSceneStore((s) => s.document);

  const {
    selection,
    selectObject,
    selectAction,
    selectStep,
    selectSettings,
    stageMode,
    setStageMode,
    showSchematicOverlay,
    setShowSchematicOverlay,
    showLogDrawer,
    setShowLogDrawer,
    codeEditUnlocked,
    unlockCodeEdit,
    setCustomCode,
    restoreVisualSync,
    renderStatus,
    renderProgress,
    renderStage,
    renderLogs,
    videoUrl,
    lastRenderedCode,
    lastRenderDurationMs,
    lastRenderCacheHit,
    renderError,
    highlightedErrorLine,
    clearRenderError,
    setEnvModalOpen,
    showToast,
  } = useWorkbenchStore();

  const logsEndRef = useRef<HTMLDivElement | null>(null);
  const isRendering = renderStatus === "queued" || renderStatus === "running";
  const hasUnrenderedChanges =
    videoUrl !== null && lastRenderedCode !== null && lastRenderedCode !== effectiveCode;

  useEffect(() => {
    if (showLogDrawer && logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [renderLogs, showLogDrawer]);

  // Compute CodeMirror active line range from current selection via sourceMap
  const activeRange = useMemo(() => {
    if (codeEditUnlocked) return null;
    if (selection.kind === "object") {
      return findLinesByNodeId(compiled.sourceMap, selection.objectId) ?? null;
    }
    if (selection.kind === "action") {
      return (
        findLinesByNodeId(compiled.sourceMap, selection.actionId) ??
        findLinesByNodeId(compiled.sourceMap, selection.stepId) ??
        null
      );
    }
    if (selection.kind === "step") {
      return findLinesByNodeId(compiled.sourceMap, selection.stepId) ?? null;
    }
    return null;
  }, [compiled.sourceMap, selection, codeEditUnlocked]);

  const selectedObjectId =
    selection.kind === "object" ? selection.objectId : null;

  const errorSourceNode = useMemo(() => {
    if (!renderError || renderError.lineNumber === null || codeEditUnlocked) {
      return null;
    }
    return findSourceNodeByLine(compiled.sourceMap, renderError.lineNumber);
  }, [renderError, compiled.sourceMap, codeEditUnlocked]);

  const handleLocateError = () => {
    if (!renderError) return;
    if (errorSourceNode) {
      if (errorSourceNode.kind === "object") {
        selectObject(errorSourceNode.id);
      } else if (errorSourceNode.kind === "action" && errorSourceNode.stepId) {
        selectAction(errorSourceNode.stepId, errorSourceNode.id);
      } else if (errorSourceNode.kind === "step") {
        selectStep(errorSourceNode.id);
      } else if (errorSourceNode.kind === "settings") {
        selectSettings();
      }
    }
    if (renderError.lineNumber !== null) {
      setStageMode("code");
    }
  };

  const handleDownloadPy = () => {
    const safeName = (document.settings.sceneClassName || "scene").replace(
      /[^\w-]/g,
      "_"
    );
    downloadTextFile(`${safeName}.py`, effectiveCode, "text/x-python;charset=utf-8");
    showToast(`已导出 ${safeName}.py`, "success");
  };

  const aspectClass =
    document.settings.aspectRatio === "9:16"
      ? "aspect-[9/16] h-full max-w-full"
      : document.settings.aspectRatio === "1:1"
      ? "aspect-square h-full max-w-full"
      : "aspect-video w-full max-h-full";

  return (
    <section className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#0B1120] overflow-hidden">
      {/* Stage Header */}
      <div className="h-11 shrink-0 px-4 border-b border-slate-400/15 bg-[#0F172A]/85 flex items-center justify-between gap-3">
        {/* Segmented Switcher */}
        <div className="inline-flex items-center p-0.5 rounded-lg bg-[#0B1120] border border-slate-400/15">
          <button
            type="button"
            onClick={() => setStageMode("video")}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-all ${
              stageMode === "video"
                ? "bg-[#182235] text-sky-300 shadow-sm border border-sky-400/25"
                : "text-slate-400 hover:text-slate-200 border border-transparent"
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            视频预览
          </button>
          <button
            type="button"
            onClick={() => setStageMode("code")}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-all ${
              stageMode === "code"
                ? "bg-[#182235] text-sky-300 shadow-sm border border-sky-400/25"
                : "text-slate-400 hover:text-slate-200 border border-transparent"
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            实时 .py 源码
            {codeEditUnlocked && (
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
            )}
          </button>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          {stageMode === "video" && videoUrl && (
            <button
              type="button"
              onClick={() => setShowSchematicOverlay(!showSchematicOverlay)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                showSchematicOverlay
                  ? "bg-sky-500/15 text-sky-300 border-sky-400/35"
                  : "bg-[#131C31] text-slate-300 border-slate-400/15 hover:bg-[#182235]"
              }`}
              title="在视频上叠加 Manim 世界坐标与积木位置示意图"
            >
              <Grid2x2 className="w-3.5 h-3.5" />
              叠加坐标示意图
            </button>
          )}

          {lastRenderDurationMs !== null && renderStatus === "done" && (
            <span className="hidden lg:inline-flex items-center gap-1 text-[11px] text-slate-400 bg-[#131C31] border border-slate-400/15 px-2 py-1 rounded-lg">
              <Zap className="w-3 h-3 text-amber-400" />
              {lastRenderCacheHit
                ? "缓存命中"
                : `上次渲染 ${(lastRenderDurationMs / 1000).toFixed(1)}s`}
            </span>
          )}

          <button
            type="button"
            onClick={() => setShowLogDrawer(!showLogDrawer)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
              showLogDrawer
                ? "bg-slate-700/80 text-slate-100 border-slate-500/40"
                : "bg-[#131C31] text-slate-300 border-slate-400/15 hover:bg-[#182235]"
            }`}
          >
            <Terminal className="w-3.5 h-3.5 text-slate-400" />
            <span>渲染日志</span>
            {renderLogs.length > 0 && (
              <span className="text-[10px] font-mono bg-slate-800 px-1.5 rounded text-slate-400">
                {renderLogs.length}
              </span>
            )}
            {showLogDrawer ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronUp className="w-3 h-3" />
            )}
          </button>
        </div>
      </div>

      {/* Main Stage Body */}
      <div className="flex-1 min-h-0 flex flex-col p-3.5 gap-3 overflow-hidden relative">
        {/* Structured Friendly Error Card */}
        {renderError && (
          <div className="shrink-0">
            <ErrorBanner
              error={renderError}
              canLocateNode={errorSourceNode !== null}
              onLocate={handleLocateError}
              onOpenEnvDoctor={() => setEnvModalOpen(true)}
              onDismiss={clearRenderError}
            />
          </div>
        )}

        {/* Stage Content: Video Preview OR CodeMirror 6 */}
        <div className="flex-1 min-h-0 relative flex items-center justify-center overflow-hidden">
          {stageMode === "video" ? (
            <div className="w-full h-full flex items-center justify-center relative">
              {/* Unrendered edits banner pill */}
              {hasUnrenderedChanges && !isRendering && !renderError && (
                <button
                  type="button"
                  onClick={onTriggerRender}
                  className="absolute top-2.5 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#131C31]/95 hover:bg-[#182235] border border-amber-400/45 text-xs text-amber-200 shadow-lg backdrop-blur-md transition-all"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>参数已更新，点击「渲染预览」生成最新动画 (Ctrl+Enter)</span>
                </button>
              )}

              {/* Aspect-ratio stage frame */}
              <div
                className={`${aspectClass} relative rounded-2xl overflow-hidden border border-slate-400/20 shadow-2xl bg-[#070B14] flex items-center justify-center`}
              >
                {videoUrl ? (
                  <>
                    <video
                      key={videoUrl}
                      src={videoUrl}
                      controls
                      autoPlay
                      loop
                      playsInline
                      className="w-full h-full object-contain bg-black"
                    />
                    {showSchematicOverlay && (
                      <div className="absolute inset-0 pointer-events-none">
                        <SchematicOverlay
                          document={document}
                          selectedObjectId={selectedObjectId}
                          onSelectObject={selectObject}
                          overlayMode
                        />
                      </div>
                    )}
                  </>
                ) : (
                  /* Before first render: instant 0ms interactive 2D Manim coordinate schematic */
                  <div className="w-full h-full relative">
                    <SchematicOverlay
                      document={document}
                      selectedObjectId={selectedObjectId}
                      onSelectObject={selectObject}
                    />
                    {!isRendering && (
                      <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#0F172A]/90 border border-slate-400/25 shadow-xl backdrop-blur-md">
                        <span className="text-xs text-slate-300">
                          2D 布局实时示意图（点击积木可选中）
                        </span>
                        <button
                          type="button"
                          onClick={onTriggerRender}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-400 hover:bg-sky-300 text-slate-950 transition-colors"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          立即渲染视频
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Live Rendering Progress Overlay */}
                {isRendering && (
                  <div className="absolute inset-0 bg-[#0B1120]/75 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 z-20">
                    <div className="w-full max-w-sm rounded-2xl bg-[#131C31]/95 border border-sky-400/30 p-5 shadow-2xl space-y-3.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                          <Loader2 className="w-4 h-4 text-sky-400 animate-spin" />
                          <span>正在调用 Manim CE 渲染</span>
                        </div>
                        <span className="text-sm font-mono font-bold text-sky-300">
                          {Math.round(renderProgress)}%
                        </span>
                      </div>

                      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-sky-400 via-blue-400 to-amber-300 transition-all duration-300"
                          style={{ width: `${Math.max(6, renderProgress)}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span className="truncate">{renderStage || "准备渲染环境..."}</span>
                        <button
                          type="button"
                          onClick={() => setShowLogDrawer(true)}
                          className="shrink-0 text-sky-400 hover:text-sky-300 ml-2"
                        >
                          查看实时日志
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="w-full h-full">
              <CodeViewer
                code={effectiveCode}
                activeRange={activeRange}
                errorLine={highlightedErrorLine}
                unlocked={codeEditUnlocked}
                onUnlock={() => unlockCodeEdit(effectiveCode)}
                onRestoreSync={() => {
                  restoreVisualSync();
                  showToast("已恢复与可视化积木实时同步", "info");
                }}
                onChangeCode={(next) => setCustomCode(next)}
                onCopy={() => showToast("已复制 Manim Python 源码", "success")}
                onDownload={handleDownloadPy}
              />
            </div>
          )}
        </div>

        {/* Collapsible Live Render Logs Drawer */}
        {showLogDrawer && (
          <div className="h-36 shrink-0 rounded-xl border border-slate-400/15 bg-[#080D1A] flex flex-col overflow-hidden">
            <div className="px-3 py-1.5 bg-[#131C31] border-b border-slate-400/10 flex items-center justify-between text-[11px] text-slate-300">
              <div className="flex items-center gap-2">
                <Terminal className="w-3.5 h-3.5 text-sky-400" />
                <span className="font-medium">Manim 实时渲染日志流 (SSE)</span>
                {renderStage && (
                  <span className="text-slate-400 truncate max-w-[260px]">
                    · {renderStage}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowLogDrawer(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                收起
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2.5 font-mono text-[11px] leading-relaxed text-slate-300 space-y-0.5">
              {renderLogs.length === 0 ? (
                <div className="text-slate-500">
                  暂无日志输出。点击「渲染预览」后将在此实时显示 Manim 渲染进度与输出。
                </div>
              ) : (
                renderLogs.map((line, i) => (
                  <div
                    key={i}
                    className={`whitespace-pre-wrap break-all ${
                      /error|traceback|failed|!/i.test(line)
                        ? "text-rose-300"
                        : /warn/i.test(line)
                        ? "text-amber-300"
                        : "text-slate-300"
                    }`}
                  >
                    {line}
                  </div>
                ))
              )}
              <div ref={logsEndRef} />
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
