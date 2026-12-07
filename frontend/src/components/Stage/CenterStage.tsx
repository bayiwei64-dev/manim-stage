import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Columns2,
  Copy,
  Film,
  Grid2x2,
  Loader2,
  Maximize2,
  Minimize2,
  MousePointer2,
  Play,
  Sparkles,
  Terminal,
  Zap,
} from "lucide-react";
import {
  findLinesByNodeId,
  findSourceNodeByLine,
  getFrameBounds,
  type CompileResult,
} from "../../core";
import { useI18n, type MessageKey } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore, type StageView } from "../../store/useWorkbenchStore";
import { downloadTextFile } from "../../services/api";
import { SchematicOverlay } from "./SchematicOverlay";
import { VideoPlayer } from "./VideoPlayer";
import { CodeViewer } from "./CodeViewer";
import { ErrorBanner } from "./ErrorBanner";

interface CenterStageProps {
  compiled: CompileResult;
  effectiveCode: string;
  onTriggerRender: () => void;
}

const STAGE_TABS: Array<{
  id: StageView;
  labelKey: MessageKey;
  shortcut: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: "canvas",
    labelKey: "stageViewCanvas",
    shortcut: "1",
    icon: MousePointer2,
  },
  {
    id: "video",
    labelKey: "stageViewVideo",
    shortcut: "2",
    icon: Film,
  },
  {
    id: "split",
    labelKey: "stageViewSplit",
    shortcut: "3",
    icon: Columns2,
  },
  {
    id: "code",
    labelKey: "stageViewCode",
    shortcut: "4",
    icon: Code2,
  },
];

