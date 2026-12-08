import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Play } from "lucide-react";
import {
  computeTimelineSchedule,
  type CompileResult,
  type PlayStep,
  type RenderQuality,
  type TimelineAction,
  type WaitStep,
} from "../../core";
import { aspectRatioToNumber, useAspectFit } from "../../hooks/useAspectFit";
import { useBreakpoint } from "../../hooks/useBreakpoint";
import { useLocateError } from "../../hooks/useLocateError";
import {
  useSelectionAnchor,
  type FloatingCardMode,
} from "../../hooks/useSelectionAnchor";
import { getFriendlyAnimName, useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { ActionCard } from "../Card/ActionCard";
import { ErrorCard } from "../Card/ErrorCard";
import { ObjectCard } from "../Card/ObjectCard";
import { WaitCard } from "../Card/WaitCard";
import { EmptyStage } from "./EmptyStage";
import { PlayerBar } from "./PlayerBar";
import { RenderOverlay } from "./RenderOverlay";
import { SchematicOverlay } from "./SchematicOverlay";
import { StageToolbar } from "./StageToolbar";
import { VideoPlayer } from "./VideoPlayer";

export interface CenterStageProps {
  compiled: CompileResult;
  effectiveCode: string;
  onTriggerRender: (opts?: { qualityOverride?: RenderQuality }) => void;
}

function formatMiniTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  const whole = Math.floor(secs);
  const tenths = Math.floor((secs - whole) * 10);
  return `${String(mins).padStart(2, "0")}:${String(whole).padStart(
    2,
    "0"
  )}.${tenths}`;
}

