import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Clock,
  Eraser,
  Film,
  MoreHorizontal,
  Play,
  Plus,
} from "lucide-react";
import {
  computeTimelineSchedule,
  getEmittedStepIds,
  parseRenderingStepIndex,
  type CompileResult,
  type RenderQuality,
} from "../../core";
import { useLocateError } from "../../hooks/useLocateError";
import { useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { Button, MenuItem, Popover } from "../common";
import { Playhead } from "./Playhead";
import { SceneCard, type ShotRenderBadgeState } from "./SceneCard";
import { SceneColumn } from "./SceneColumn";
import { WaitColumn } from "./WaitColumn";
import { getDefaultAnimForObject } from "./animCompat";

export interface StoryboardProps {
  compiled: CompileResult;
  height?: number;
  onTriggerRender?: (opts?: { qualityOverride?: RenderQuality }) => void;
}

/**
 * Concept A Storyboard (§5.16, `step1.png`, `step2.png`, `empty.png`, `rendering.png`, `done.png`, `error.png`):
 * - Compact mode in Steps 1 & 3 (horizontal strip of 170px SceneCards with live SceneThumbs)
 * - Expanded mode in Step 2 (176px SceneColumns with ActionChips, ParallelComposer, WaitColumns, and peach Playhead)
 * - HTML5 drag-and-drop + Alt+←/→ keyboard reordering
 */
export const Storyboard: React.FC<StoryboardProps> = ({
  compiled,
  height,
  onTriggerRender,
}) => {
  const { lang, t } = useI18n();
  const document = useSceneStore((s) => s.document);
  const addPlayStep = useSceneStore((s) => s.addPlayStep);
  const addWaitStep = useSceneStore((s) => s.addWaitStep);
  const addClearStageStep = useSceneStore((s) => s.addClearStageStep);
  const moveStep = useSceneStore((s) => s.moveStep);
  const reorderSteps = useSceneStore((s) => s.reorderSteps);

  const activeStep = useWorkbenchStore((s) => s.activeStep);
  const setActiveStep = useWorkbenchStore((s) => s.setActiveStep);
  const selection = useWorkbenchStore((s) => s.selection);
  const selectStep = useWorkbenchStore((s) => s.selectStep);
  const selectAction = useWorkbenchStore((s) => s.selectAction);
  const playbackTime = useWorkbenchStore((s) => s.playbackTime);
  const requestSeek = useWorkbenchStore((s) => s.requestSeek);
  const requestPlay = useWorkbenchStore((s) => s.requestPlay);
  const videoUrl = useWorkbenchStore((s) => s.videoUrl);
  const setStageView = useWorkbenchStore((s) => s.setStageView);
  const isPlayground = useWorkbenchStore((s) => s.isPlayground);
  const setPlaygroundModalOpen = useWorkbenchStore(
    (s) => s.setPlaygroundModalOpen
  );
  const renderStatus = useWorkbenchStore((s) => s.renderStatus);
  const renderStage = useWorkbenchStore((s) => s.renderStage);
  const renderError = useWorkbenchStore((s) => s.renderError);
  const isTransientRenderActive = useWorkbenchStore(
    (s) => s.isTransientRenderActive
  );
  const showToast = useWorkbenchStore((s) => s.showToast);

  const locateInfo = useLocateError(compiled.sourceMap);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [trackWidth, setTrackWidth] = useState<number>(0);

  const isExpanded = activeStep === 2;
  const isRendering = renderStatus === "queued" || renderStatus === "running";

  const schedule = useMemo(
    () => computeTimelineSchedule(document.timeline),
    [document.timeline]
  );

  // Measure cards track inner width for Playhead positioning
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => {
      setTrackWidth(el.scrollWidth);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [document.timeline.length, isExpanded]);

  // Compute play-shot numbers & counts
  const { shotNumbers, playCount, waitCount } = useMemo(() => {
    const nums: Array<number | null> = [];
    let pCount = 0;
    let wCount = 0;
    for (const st of document.timeline) {
      if (st.kind === "play") {
        pCount += 1;
        nums.push(pCount);
      } else {
        wCount += 1;
        nums.push(null);
      }
    }
    return { shotNumbers: nums, playCount: pCount, waitCount: wCount };
  }, [document.timeline]);

  // Compute per-step rendering progress badge states
  const renderProgressInfo = useMemo(() => {
    if (!isRendering) return null;
    const emitted = getEmittedStepIds(document);
    return parseRenderingStepIndex(renderStage, emitted, {
      isTransientStepRender: isTransientRenderActive,
    });
  }, [isRendering, document, renderStage, isTransientRenderActive]);

  const getShotRenderBadge = (stepId: string): ShotRenderBadgeState => {
    if (isRendering && renderProgressInfo) {
      if (renderProgressInfo.currentStepId === stepId) return "rendering";
      if (renderProgressInfo.completedStepIds.includes(stepId)) return "done";
      if (renderProgressInfo.queuedStepIds.includes(stepId)) return "queued";
      return "idle";
    }
    if (renderStatus === "done" && videoUrl && !renderError) {
      return "done";
    }
    return "idle";
  };

  const handleAddShot = () => {
    if (document.objects.length === 0) {
      showToast(t("toastAddObjFirst"), "warning");
      return;
    }
    const target =
      (selection.kind === "object"
        ? document.objects.find((o) => o.id === selection.objectId)
        : null) ?? document.objects[0];
    const defaultAnim = getDefaultAnimForObject(target);
    const { stepId, actionId } = addPlayStep(
      { objectId: target.id, type: defaultAnim },
      lang
    );
    if (actionId) {
      selectAction(stepId, actionId);
    } else {
      selectStep(stepId);
    }
  };

  const handleAddWait = () => {
    setMoreMenuOpen(false);
    const id = addWaitStep(1, lang);
    selectStep(id);
  };

  const handleAddClearStage = () => {
    setMoreMenuOpen(false);
    const res = addClearStageStep(lang);
    if (!res.added || !res.stepId) {
      showToast(t("toastClearStageEmpty"), "info");
      return;
    }
    selectStep(res.stepId);
    showToast(t("toastClearStageAdded", { count: res.count }), "success");
  };

  const handlePlayAll = () => {
    requestSeek(0);
    if (videoUrl) {
      setStageView("video");
      requestPlay();
      return;
    }
    if (isPlayground) {
      setPlaygroundModalOpen(true);
      return;
    }
    if (document.objects.length === 0) {
      showToast(t("ctaDisabledTip"), "info");
      return;
    }
    if (!isRendering) {
      showToast(t("playerPreviewDraft"), "info");
      onTriggerRender?.({ qualityOverride: "draft" });
    }
  };

  const handleDragStart = (idx: number) => (e: React.DragEvent) => {
    setDragFromIdx(idx);
    e.dataTransfer.effectAllowed = "move";
    try {
      e.dataTransfer.setData("text/plain", String(idx));
    } catch {
      // ignore
    }
  };

  const handleDragOver = (idx: number) => (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverIdx !== idx) setDragOverIdx(idx);
  };

  const handleDrop = (toIdx: number) => (e: React.DragEvent) => {
    e.preventDefault();
    if (dragFromIdx !== null && dragFromIdx !== toIdx) {
      reorderSteps(dragFromIdx, toIdx);
    }
    setDragFromIdx(null);
    setDragOverIdx(null);
  };

  const handleDragEnd = () => {
    setDragFromIdx(null);
    setDragOverIdx(null);
  };

  const hasSteps = document.timeline.length > 0;
  const errorStepId = renderError && !isPlayground ? locateInfo.errorStepId : null;

  return (
    <section
      style={height ? { height: `${height}px` } : undefined}
      className="shrink-0 mx-3 mb-3 rounded-ms-xl bg-ms-surface border border-ms-line shadow-ms-1 flex flex-col overflow-hidden"
    >
      {/* Header Row */}
      <div
        className={`${
          height && height <= 155 ? "h-9" : "h-11"
        } px-4 flex items-center justify-between gap-2 shrink-0`}
      >
        {/* Left: Storyboard title + count/duration pill */}
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-[14.5px] font-extrabold text-ms-ink whitespace-nowrap">
            {t("storyboardTitle")}
          </h2>

          {hasSteps ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-ms-sunken border border-ms-line text-[11.5px] font-semibold text-ms-muted tabular-nums whitespace-nowrap">
              <span>
                {t("storyboardCount", {
                  n: playCount,
                  d: schedule.totalDuration.toFixed(1),
                })}
              </span>
              {waitCount > 0 && (
                <span>{t("storyboardWaits", { n: waitCount })}</span>
              )}
            </span>
          ) : (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-ms-sunken border border-ms-line text-[11.5px] font-semibold text-ms-faint whitespace-nowrap">
              {lang === "en" ? "No animations yet" : "还没有动画"}
            </span>
          )}
        </div>

        {/* Center/Right: Contextual guidance + Play all + Add shot + More */}
        <div className="flex items-center gap-2.5 shrink-0">
          {hasSteps && activeStep === 1 && (
            <button
              type="button"
              onClick={() => setActiveStep(2, "user")}
              className="hidden md:inline-flex items-center text-[12.5px] font-bold text-primary-600 hover:text-primary-700 transition-colors whitespace-nowrap"
            >
              {t("storyboardNextLink")}
            </button>
          )}

          {hasSteps && isExpanded && (
            <span className="hidden lg:inline-flex items-center text-[12px] text-ms-faint whitespace-nowrap">
              {t("storyboardDragHint")}
            </span>
          )}

          {hasSteps && (
            <button
              type="button"
              onClick={handlePlayAll}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-bold text-ms-ink hover:text-primary-600 hover:bg-primary-25 transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current text-primary-600" />
              <span>{t("storyboardPlayAll")}</span>
            </button>
          )}

          {isExpanded && (
            <>
              <Button
                variant="soft"
                size="sm"
                onClick={handleAddShot}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                {t("storyboardAddShot")}
              </Button>

              <Popover
                open={moreMenuOpen}
                onClose={() => setMoreMenuOpen(false)}
                placement="top-end"
                width={184}
                panelClassName="p-1.5"
                trigger={
                  <button
                    ref={moreBtnRef}
                    type="button"
                    aria-label={t("topMore")}
                    aria-expanded={moreMenuOpen}
                    onClick={() => setMoreMenuOpen((v) => !v)}
                    className="w-8 h-8 rounded-full border border-ms-line bg-ms-surface hover:bg-ms-sunken text-ms-muted hover:text-ms-ink flex items-center justify-center transition-colors"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>
                }
              >
                <MenuItem
                  icon={<Clock className="w-3.5 h-3.5" />}
                  onClick={handleAddWait}
                >
                  {t("rhythmWait")}
                </MenuItem>
                <MenuItem
                  icon={<Eraser className="w-3.5 h-3.5" />}
                  onClick={handleAddClearStage}
                >
                  {t("rhythmClear")}
                </MenuItem>
              </Popover>
            </>
          )}
        </div>
      </div>

      {/* Storyboard Track Body */}
      <div
        className={`flex-1 min-h-0 px-4 ${
          height && height <= 155 ? "pb-2" : "pb-3"
        } overflow-x-auto overflow-y-hidden`}
      >
        {!hasSteps ? (
          /* Friendly Empty State (`empty.png`) */
          <div className="w-full h-full rounded-ms-md border-[1.5px] border-dashed border-ms-line-strong bg-ms-surface-2/60 flex items-center justify-center gap-3 px-4">
            <div className="w-10 h-10 rounded-ms-sm bg-ms-sunken border border-ms-line flex items-center justify-center text-ms-faint shrink-0">
              <Film className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[13.5px] font-bold text-ms-ink">
                {t("storyboardEmptyTitle")}
              </div>
              <div className="text-[12px] text-ms-muted mt-0.5">
                {t("storyboardEmptySub")}
              </div>
            </div>
          </div>
        ) : (
          <div
            ref={trackRef}
            role="list"
            aria-label={t("storyboardTitle")}
            className={`relative inline-flex items-stretch gap-2.5 min-w-full h-full ${
              isExpanded ? "pt-6 pb-0.5" : "pt-2 pb-0.5"
            }`}
          >
            {/* Draggable Peach Playhead (Expanded Step 2 mode) */}
            {isExpanded && (
              <Playhead
                playbackTime={playbackTime}
                totalDuration={schedule.totalDuration}
                trackWidth={trackWidth}
                trackRef={trackRef}
                onSeek={requestSeek}
              />
            )}

            {document.timeline.map((step, idx) => {
              const sched = schedule.steps[idx];
              const stepDur = sched?.duration ?? 0;
              const startTime = sched?.startTime ?? 0;
              const endTime = sched?.endTime ?? 0;
              const isPlayingHere =
                !step.disabled &&
                stepDur > 0 &&
                playbackTime >= startTime &&
                playbackTime <= endTime &&
                playbackTime > 0;

              const isDropTarget =
                dragOverIdx === idx && dragFromIdx !== null && dragFromIdx !== idx;
              const stepSelected =
                selection.kind === "step" && selection.stepId === step.id;
              const selectedActionInStep =
                selection.kind === "action" && selection.stepId === step.id
                  ? selection.actionId
                  : null;
              const hasStepError = errorStepId === step.id;

              return (
                <div
                  key={step.id}
                  className={`relative flex items-stretch shrink-0 ${
                    isDropTarget
                      ? "before:content-[''] before:absolute before:-left-1.5 before:top-1 before:bottom-1 before:w-1 before:rounded-full before:bg-primary"
                      : ""
                  }`}
                >
                  {isExpanded ? (
                    step.kind === "wait" ? (
                      <WaitColumn
                        step={step}
                        stepIndex={idx}
                        totalSteps={document.timeline.length}
                        selected={stepSelected}
                        onSelect={() => {
                          selectStep(step.id);
                          requestSeek(startTime);
                        }}
                        onDragStart={handleDragStart(idx)}
                        onDragOver={handleDragOver(idx)}
                        onDrop={handleDrop(idx)}
                        onDragEnd={handleDragEnd}
                        onKeyMove={(dir) => moveStep(step.id, dir)}
                      />
                    ) : (
                      <SceneColumn
                        document={document}
                        step={step}
                        stepIndex={idx}
                        totalSteps={document.timeline.length}
                        shotNumber={shotNumbers[idx] ?? idx + 1}
                        duration={stepDur}
                        selectedStep={stepSelected}
                        selectedActionId={selectedActionInStep}
                        hasError={hasStepError}
                        diagnostics={compiled.diagnostics}
                        onSelectStep={() => {
                          if (step.actions.length > 0) {
                            selectAction(step.id, step.actions[0].id);
                          } else {
                            selectStep(step.id);
                          }
                          requestSeek(startTime);
                        }}
                        onSelectAction={(actId) => {
                          selectAction(step.id, actId);
                          requestSeek(startTime);
                        }}
                        onDragStart={handleDragStart(idx)}
                        onDragOver={handleDragOver(idx)}
                        onDrop={handleDrop(idx)}
                        onDragEnd={handleDragEnd}
                        onKeyMove={(dir) => moveStep(step.id, dir)}
                      />
                    )
                  ) : (
                    <SceneCard
                      document={document}
                      step={step}
                      stepIndex={idx}
                      totalSteps={document.timeline.length}
                      shotNumber={shotNumbers[idx]}
                      duration={stepDur}
                      selected={stepSelected || selectedActionInStep !== null}
                      isCurrentPlayback={isPlayingHere}
                      renderBadge={getShotRenderBadge(step.id)}
                      hasError={hasStepError}
                      onSelect={() => {
                        selectStep(step.id);
                        requestSeek(startTime);
                      }}
                      onDragStart={handleDragStart(idx)}
                      onDragOver={handleDragOver(idx)}
                      onDrop={handleDrop(idx)}
                      onDragEnd={handleDragEnd}
                      onKeyMove={(dir) => moveStep(step.id, dir)}
                    />
                  )}
                </div>
              );
            })}

            {/* Trailing Dashed '+ Add shot' Card (`step1.png`, `rendering.png`, `done.png`) */}
            <button
              type="button"
              onClick={handleAddShot}
              className="w-[84px] shrink-0 rounded-ms-md border-[1.5px] border-dashed border-ms-line-strong hover:border-primary hover:bg-primary-25/50 text-ms-muted hover:text-primary-600 flex flex-col items-center justify-center gap-1 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span className="text-[11.5px] font-bold">
                {t("storyboardAddShot")}
              </span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