export const CenterStage: React.FC<CenterStageProps> = ({
  compiled,
  effectiveCode,
  onTriggerRender,
}) => {
  const { lang, t } = useI18n();
  const document = useSceneStore((s) => s.document);

  const {
    isPlayground,
    setPlaygroundModalOpen,
    selection,
    selectObject,
    selectAction,
    selectStep,
    selectSettings,
    stageView,
    setStageView,
    focusMode,
    toggleFocusMode,
    autoRender,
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
    lastOutputFormat,
    lastRenderTransparent,
    lastRenderedCode,
    lastRenderDurationMs,
    lastRenderCacheHit,
    renderError,
    highlightedErrorLine,
    clearRenderError,
    setEnvModalOpen,
    showToast,
  } = useWorkbenchStore();

  const [splitLeftMode, setSplitLeftMode] = useState<"canvas" | "video">(
    "canvas"
  );
  const [copiedLocalPy, setCopiedLocalPy] = useState(false);
  const prevVideoUrlRef = useRef<string | null>(videoUrl);
  const logsEndRef = useRef<HTMLDivElement | null>(null);

  const isRendering = renderStatus === "queued" || renderStatus === "running";
  const hasUnrenderedChanges =
    !isPlayground &&
    videoUrl !== null &&
    lastRenderedCode !== null &&
    lastRenderedCode !== effectiveCode;

  // In split mode, automatically preview newly rendered media on the left when a fresh render finishes
  useEffect(() => {
    if (videoUrl && videoUrl !== prevVideoUrlRef.current && stageView === "split") {
      setSplitLeftMode("video");
    }
    prevVideoUrlRef.current = videoUrl;
  }, [videoUrl, stageView]);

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
      if (stageView !== "split") {
        setStageView("code");
      }
    }
  };

  const handleCopyLocalPy = async () => {
    try {
      await navigator.clipboard.writeText(effectiveCode);
      setCopiedLocalPy(true);
      showToast(t("toastCopiedPy"), "success");
      setTimeout(() => setCopiedLocalPy(false), 1800);
    } catch {
      showToast(t("toastCopyFailed"), "warning");
    }
  };

  const handleDownloadPy = () => {
    const safeName = (document.settings.sceneClassName || "scene").replace(
      /[^\w-]/g,
      "_"
    );
    const filename = `${safeName}.py`;
    downloadTextFile(filename, effectiveCode, "text/x-python;charset=utf-8");
    showToast(t("toastExportedPy", { filename }), "success");
  };

  const frameBounds = getFrameBounds(document.settings.aspectRatio);
  const showingVideo =
    videoUrl !== null &&
    (stageView === "video" ||
      (stageView === "split" && splitLeftMode === "video"));

  const renderProgressCard = (
    <div className="absolute inset-0 bg-[#0B1120]/75 backdrop-blur-[2px] flex flex-col items-center justify-center p-5 z-30">
      <div className="w-full max-w-sm rounded-2xl bg-[#131C31]/95 border border-sky-400/35 p-4 shadow-2xl space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Loader2 className="w-4 h-4 text-sky-400 animate-spin shrink-0" />
            <span>{t("stageRenderingTitle")}</span>
          </div>
          <span className="text-sm font-mono font-bold text-sky-300 tabular-nums">
            {Math.round(renderProgress)}%
          </span>
        </div>

        <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-400 to-amber-300 transition-all duration-300"
            style={{ width: `${Math.max(6, renderProgress)}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400 gap-2">
          <span className="truncate">
            {renderStage || t("stageRenderingTitle")}
          </span>
          <button
            type="button"
            onClick={() => setShowLogDrawer(true)}
            className="shrink-0 text-sky-400 hover:text-sky-300 font-medium"
          >
            {t("stageViewLogs")}
          </button>
        </div>
      </div>
    </div>
  );

  const renderCanvasPanel = (isSplit: boolean) => (
    <div className="w-full h-full flex flex-col min-h-0 gap-2 relative">
      <div className="flex-1 min-h-0 relative overflow-hidden">
        <SchematicOverlay
          document={document}
          selectedObjectId={selectedObjectId}
          onSelectObject={selectObject}
          onSelectBackground={selectSettings}
          interactive
        />
        {isRendering && renderProgressCard}
      </div>

      {/* Slim non-overlapping Canvas Status & Quick-Action Strip */}
      <div className="shrink-0 px-3 py-1.5 rounded-xl bg-[#0F172A]/90 border border-slate-400/15 flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 text-slate-400 min-w-0">
          <span className="font-mono text-sky-300/90 bg-sky-500/10 border border-sky-400/20 px-1.5 py-0.5 rounded shrink-0">
            {document.settings.aspectRatio} · {frameBounds.width.toFixed(1)}×
            {frameBounds.height.toFixed(0)}
          </span>
          {!isSplit && (
            <span className="truncate hidden md:inline">
              {isPlayground
                ? t("stagePlaygroundBanner")
                : t("stageSchematicCaption")}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isPlayground ? (
            <>
              <button
                type="button"
                onClick={() => void handleCopyLocalPy()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border border-indigo-400/35 transition-colors whitespace-nowrap"
                title={t("stagePlaygroundBanner")}
              >
                {copiedLocalPy ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
                    {t("codeCopiedBtn")}
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    {t("stageCopyPyLocal")}
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setPlaygroundModalOpen(true)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium bg-[#182235] hover:bg-[#1E2A42] text-sky-300 border border-sky-400/25 transition-colors whitespace-nowrap"
              >
                {t("playgroundBadge")}
              </button>
            </>
          ) : (
            <>
              {!isRendering && !videoUrl && (
                <button
                  type="button"
                  onClick={onTriggerRender}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-sky-400 hover:bg-sky-300 text-slate-950 shadow-sm transition-colors whitespace-nowrap"
                >
                  <Play className="w-3 h-3 fill-current" />
                  {t("stageRenderNow")}
                </button>
              )}
              {!isRendering && videoUrl && hasUnrenderedChanges && (
                <button
                  type="button"
                  onClick={onTriggerRender}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/40 transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-3 h-3 text-amber-400" />
                  {t("renderBtn")}
                </button>
              )}
              {!isRendering && videoUrl && !hasUnrenderedChanges && !isSplit && (
                <button
                  type="button"
                  onClick={() => setStageView("video")}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#182235] hover:bg-[#1E2A42] text-sky-300 border border-sky-400/25 transition-colors whitespace-nowrap"
                >
                  <Film className="w-3 h-3" />
                  {t("stageViewVideo")}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );

  const renderVideoPanel = (isSplit: boolean) => (
    <div className="w-full h-full flex flex-col min-h-0 relative">
      {/* Unrendered edits pill — hidden whenever ErrorBanner or rendering overlay is visible */}
      {hasUnrenderedChanges && !isRendering && !renderError && (
        <button
          type="button"
          onClick={onTriggerRender}
          className="absolute top-2.5 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#131C31]/95 hover:bg-[#182235] border border-amber-400/45 text-[11px] text-amber-200 shadow-lg backdrop-blur-md transition-all whitespace-nowrap"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>{t("stageUnrenderedBanner")}</span>
        </button>
      )}

      {videoUrl ? (
        <div className="flex-1 min-h-0 relative">
          <VideoPlayer
            src={videoUrl}
            sceneClassName={document.settings.sceneClassName}
            timeline={document.timeline}
            aspectRatio={document.settings.aspectRatio}
            outputFormat={lastOutputFormat}
            transparent={lastRenderTransparent}
            compact={isSplit}
            overlay={
              showSchematicOverlay ? (
                <SchematicOverlay
                  document={document}
                  selectedObjectId={selectedObjectId}
                  onSelectObject={selectObject}
                  overlayMode
                  interactive={false}
                />
              ) : undefined
            }
          />
          {isRendering && renderProgressCard}
        </div>
      ) : (
        /* Friendly prompt before first video render (or calm Playground notice) */
        <div className="flex-1 min-h-0 flex flex-col gap-2 relative">
          <div className="flex-1 min-h-0 relative overflow-hidden">
            <SchematicOverlay
              document={document}
              selectedObjectId={selectedObjectId}
              onSelectObject={selectObject}
              onSelectBackground={selectSettings}
              interactive
            />
            {isRendering && renderProgressCard}
          </div>
          {!isRendering && (
            <div className="shrink-0 px-3.5 py-2 rounded-xl bg-[#0F172A]/95 border border-slate-400/20 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-300 truncate">
                {isPlayground
                  ? t("stagePlaygroundBanner")
                  : t("stageCanvasEmptyVideo")}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {!isSplit && (
                  <button
                    type="button"
                    onClick={() => setStageView("canvas")}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#182235] hover:bg-[#1E2A42] text-slate-200 border border-slate-400/20 transition-colors whitespace-nowrap"
                  >
                    {t("stageCanvasSwitchToCanvas")}
                  </button>
                )}
                {isPlayground ? (
                  <button
                    type="button"
                    onClick={() => void handleCopyLocalPy()}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-semibold bg-indigo-400 hover:bg-indigo-300 text-slate-950 transition-colors whitespace-nowrap"
                  >
                    <Copy className="w-3 h-3" />
                    {t("stageCopyPyLocal")}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onTriggerRender}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-semibold bg-sky-400 hover:bg-sky-300 text-slate-950 transition-colors whitespace-nowrap"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    {t("stageRenderNow")}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderCodePanel = (isCompact = false) => (
    <CodeViewer
      code={effectiveCode}
      activeRange={activeRange}
      errorLine={highlightedErrorLine}
      unlocked={codeEditUnlocked}
      compact={isCompact}
      onUnlock={() => unlockCodeEdit(effectiveCode)}
      onRestoreSync={() => {
        restoreVisualSync();
        showToast(t("toastRestoredSync"), "info");
      }}
      onChangeCode={(next) => setCustomCode(next)}
      onCopy={() => showToast(t("toastCopiedPy"), "success")}
      onDownload={handleDownloadPy}
    />
  );

  return (
    <section className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#0B1120] overflow-hidden">
      {/* 4-Mode Stage Header */}
      <div className="h-11 shrink-0 px-3 border-b border-slate-400/15 bg-[#0F172A]/90 flex items-center justify-between gap-2 overflow-x-auto">
        {/* Segmented 4-Mode Switcher */}
        <div className="inline-flex items-center p-0.5 rounded-lg bg-[#0B1120] border border-slate-400/15 shrink-0">
          {STAGE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = stageView === tab.id;
            const label = t(tab.labelKey);
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStageView(tab.id)}
                title={`${label} (${tab.shortcut})`}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all whitespace-nowrap ${
                  active
                    ? "bg-[#182235] text-sky-300 shadow-sm border border-sky-400/30"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
                {tab.id === "code" && codeEditUnlocked && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-amber-400"
                    title={t("codeUnlockedCompact")}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Subtle live auto-render status pill */}
          {autoRender && !isPlayground && (
            <span
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-medium bg-emerald-500/10 text-emerald-300 border border-emerald-400/30 whitespace-nowrap"
              title={t("moreAutoPreview")}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isRendering
                    ? "bg-sky-400 animate-ping"
                    : "bg-emerald-400 animate-pulse"
                }`}
              />
              <span className="hidden xl:inline">{t("stageAutoRenderOn")}</span>
            </span>
          )}

          {/* Schematic overlay toggle over rendered media */}
          {showingVideo && (
            <button
              type="button"
              onClick={() => setShowSchematicOverlay(!showSchematicOverlay)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                showSchematicOverlay
                  ? "bg-sky-500/15 text-sky-300 border-sky-400/35"
                  : "bg-[#131C31] text-slate-300 border-slate-400/15 hover:bg-[#182235]"
              }`}
              title={t("stageOverlayToggle")}
            >
              <Grid2x2 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">{t("stageOverlayToggle")}</span>
            </button>
          )}

          {/* Last render duration / cache hit badge */}
          {lastRenderDurationMs !== null && renderStatus === "done" && (
            <span className="hidden 2xl:inline-flex items-center gap-1 text-[11px] text-slate-400 bg-[#131C31] border border-slate-400/15 px-2 py-1 rounded-lg whitespace-nowrap">
              <Zap className="w-3 h-3 text-amber-400" />
              {lastRenderCacheHit
                ? t("stageCached")
                : t("stageLastRender", {
                    sec: (lastRenderDurationMs / 1000).toFixed(1),
                  })}
            </span>
          )}

          {/* Render Logs Drawer Toggle */}
          {!isPlayground && (
            <button
              type="button"
              onClick={() => setShowLogDrawer(!showLogDrawer)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                showLogDrawer
                  ? "bg-slate-700/80 text-slate-100 border-slate-500/40"
                  : "bg-[#131C31] text-slate-300 border-slate-400/15 hover:bg-[#182235]"
              }`}
              title={t("stageLogsTitle")}
            >
              <Terminal className="w-3.5 h-3.5 text-slate-400" />
              <span className="hidden sm:inline">{t("stageLogs")}</span>
              {renderLogs.length > 0 && (
                <span className="text-[10px] font-mono bg-slate-800 px-1 rounded text-slate-400">
                  {renderLogs.length}
                </span>
              )}
              {showLogDrawer ? (
                <ChevronDown className="w-3 h-3" />
              ) : (
                <ChevronUp className="w-3 h-3" />
              )}
            </button>
          )}

          {/* Focus Mode Toggle */}
          <button
            type="button"
            onClick={toggleFocusMode}
            title={focusMode ? `${t("stageFocusExit")} (F)` : `${t("stageFocusEnter")} (F)`}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
              focusMode
                ? "bg-sky-500/20 text-sky-200 border-sky-400/45 shadow-sm"
                : "bg-[#131C31] text-slate-300 border-slate-400/15 hover:bg-[#182235] hover:text-white"
            }`}
          >
            {focusMode ? (
              <>
                <Minimize2 className="w-3.5 h-3.5 text-sky-300" />
                <span className="hidden md:inline">{t("stageFocusExit")}</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden md:inline">{t("stageFocusEnter")}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Stage Body */}
      <div className="flex-1 min-h-0 flex flex-col p-3 gap-2.5 overflow-hidden relative">
        {/* Structured Friendly Error Card (never shown as false red offline alarm in Playground mode) */}
        {renderError && !isPlayground && (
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

        {/* Slim Live Render Bar when in Code-only view */}
        {isRendering && stageView === "code" && (
          <div className="shrink-0 px-3 py-2 rounded-xl bg-[#131C31] border border-sky-400/30 flex items-center gap-3 text-xs">
            <Loader2 className="w-3.5 h-3.5 text-sky-400 animate-spin shrink-0" />
            <span className="text-slate-200 truncate">
              {renderStage || t("stageRenderingTitle")}
            </span>
            <div className="flex-1 max-w-[180px] h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-300 transition-all duration-300"
                style={{ width: `${Math.max(6, renderProgress)}%` }}
              />
            </div>
            <span className="font-mono text-sky-300 font-semibold tabular-nums shrink-0">
              {Math.round(renderProgress)}%
            </span>
          </div>
        )}

        {/* 4 Stage Views */}
        <div className="flex-1 min-h-0 relative overflow-hidden">
          {stageView === "canvas" && renderCanvasPanel(false)}

          {stageView === "video" && renderVideoPanel(false)}

          {stageView === "split" && (
            <div className="w-full h-full grid grid-cols-2 gap-3 min-h-0 overflow-hidden">
              {/* Left Half: Toggleable Interactive Canvas / Pro Video Player */}
              <div className="min-w-0 min-h-0 flex flex-col gap-2 overflow-hidden">
                <div className="shrink-0 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#0F172A] border border-slate-400/15">
                  <div className="inline-flex items-center p-0.5 rounded-md bg-[#0B1120] border border-slate-400/15">
                    <button
                      type="button"
                      onClick={() => setSplitLeftMode("canvas")}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                        splitLeftMode === "canvas"
                          ? "bg-[#182235] text-sky-300 border border-sky-400/30"
                          : "text-slate-400 hover:text-slate-200 border border-transparent"
                      }`}
                    >
                      <MousePointer2 className="w-3 h-3" />
                      {t("stageViewCanvas")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSplitLeftMode("video")}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                        splitLeftMode === "video"
                          ? "bg-[#182235] text-sky-300 border border-sky-400/30"
                          : "text-slate-400 hover:text-slate-200 border border-transparent"
                      }`}
                    >
                      <Film className="w-3 h-3" />
                      {t("stageViewVideo")}
                      {videoUrl && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      )}
                    </button>
                  </div>
                  <span className="text-[10px] text-slate-400 hidden xl:inline truncate">
                    {lang === "en"
                      ? "WYSIWYG · Live .py sync"
                      : "所见即源码 · 拖拽实时同步 .py"}
                  </span>
                </div>

                <div className="flex-1 min-h-0 overflow-hidden">
                  {splitLeftMode === "canvas"
                    ? renderCanvasPanel(true)
                    : renderVideoPanel(true)}
                </div>
              </div>

              {/* Right Half: Live CodeMirror 6 */}
              <div className="min-w-0 min-h-0 overflow-hidden">
                {renderCodePanel(true)}
              </div>
            </div>
          )}

          {stageView === "code" && (
            <div className="w-full h-full">{renderCodePanel(false)}</div>
          )}
        </div>

        {/* Collapsible Live Render Logs Drawer */}
        {showLogDrawer && !isPlayground && (
          <div className="h-36 shrink-0 rounded-xl border border-slate-400/15 bg-[#080D1A] flex flex-col overflow-hidden">
            <div className="px-3 py-1.5 bg-[#131C31] border-b border-slate-400/10 flex items-center justify-between text-[11px] text-slate-300">
              <div className="flex items-center gap-2 min-w-0">
                <Terminal className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="font-medium shrink-0">
                  {t("stageLogsTitle")}
                </span>
                {renderStage && (
                  <span className="text-slate-400 truncate">
                    · {renderStage}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowLogDrawer(false)}
                className="text-slate-400 hover:text-slate-200 shrink-0 ml-2"
              >
                {t("stageLogsCollapse")}
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2.5 font-mono text-[11px] leading-relaxed text-slate-300 space-y-0.5">
              {renderLogs.length === 0 ? (
                <div className="text-slate-500">{t("stageNoLogs")}</div>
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