export const CenterStage: React.FC<CenterStageProps> = ({
  compiled,
  effectiveCode,
  onTriggerRender,
}) => {
  const { lang, t } = useI18n();
  const document = useSceneStore((s) => s.document);

  const activeStep = useWorkbenchStore((s) => s.activeStep);
  const setActiveStep = useWorkbenchStore((s) => s.setActiveStep);
  const selection = useWorkbenchStore((s) => s.selection);
  const selectObject = useWorkbenchStore((s) => s.selectObject);
  const selectSettings = useWorkbenchStore((s) => s.selectSettings);
  const stageView = useWorkbenchStore((s) => s.stageView);
  const setStageView = useWorkbenchStore((s) => s.setStageView);
  const showSchematicOverlay = useWorkbenchStore((s) => s.showSchematicOverlay);
  const playbackTime = useWorkbenchStore((s) => s.playbackTime);
  const requestPlay = useWorkbenchStore((s) => s.requestPlay);
  const isPlayground = useWorkbenchStore((s) => s.isPlayground);
  const setPlaygroundModalOpen = useWorkbenchStore(
    (s) => s.setPlaygroundModalOpen
  );
  const renderStatus = useWorkbenchStore((s) => s.renderStatus);
  const videoUrl = useWorkbenchStore((s) => s.videoUrl);
  const lastRenderQuality = useWorkbenchStore((s) => s.lastRenderQuality);
  const lastOutputFormat = useWorkbenchStore((s) => s.lastOutputFormat);
  const lastRenderTransparent = useWorkbenchStore(
    (s) => s.lastRenderTransparent
  );
  const lastRenderedCode = useWorkbenchStore((s) => s.lastRenderedCode);
  const renderError = useWorkbenchStore((s) => s.renderError);
  const clearRenderError = useWorkbenchStore((s) => s.clearRenderError);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const bp = useBreakpoint();
  const locateInfo = useLocateError(compiled.sourceMap);

  const stageRowRef = useRef<HTMLDivElement | null>(null);
  const stageFrameRef = useRef<HTMLDivElement | null>(null);

  const [selectionRect, setSelectionRect] = useState<DOMRect | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [focusErrorNonce, setFocusErrorNonce] = useState(0);

  const isEmpty = document.objects.length === 0;
  const isRendering = renderStatus === "queued" || renderStatus === "running";
  const showingVideo = stageView === "video" && Boolean(videoUrl);
  const hasUnrenderedChanges =
    !isPlayground &&
    videoUrl !== null &&
    lastRenderedCode !== null &&
    lastRenderedCode !== effectiveCode;

  const schedule = useMemo(
    () => computeTimelineSchedule(document.timeline),
    [document.timeline]
  );

  // Resolve active selected object, action, or wait step
  const selectedObject = useMemo(() => {
    if (selection.kind !== "object") return null;
    return document.objects.find((o) => o.id === selection.objectId) ?? null;
  }, [selection, document.objects]);

  const selectedActionInfo = useMemo<{
    step: PlayStep;
    action: TimelineAction;
    shotNumber: number;
  } | null>(() => {
    if (selection.kind !== "action") return null;
    let shotIdx = 0;
    for (const st of document.timeline) {
      if (st.kind === "play") {
        shotIdx += 1;
        if (st.id === selection.stepId) {
          const act = st.actions.find((a) => a.id === selection.actionId);
          if (act) return { step: st, action: act, shotNumber: shotIdx };
        }
      }
    }
    return null;
  }, [selection, document.timeline]);

  const selectedWaitStep = useMemo<WaitStep | null>(() => {
    if (selection.kind !== "step") return null;
    const st = document.timeline.find((s) => s.id === selection.stepId);
    return st && st.kind === "wait" ? st : null;
  }, [selection, document.timeline]);

  // Determine which FloatingCard (if any) is active (§4.3)
  const cardMode: FloatingCardMode = useMemo(() => {
    if (renderError && !isPlayground) return "error";
    if (isEmpty || activeStep === 3) return "none";
    if (selectedActionInfo) return "action";
    if (selectedWaitStep) return "wait";
    if (selectedObject) return "object";
    return "none";
  }, [
    renderError,
    isPlayground,
    isEmpty,
    activeStep,
    selectedActionInfo,
    selectedWaitStep,
    selectedObject,
  ]);

  const activeCardWidth =
    cardMode === "action"
      ? bp.metrics.actionCardWidth
      : cardMode === "error"
      ? Math.max(276, bp.metrics.objectCardWidth)
      : bp.metrics.objectCardWidth;

  const reservesLane = !bp.metrics.cardOverlaysStage && cardMode !== "none";

  const { fittedStyle } = useAspectFit({
    aspectRatio: aspectRatioToNumber(document.settings.aspectRatio),
    reserveWidth: reservesLane ? activeCardWidth + 16 : 0,
    reserveHeight: 10,
    externalRef: stageRowRef,
  });

  // Canvas selection highlight: object in Step 1, or action's target object in Step 2
  const canvasObjectId = useMemo(() => {
    if (selectedObject && activeStep !== 3) return selectedObject.id;
    if (selectedActionInfo) return selectedActionInfo.action.objectId;
    return null;
  }, [selectedObject, selectedActionInfo, activeStep]);

  const canvasBadgeSuffix = useMemo(() => {
    if (!selectedActionInfo) return null;
    return getFriendlyAnimName(selectedActionInfo.action.type, lang);
  }, [selectedActionInfo, lang]);

  const anchor = useSelectionAnchor({
    mode: cardMode,
    stageRowRef,
    stageFrameRef,
    selectionRect,
    selectedActionId: selectedActionInfo?.action.id ?? null,
    selectedStepId: selectedWaitStep?.id ?? null,
    cardWidth: activeCardWidth,
    cardOverlaysStage: bp.metrics.cardOverlaysStage,
    isDragging,
  });

  // Clicking an object on canvas selects it (and returns from Step 3 export if needed)
  const handleCanvasSelectObject = useCallback(
    (objectId: string) => {
      selectObject(objectId);
      if (activeStep === 3) {
        setActiveStep(1, "auto");
      }
    },
    [selectObject, activeStep, setActiveStep]
  );

  // Locate error -> select node on canvas, dismiss error card so user edits immediately, focus field
  const handleLocateFromErrorCard = useCallback(() => {
    const canJumpCanvas = locateInfo.canLocateNode;
    locateInfo.locateError({
      target: canJumpCanvas ? "canvas" : "code",
      onLocatedNode: () => {
        setFocusErrorNonce((n) => n + 1);
      },
    });
    clearRenderError();
  }, [locateInfo, clearRenderError]);

  // Step 2 current play shot label for bottom-right mini pill (`step2.png`)
  const activePlayShotNumber = useMemo(() => {
    if (selectedActionInfo) return selectedActionInfo.shotNumber;
    let shotIdx = 0;
    for (let i = 0; i < document.timeline.length; i += 1) {
      const st = document.timeline[i];
      if (st.kind !== "play") continue;
      shotIdx += 1;
      const sched = schedule.steps[i];
      if (
        sched &&
        !sched.disabled &&
        playbackTime >= sched.startTime &&
        playbackTime <= sched.endTime
      ) {
        return shotIdx;
      }
    }
    return shotIdx > 0 ? 1 : null;
  }, [selectedActionInfo, document.timeline, schedule.steps, playbackTime]);

  const handleMiniPlay = () => {
    if (videoUrl) {
      setStageView("video");
      requestPlay();
      return;
    }
    if (isPlayground) {
      setPlaygroundModalOpen(true);
      return;
    }
    if (!isRendering) {
      showToast(t("playerPreviewDraft"), "info");
      onTriggerRender({ qualityOverride: "draft" });
    }
  };

  // Clear selectionRect whenever nothing is selected or switched to video
  useEffect(() => {
    if (showingVideo || isEmpty) {
      setSelectionRect(null);
    }
  }, [showingVideo, isEmpty]);

  const renderFloatingCard = () => {
    if (cardMode === "none") return null;

    if (cardMode === "error" && renderError) {
      return (
        <ErrorCard
          error={renderError}
          errorObjectName={locateInfo.errorObjectName}
          errorShotNumber={locateInfo.errorShotNumber}
          canLocateNode={locateInfo.canLocateNode}
          hasLineNumber={locateInfo.hasLineNumber}
          width={activeCardWidth}
          maxHeight={anchor.maxHeight}
          tail={anchor.tail}
          tailOffset={anchor.tailOffset}
          onLocate={handleLocateFromErrorCard}
          onDismiss={clearRenderError}
        />
      );
    }

    if (cardMode === "object" && selectedObject) {
      return (
        <ObjectCard
          object={selectedObject}
          diagnostics={compiled.diagnostics}
          width={activeCardWidth}
          maxHeight={anchor.maxHeight}
          tail={anchor.tail}
          tailOffset={anchor.tailOffset}
          focusErrorNonce={focusErrorNonce}
          hasRenderErrorOnObject={
            locateInfo.errorObjectId === selectedObject.id &&
            focusErrorNonce > 0
          }
          onClose={selectSettings}
        />
      );
    }

    if (cardMode === "action" && selectedActionInfo) {
      return (
        <ActionCard
          step={selectedActionInfo.step}
          action={selectedActionInfo.action}
          shotNumber={selectedActionInfo.shotNumber}
          width={activeCardWidth}
          maxHeight={anchor.maxHeight}
          tail={anchor.tail}
          tailOffset={anchor.tailOffset}
          onClose={selectSettings}
        />
      );
    }

    if (cardMode === "wait" && selectedWaitStep) {
      return (
        <WaitCard
          step={selectedWaitStep}
          width={activeCardWidth}
          maxHeight={anchor.maxHeight}
          tail={anchor.tail}
          tailOffset={anchor.tailOffset}
          onClose={selectSettings}
        />
      );
    }

    return null;
  };

  const cardElement = renderFloatingCard();
  const showPlayerBar = !isEmpty && !showingVideo && activeStep !== 2;

  return (
    <section className="flex-1 min-w-0 min-h-0 flex flex-col gap-2 px-3 pt-1.5 pb-2 overflow-hidden">
      {/* Slim Top Stage Toolbar */}
      <StageToolbar
        hasUnrenderedChanges={hasUnrenderedChanges}
        isRendering={isRendering}
        onTriggerRender={() => onTriggerRender()}
      />

      {/* Stage Frame + Adjacent Card Lane Container */}
      <div
        ref={stageRowRef}
        className="relative flex-1 min-h-0 flex items-center justify-center gap-4 px-1 py-1 overflow-visible"
      >
        {/* Fitted Dark Manim Stage Frame */}
        <div
          ref={stageFrameRef}
          style={fittedStyle}
          className="relative rounded-ms-xl shadow-stage overflow-hidden bg-ms-stage shrink-0"
        >
          {isEmpty ? (
            <EmptyStage />
          ) : showingVideo && videoUrl ? (
            <VideoPlayer
              src={videoUrl}
              sceneClassName={document.settings.sceneClassName}
              timeline={document.timeline}
              aspectRatio={document.settings.aspectRatio}
              outputFormat={lastOutputFormat}
              transparent={lastRenderTransparent}
              qualityBadge={lastRenderQuality}
              fillContainer
              overlay={
                showSchematicOverlay ? (
                  <SchematicOverlay
                    document={document}
                    selectedObjectId={canvasObjectId}
                    onSelectObject={handleCanvasSelectObject}
                    overlayMode
                    interactive={false}
                    fillContainer
                  />
                ) : undefined
              }
            />
          ) : (
            <>
              <SchematicOverlay
                document={document}
                selectedObjectId={canvasObjectId}
                onSelectObject={handleCanvasSelectObject}
                onSelectBackground={selectSettings}
                interactive
                fillContainer
                selectionBadgeSuffix={canvasBadgeSuffix}
                errorObjectId={
                  renderError && !isPlayground ? locateInfo.errorObjectId : null
                }
                onSelectionRect={setSelectionRect}
                onDragStateChange={setIsDragging}
              />

              {/* Step 2 Corner Mini Time & Shot Pill (`step2.png`) */}
              {activeStep === 2 && !isRendering && (
                <button
                  type="button"
                  onClick={handleMiniPlay}
                  title={videoUrl ? t("videoPlay") : t("playerPreviewDraft")}
                  className="absolute bottom-3 right-3 z-20 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-ms-stage/85 hover:bg-ms-stage text-white border border-white/15 backdrop-blur-md shadow-lg text-[12px] font-mono tabular-nums transition-colors"
                >
                  <Play className="w-3 h-3 fill-current text-primary-ring" />
                  <span>
                    <strong className="font-bold">
                      {formatMiniTime(playbackTime)}
                    </strong>
                    <span className="text-white/50 mx-1">/</span>
                    <span className="text-white/75">
                      {formatMiniTime(schedule.totalDuration)}
                    </span>
                  </span>
                  {activePlayShotNumber && (
                    <>
                      <span className="text-white/35">·</span>
                      <span className="font-sans font-semibold text-white/90">
                        {t("storyboardShotN", { n: activePlayShotNumber })}
                      </span>
                    </>
                  )}
                </button>
              )}

              {/* Prompt pill if user switched to Video tab before first render */}
              {stageView === "video" && !videoUrl && !isRendering && (
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-ms-surface/95 border border-ms-line shadow-ms-2 text-[12px] text-ms-ink whitespace-nowrap">
                  <span className="text-ms-muted">
                    {isPlayground
                      ? t("playgroundCardTitle")
                      : t("stageCanvasEmptyVideo")}
                  </span>
                  {!isPlayground && (
                    <button
                      type="button"
                      onClick={() => onTriggerRender({ qualityOverride: "draft" })}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-ms-cta text-white text-[11.5px] font-bold shadow-sm hover:brightness-105 transition-all"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      {t("ctaRender")}
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {/* Calm Frosted Render Progress Overlay (`rendering.png`) */}
          {isRendering && <RenderOverlay />}
        </div>

        {/* Dedicated Adjacent Right-Side Card Lane (>1280px for ObjectCard & ErrorCard) */}
        {cardElement && anchor.inLane && (
          <div
            style={{ width: `${activeCardWidth}px` }}
            className="h-full relative shrink-0 z-card pointer-events-none"
          >
            <div
              style={{
                position: "absolute",
                top: `${anchor.top}px`,
                left: 0,
              }}
            >
              {cardElement}
            </div>
          </div>
        )}

        {/* Overlay FloatingCard (<=1280px OR Step 2 ActionCard/WaitCard docked above Storyboard) */}
        {cardElement && !anchor.inLane && (
          <div
            style={{
              position: "absolute",
              left: `${anchor.left ?? 8}px`,
              ...(anchor.bottom !== undefined
                ? { bottom: `${anchor.bottom}px` }
                : { top: `${anchor.top}px` }),
            }}
            className="z-card pointer-events-none"
          >
            {cardElement}
          </div>
        )}
      </div>

      {/* Centered White Pill PlayerBar (`step1.png`, `rendering.png`) */}
      {showPlayerBar && <PlayerBar onTriggerRender={onTriggerRender} />}
    </section>
  );
};
