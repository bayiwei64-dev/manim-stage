import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Eraser,
  Eye,
  EyeOff,
  Film,
  GripVertical,
  Play,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  ANIMATION_LIST,
  animationRegistry,
  computeTimelineSchedule,
  getActiveVisualObjectIdsAtEnd,
  objectRegistry,
  type AnimationType,
  type CompileResult,
} from "../../core";
import { getLocalizedAnimationMeta, useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";

interface TimelinePanelProps {
  compiled: CompileResult;
  height?: number;
}

const ANIM_BADGE_CLASSES: Record<AnimationType, string> = {
  write: "text-sky-300 bg-sky-500/15 border-sky-400/25",
  create: "text-sky-300 bg-sky-500/15 border-sky-400/25",
  fade_in: "text-emerald-300 bg-emerald-500/15 border-emerald-400/25",
  grow_from_center: "text-emerald-300 bg-emerald-500/15 border-emerald-400/25",
  transform_matching_tex:
    "text-violet-300 bg-violet-500/15 border-violet-400/30",
  indicate: "text-amber-300 bg-amber-500/15 border-amber-400/30",
  circumscribe: "text-amber-300 bg-amber-500/15 border-amber-400/30",
  move_to: "text-cyan-300 bg-cyan-500/15 border-cyan-400/25",
  shift: "text-cyan-300 bg-cyan-500/15 border-cyan-400/25",
  scale: "text-indigo-300 bg-indigo-500/15 border-indigo-400/30",
  set_color: "text-fuchsia-300 bg-fuchsia-500/15 border-fuchsia-400/30",
  set_value: "text-purple-200 bg-purple-500/20 border-purple-400/40",
  fade_out: "text-rose-300 bg-rose-500/15 border-rose-400/30",
};

function formatCompactTime(sec: number): string {
  const safe = Number.isFinite(sec) && sec > 0 ? sec : 0;
  return `${safe.toFixed(1)}s`;
}

function formatClock(sec: number): string {
  const safe = Number.isFinite(sec) && sec > 0 ? sec : 0;
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  const whole = Math.floor(s);
  const tenth = Math.floor((s - whole) * 10);
  return `${String(m).padStart(2, "0")}:${String(whole).padStart(2, "0")}.${tenth}`;
}

export const TimelinePanel: React.FC<TimelinePanelProps> = ({
  compiled,
  height,
}) => {
  const { lang, t } = useI18n();
  const document = useSceneStore((s) => s.document);
  const objects = document.objects;
  const timeline = document.timeline;

  const addPlayStep = useSceneStore((s) => s.addPlayStep);
  const addWaitStep = useSceneStore((s) => s.addWaitStep);
  const addClearStageStep = useSceneStore((s) => s.addClearStageStep);
  const updateStep = useSceneStore((s) => s.updateStep);
  const deleteStep = useSceneStore((s) => s.deleteStep);
  const moveStep = useSceneStore((s) => s.moveStep);
  const reorderSteps = useSceneStore((s) => s.reorderSteps);
  const duplicateStep = useSceneStore((s) => s.duplicateStep);
  const addActionToStep = useSceneStore((s) => s.addActionToStep);
  const deleteAction = useSceneStore((s) => s.deleteAction);

  const {
    selection,
    selectAction,
    selectStep,
    playbackTime,
    requestSeek,
    videoUrl,
    codeEditUnlocked,
    renderStepPreview,
    renderStepStillFrame,
    showToast,
  } = useWorkbenchStore();

  // Inline "+ Parallel" composer state for a specific PlayStep card
  const [addingStepId, setAddingStepId] = useState<string | null>(null);
  const [draftObjectId, setDraftObjectId] = useState<string>("");
  const [draftAnimType, setDraftAnimType] = useState<AnimationType>("fade_in");

  // HTML5 Drag-and-Drop reordering state
  const [dragFromIndex, setDragFromIndex] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    index: number;
    side: "before" | "after";
  } | null>(null);

  const rulerRef = useRef<HTMLDivElement | null>(null);
  const isRulerScrubbingRef = useRef(false);

  const objById = useMemo(
    () => new Map(objects.map((o) => [o.id, o])),
    [objects]
  );

  const activeVisualIdsAtEnd = useMemo(
    () => getActiveVisualObjectIdsAtEnd(document),
    [document]
  );

  // Diagnostics grouped by actionId
  const actionDiagMap = useMemo(() => {
    const map = new Map<string, "error" | "warning">();
    for (const d of compiled.diagnostics) {
      if (!d.actionId) continue;
      const prev = map.get(d.actionId);
      if (d.severity === "error" || !prev) {
        map.set(d.actionId, d.severity);
      }
    }
    return map;
  }, [compiled.diagnostics]);

  // Exact timeline schedule synced with VideoPlayer
  const schedule = useMemo(() => computeTimelineSchedule(timeline), [timeline]);
  const totalDuration = schedule.totalDuration;

  const scheduleByStepId = useMemo(
    () => new Map(schedule.steps.map((s) => [s.stepId, s])),
    [schedule.steps]
  );

  // Identify currently playing step from playbackTime
  const activePlayingStepId = useMemo(() => {
    if (totalDuration <= 0 || (!videoUrl && playbackTime <= 0)) return null;
    for (const entry of schedule.steps) {
      if (entry.disabled || entry.duration <= 0) continue;
      if (playbackTime >= entry.startTime && playbackTime < entry.endTime) {
        return entry.stepId;
      }
    }
    if (playbackTime >= totalDuration && totalDuration > 0) {
      for (let i = schedule.steps.length - 1; i >= 0; i--) {
        if (!schedule.steps[i].disabled && schedule.steps[i].duration > 0) {
          return schedule.steps[i].stepId;
        }
      }
    }
    return null;
  }, [schedule.steps, totalDuration, playbackTime, videoUrl]);

  // Ruler tick marks (smart interval for clean legibility)
  const rulerTicks = useMemo(() => {
    if (totalDuration <= 0) return [0];
    const step =
      totalDuration <= 8
        ? 1
        : totalDuration <= 20
        ? 2
        : totalDuration <= 50
        ? 5
        : 10;
    const ticks: number[] = [];
    for (let tick = 0; tick <= totalDuration + 1e-6; tick += step) {
      ticks.push(Number(tick.toFixed(2)));
    }
    const last = ticks[ticks.length - 1] ?? 0;
    if (totalDuration - last > step * 0.45) {
      ticks.push(Number(totalDuration.toFixed(1)));
    }
    return ticks;
  }, [totalDuration]);

  const playheadPct =
    totalDuration > 0
      ? Math.min(100, Math.max(0, (playbackTime / totalDuration) * 100))
      : 0;

  const seekFromRulerClientX = useCallback(
    (clientX: number) => {
      if (totalDuration <= 0) return;
      const el = rulerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const frac = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      requestSeek(Number((frac * totalDuration).toFixed(3)));
    },
    [totalDuration, requestSeek]
  );

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (totalDuration <= 0) return;
    e.preventDefault();
    isRulerScrubbingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    seekFromRulerClientX(e.clientX);
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isRulerScrubbingRef.current) return;
    seekFromRulerClientX(e.clientX);
  };

  const handleRulerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isRulerScrubbingRef.current) return;
    isRulerScrubbingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const getCompatibleAnimsForObject = useCallback(
    (objectId: string) => {
      const target = objById.get(objectId);
      if (!target) return ANIMATION_LIST;
      const isNonVisual = Boolean(objectRegistry[target.type]?.isNonVisual);
      return ANIMATION_LIST.filter((a) => {
        if (isNonVisual) return a.type === "set_value";
        if (a.type === "set_value") return false;
        if (!a.allowedObjectTypes) return true;
        return a.allowedObjectTypes.includes(target.type);
      });
    },
    [objById]
  );

  const handleOpenAddAction = (stepId: string) => {
    if (objects.length === 0) {
      showToast(t("toastAddObjFirst"), "warning");
      return;
    }
    if (addingStepId === stepId) {
      setAddingStepId(null);
      return;
    }
    const defaultObj = objects[objects.length - 1];
    const compat = getCompatibleAnimsForObject(defaultObj.id);
    setDraftObjectId(defaultObj.id);
    setDraftAnimType(compat[0]?.type ?? "fade_in");
    setAddingStepId(stepId);
  };

  const handleChangeDraftObject = (nextObjId: string) => {
    setDraftObjectId(nextObjId);
    const compat = getCompatibleAnimsForObject(nextObjId);
    if (!compat.some((a) => a.type === draftAnimType)) {
      setDraftAnimType(compat[0]?.type ?? "fade_in");
    }
  };

  const handleConfirmAddAction = (stepId: string) => {
    if (!draftObjectId) return;
    const actionId = addActionToStep(stepId, draftObjectId, draftAnimType);
    setAddingStepId(null);
    if (actionId) {
      selectAction(stepId, actionId);
    }
  };

  const handleAddPlayStep = () => {
    if (objects.length === 0) {
      showToast(t("toastAddObjFirst"), "warning");
      return;
    }
    const res = addPlayStep(undefined, lang);
    if (res.actionId) {
      selectAction(res.stepId, res.actionId);
    } else {
      selectStep(res.stepId);
    }
  };

  const handleAddWaitStep = () => {
    const id = addWaitStep(1.0, lang);
    selectStep(id);
  };

  const handleClearStage = () => {
    const res = addClearStageStep(lang);
    if (res.added && res.stepId) {
      selectStep(res.stepId);
      showToast(t("toastClearStageAdded", { count: res.count }), "success");
    } else {
      showToast(t("toastClearStageEmpty"), "info");
    }
  };

  const handleDuplicateStep = (stepId: string) => {
    const newId = duplicateStep(stepId, lang);
    if (newId) {
      selectStep(newId);
      showToast(t("timelineDuplicateStep"), "success");
    }
  };

  const handleStepDragStart = (
    e: React.DragEvent<HTMLDivElement>,
    index: number
  ) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "SELECT")) {
      e.preventDefault();
      return;
    }
    setDragFromIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(index));
  };

  const handleStepDragOver = (
    e: React.DragEvent<HTMLDivElement>,
    index: number
  ) => {
    if (dragFromIndex === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const rect = e.currentTarget.getBoundingClientRect();
    const side: "before" | "after" =
      e.clientX < rect.left + rect.width / 2 ? "before" : "after";
    setDropTarget((prev) =>
      prev && prev.index === index && prev.side === side
        ? prev
        : { index, side }
    );
  };

  const handleStepDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (dragFromIndex !== null && dropTarget !== null) {
      let toIndex =
        dropTarget.side === "before" ? dropTarget.index : dropTarget.index + 1;
      if (dragFromIndex < toIndex) {
        toIndex -= 1;
      }
      toIndex = Math.max(0, Math.min(timeline.length - 1, toIndex));
      if (toIndex !== dragFromIndex) {
        reorderSteps(dragFromIndex, toIndex);
      }
    }
    setDragFromIndex(null);
    setDropTarget(null);
  };

  const handleStepDragEnd = () => {
    setDragFromIndex(null);
    setDropTarget(null);
  };

  const compatibleDraftAnims = getCompatibleAnimsForObject(draftObjectId);

  return (
    <section
      style={height ? { height: `${height}px` } : undefined}
      className={`${
        height ? "" : "h-[224px]"
      } shrink-0 bg-[#0F172A] border-t border-slate-400/15 flex flex-col overflow-hidden select-none`}
    >
      {/* Timeline Header */}
      <div className="h-9 shrink-0 px-3.5 border-b border-slate-400/10 bg-[#131C31]/80 flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 shrink-0 whitespace-nowrap">
            <Film className="w-3.5 h-3.5 text-sky-400" />
            <span>{t("timelineTitle")}</span>
          </div>
          <span className="text-[11px] text-slate-400 hidden sm:inline shrink-0 whitespace-nowrap">
            {t("timelineStepsCount", { count: timeline.length })}
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-cyan-200 bg-cyan-500/10 border border-cyan-400/25 px-2 py-0.5 rounded-full tabular-nums shrink-0 whitespace-nowrap">
            <Clock className="w-3 h-3 text-cyan-400" />
            <span>{formatClock(playbackTime)}</span>
            <span className="text-slate-500">/</span>
            <span className="text-amber-300">{formatClock(totalDuration)}</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* One-Click Clear Stage Macro */}
          <button
            type="button"
            disabled={activeVisualIdsAtEnd.length === 0}
            onClick={handleClearStage}
            title={
              activeVisualIdsAtEnd.length > 0
                ? t("timelineClearStageTip")
                : t("timelineClearStageEmptyTip")
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-rose-500/12 hover:bg-rose-500/22 text-rose-200 border border-rose-400/30 disabled:opacity-35 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            <Eraser className="w-3.5 h-3.5 text-rose-300" />
            <span>{t("timelineClearStage")}</span>
            {activeVisualIdsAtEnd.length > 0 && (
              <span className="font-mono text-[10px] px-1 rounded bg-rose-500/20 text-rose-200">
                {activeVisualIdsAtEnd.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleAddPlayStep}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-400/30 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {t("timelineAddPlay")}
          </button>

          <button
            type="button"
            onClick={handleAddWaitStep}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#182235] hover:bg-[#1E2A42] text-amber-300 border border-amber-400/25 transition-colors whitespace-nowrap"
          >
            <Clock className="w-3.5 h-3.5" />
            {t("timelineAddWait")}
          </button>
        </div>
      </div>

      {/* Top Proportional Time Ruler + Interactive Live Playhead */}
      <div className="h-7 shrink-0 px-4 bg-[#0B1120]/90 border-b border-slate-400/10 flex items-center">
        <div
          ref={rulerRef}
          onPointerDown={handleRulerPointerDown}
          onPointerMove={handleRulerPointerMove}
          onPointerUp={handleRulerPointerUp}
          title={
            totalDuration > 0
              ? t("timelineSeekHere", { sec: playbackTime.toFixed(1) })
              : t("timelineEmpty")
          }
          className={`relative w-full h-full flex flex-col justify-between py-0.5 touch-none ${
            totalDuration > 0 ? "cursor-ew-resize" : "opacity-50"
          }`}
        >
          {/* Tick labels */}
          <div className="relative h-3 text-[9px] font-mono text-slate-500 pointer-events-none">
            {rulerTicks.map((tick) => {
              const pct =
                totalDuration > 0
                  ? Math.min(100, Math.max(0, (tick / totalDuration) * 100))
                  : 0;
              return (
                <span
                  key={tick}
                  style={{
                    left: `${pct}%`,
                    transform:
                      pct <= 2
                        ? "translateX(0%)"
                        : pct >= 98
                        ? "translateX(-100%)"
                        : "translateX(-50%)",
                  }}
                  className="absolute top-0 whitespace-nowrap"
                >
                  {Number.isInteger(tick) ? `${tick}s` : `${tick.toFixed(1)}s`}
                </span>
              );
            })}
          </div>

          {/* Proportional Step Duration Strip */}
          <div className="relative h-2 w-full rounded-full bg-slate-800/90 overflow-hidden flex gap-[1px]">
            {totalDuration > 0 ? (
              schedule.steps.map((entry, idx) => {
                if (entry.disabled || entry.duration <= 0) return null;
                const step = timeline[idx];
                const widthPct = (entry.duration / totalDuration) * 100;
                const isPlaying = entry.stepId === activePlayingStepId;
                const isSel =
                  (selection.kind === "step" || selection.kind === "action") &&
                  selection.stepId === entry.stepId;
                const isWait = step?.kind === "wait";
                return (
                  <div
                    key={entry.stepId}
                    style={{ width: `${widthPct}%` }}
                    className={`h-full transition-colors ${
                      isPlaying
                        ? "bg-cyan-400/80"
                        : isSel
                        ? isWait
                          ? "bg-amber-400/70"
                          : "bg-sky-400/65"
                        : isWait
                        ? "bg-amber-500/35"
                        : "bg-sky-500/35"
                    }`}
                  />
                );
              })
            ) : (
              <div className="w-full h-full bg-slate-800/60" />
            )}
          </div>

          {/* Live Playhead Needle */}
          {totalDuration > 0 && (
            <div
              style={{ left: `${playheadPct}%` }}
              className="absolute top-0 bottom-0 -translate-x-1/2 pointer-events-none z-10 flex flex-col items-center"
            >
              <div className="w-2.5 h-2 rounded-b-sm bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.95)]" />
              <div className="w-[1.5px] flex-1 bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.85)]" />
            </div>
          )}
        </div>
      </div>

      {/* Horizontal Scrollable Step Cards with Drag-and-Drop Reordering */}
      <div
        className="flex-1 min-h-0 overflow-x-auto overflow-y-hidden px-3.5 py-2 flex items-stretch gap-2.5"
        onDragOver={(e) => {
          if (dragFromIndex !== null) e.preventDefault();
        }}
        onDrop={handleStepDrop}
      >
        {timeline.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 text-xs text-slate-400 gap-2 px-4 text-center">
            <span>{t("timelineEmpty")}</span>
          </div>
        ) : (
          timeline.map((step, index) => {
            const isStepSelected =
              (selection.kind === "step" || selection.kind === "action") &&
              selection.stepId === step.id;
            const isPlay = step.kind === "play";
            const sched = scheduleByStepId.get(step.id);
            const stepDuration = sched
              ? sched.duration
              : isPlay
              ? step.actions.length > 0
                ? Math.max(...step.actions.map((a) => a.runTime))
                : 0
              : step.duration;

            const isPlayingThisStep = step.id === activePlayingStepId;
            const stepProgressPct =
              isPlayingThisStep && sched && sched.duration > 0
                ? Math.min(
                    100,
                    Math.max(
                      0,
                      ((playbackTime - sched.startTime) / sched.duration) * 100
                    )
                  )
                : 0;

            const isDraggingThis = dragFromIndex === index;
            const showDropBefore =
              dropTarget?.index === index &&
              dropTarget.side === "before" &&
              dragFromIndex !== null &&
              dragFromIndex !== index &&
              dragFromIndex !== index - 1;
            const showDropAfter =
              dropTarget?.index === index &&
              dropTarget.side === "after" &&
              dragFromIndex !== null &&
              dragFromIndex !== index &&
              dragFromIndex !== index + 1;

            // Per-step preview & still-PNG guard: strictly disabled when disabled, empty, or free-code mode
            const canStepPreview =
              isPlay &&
              !step.disabled &&
              step.actions.length > 0 &&
              !codeEditUnlocked;
            const previewDisabledReason = codeEditUnlocked
              ? t("timelineFreeCodeDisabledTip")
              : t("timelineStepDisabledTip");

            const defaultStepLabel = isPlay
              ? lang === "en"
                ? `Step ${index + 1}`
                : `步骤 ${index + 1}`
              : t("timelineAddWait");

            return (
              <React.Fragment key={step.id}>
                <div
                  draggable
                  onDragStart={(e) => handleStepDragStart(e, index)}
                  onDragOver={(e) => handleStepDragOver(e, index)}
                  onDragEnd={handleStepDragEnd}
                  onClick={() => selectStep(step.id)}
                  className={`relative shrink-0 rounded-xl border flex flex-col transition-all overflow-visible ${
                    isPlay ? "w-[272px]" : "w-[178px]"
                  } ${isDraggingThis ? "opacity-40 scale-[0.98]" : ""} ${
                    step.disabled
                      ? "opacity-50 bg-[#0B1120]/70 border-slate-700/60"
                      : isPlayingThisStep
                      ? "bg-[#12243B] border-cyan-400/80 shadow-[0_0_18px_rgba(34,211,238,0.22)]"
                      : isStepSelected
                      ? "bg-[#162137] border-sky-400/60 shadow-lg shadow-sky-500/10"
                      : "bg-[#131C31] border-slate-400/15 hover:border-slate-400/35"
                  }`}
                >
                  {/* Crisp Cyan Drop Indicator Lines */}
                  {showDropBefore && (
                    <div className="absolute -left-[7px] top-1 bottom-1 w-[3px] rounded-full bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.95)] pointer-events-none z-20" />
                  )}
                  {showDropAfter && (
                    <div className="absolute -right-[7px] top-1 bottom-1 w-[3px] rounded-full bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.95)] pointer-events-none z-20" />
                  )}

                  {/* Step Card Header */}
                  <div className="px-2 py-1 border-b border-slate-400/10 flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 min-w-0 flex-1">
                      <span
                        title={
                          lang === "en"
                            ? "Drag to reorder step"
                            : "拖拽调整步骤顺序"
                        }
                        className="text-slate-500 hover:text-slate-300 cursor-grab active:cursor-grabbing shrink-0"
                      >
                        <GripVertical className="w-3 h-3" />
                      </span>
                      <span
                        className={`shrink-0 text-[10px] font-mono font-bold px-1 py-0.2 rounded ${
                          isPlayingThisStep
                            ? "bg-cyan-400/25 text-cyan-200"
                            : isPlay
                            ? "bg-sky-500/20 text-sky-300"
                            : "bg-amber-500/20 text-amber-300"
                        }`}
                      >
                        #{index + 1}
                      </span>
                      <input
                        type="text"
                        draggable={false}
                        value={step.label ?? defaultStepLabel}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          updateStep(step.id, { label: e.target.value })
                        }
                        className="min-w-0 flex-1 bg-transparent hover:bg-slate-800/60 focus:bg-[#0B1120] rounded px-1 py-0.5 text-[11px] font-medium text-slate-200 outline-none truncate"
                      />
                    </div>

                    {/* Step Mini Actions: Move Left/Right, Duplicate, Toggle Enable, Delete */}
                    <div
                      className="flex items-center gap-0.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => moveStep(step.id, "up")}
                        title={t("timelineMoveLeft")}
                        className="p-0.5 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-700/60 disabled:opacity-25"
                      >
                        <ChevronLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={index === timeline.length - 1}
                        onClick={() => moveStep(step.id, "down")}
                        title={t("timelineMoveRight")}
                        className="p-0.5 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-700/60 disabled:opacity-25"
                      >
                        <ChevronRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateStep(step.id)}
                        title={t("timelineDuplicateStep")}
                        className="p-0.5 rounded text-slate-400 hover:text-sky-300 hover:bg-slate-700/60"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateStep(step.id, { disabled: !step.disabled })
                        }
                        title={
                          step.disabled
                            ? t("timelineEnableStep")
                            : t("timelineDisableStep")
                        }
                        className="p-0.5 rounded text-slate-400 hover:text-sky-300 hover:bg-slate-700/60"
                      >
                        {step.disabled ? (
                          <EyeOff className="w-3 h-3 text-slate-500" />
                        ) : (
                          <Eye className="w-3 h-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteStep(step.id)}
                        title={t("timelineDeleteStep")}
                        className="p-0.5 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/15"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Step Card Body */}
                  {isPlay ? (
                    <div className="flex-1 min-h-0 px-2 py-1.5 flex flex-col justify-between gap-1 overflow-hidden">
                      <div className="flex-1 overflow-y-auto space-y-1 pr-0.5">
                        {step.actions.length === 0 ? (
                          <div className="text-[11px] text-slate-500 text-center py-2">
                            {t("timelineEmptyStepHint")}
                          </div>
                        ) : (
                          step.actions.map((act) => {
                            const obj = objById.get(act.objectId);
                            const animDesc = animationRegistry[act.type];
                            const animLabel = animDesc
                              ? getLocalizedAnimationMeta(animDesc, lang).displayName
                              : act.type;
                            const isActSelected =
                              selection.kind === "action" &&
                              selection.stepId === step.id &&
                              selection.actionId === act.id;
                            const diagSev = actionDiagMap.get(act.id);
                            const badgeCls =
                              ANIM_BADGE_CLASSES[act.type] ??
                              "text-sky-300 bg-sky-500/15 border-sky-400/25";

                            return (
                              <div
                                key={act.id}
                                role="button"
                                tabIndex={0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  selectAction(step.id, act.id);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    selectAction(step.id, act.id);
                                  }
                                }}
                                className={`group flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg border text-[11px] cursor-pointer transition-colors ${
                                  isActSelected
                                    ? "bg-sky-500/20 border-sky-400/55 text-white"
                                    : "bg-[#0B1120]/85 border-slate-400/15 hover:border-slate-400/35 text-slate-200"
                                }`}
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{
                                      backgroundColor:
                                        act.type === "set_value"
                                          ? "#A855F7"
                                          : obj?.style.color ?? "#64748B",
                                    }}
                                  />
                                  <span className="font-medium truncate max-w-[78px]">
                                    {obj?.name ?? t("timelineDeletedObj")}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.2 rounded border text-[10px] truncate ${badgeCls}`}
                                  >
                                    {animLabel}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  {diagSev === "error" && (
                                    <AlertCircle className="w-3 h-3 text-rose-400" />
                                  )}
                                  {diagSev === "warning" && (
                                    <AlertTriangle className="w-3 h-3 text-amber-400" />
                                  )}
                                  <span className="font-mono text-[10px] text-slate-400">
                                    {act.runTime.toFixed(1)}s
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      deleteAction(step.id, act.id);
                                    }}
                                    title={t("timelineDeleteStep")}
                                    className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-400 transition-opacity"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {/* "+ Parallel" composer OR bottom bar with Per-Step Preview / Still PNG / Timestamp Seek */}
                      {addingStepId === step.id ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="rounded-lg bg-[#0B1120] border border-sky-400/40 p-1.5 space-y-1"
                        >
                          <div className="grid grid-cols-2 gap-1">
                            <select
                              value={draftObjectId}
                              onChange={(e) =>
                                handleChangeDraftObject(e.target.value)
                              }
                              className="bg-[#131C31] text-[11px] text-slate-200 border border-slate-600/50 rounded px-1 py-0.5 outline-none"
                            >
                              {objects.map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.name}
                                </option>
                              ))}
                            </select>
                            <select
                              value={draftAnimType}
                              onChange={(e) =>
                                setDraftAnimType(
                                  e.target.value as AnimationType
                                )
                              }
                              className="bg-[#131C31] text-[11px] text-slate-200 border border-slate-600/50 rounded px-1 py-0.5 outline-none"
                            >
                              {compatibleDraftAnims.map((a) => (
                                <option key={a.type} value={a.type}>
                                  {getLocalizedAnimationMeta(a, lang).displayName}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setAddingStepId(null)}
                              className="px-2 py-0.5 rounded text-[10px] text-slate-400 hover:text-slate-200"
                            >
                              {t("timelineCancel")}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleConfirmAddAction(step.id)}
                              className="px-2 py-0.5 rounded text-[10px] font-medium bg-sky-500 text-slate-950 hover:bg-sky-400"
                            >
                              {t("timelineJoinParallel")}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-1 pt-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenAddAction(step.id);
                            }}
                            className="inline-flex items-center gap-0.5 text-[11px] text-sky-400 hover:text-sky-300 font-medium transition-colors whitespace-nowrap"
                          >
                            <Plus className="w-3 h-3" />
                            {t("timelineAddParallel")}
                          </button>

                          <div
                            className="flex items-center gap-1 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {/* Per-Step Fast Preview button */}
                            <button
                              type="button"
                              disabled={!canStepPreview}
                              onClick={() => void renderStepPreview(step.id)}
                              title={
                                canStepPreview
                                  ? t("timelinePreviewStep")
                                  : previewDisabledReason
                              }
                              className="p-1 rounded-md bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-400/30 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                            >
                              <Play className="w-2.5 h-2.5 fill-current" />
                            </button>

                            {/* Per-Step Still-Frame PNG button */}
                            <button
                              type="button"
                              disabled={!canStepPreview}
                              onClick={() => void renderStepStillFrame(step.id)}
                              title={
                                canStepPreview
                                  ? t("timelineStillPng")
                                  : previewDisabledReason
                              }
                              className="p-1 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-400/30 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                            >
                              <Camera className="w-2.5 h-2.5" />
                            </button>

                            {/* Timestamp seek pill */}
                            {sched && !sched.disabled && sched.duration > 0 ? (
                              <button
                                type="button"
                                onClick={() => requestSeek(sched.startTime)}
                                title={t("timelineSeekHere", {
                                  sec: sched.startTime.toFixed(1),
                                })}
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md font-mono text-[10px] transition-colors ${
                                  isPlayingThisStep
                                    ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/40"
                                    : "bg-[#0B1120]/80 text-slate-400 hover:text-cyan-200 hover:bg-cyan-500/15 border border-slate-700/70"
                                }`}
                              >
                                {formatCompactTime(sched.startTime)}–
                                {formatCompactTime(sched.endTime)}
                              </button>
                            ) : (
                              <span className="text-[10px] font-mono text-slate-500">
                                {stepDuration.toFixed(1)}s
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Wait Step Body */
                    <div
                      className="flex-1 min-h-0 px-2.5 py-1.5 flex flex-col justify-between gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1 text-amber-300">
                          <Clock className="w-3.5 h-3.5" />
                          <span className="text-sm font-mono font-bold">
                            {step.duration.toFixed(1)}s
                          </span>
                        </div>
                        {sched && !sched.disabled && sched.duration > 0 && (
                          <button
                            type="button"
                            onClick={() => requestSeek(sched.startTime)}
                            title={t("timelineSeekHere", {
                              sec: sched.startTime.toFixed(1),
                            })}
                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-mono text-[9px] transition-colors ${
                              isPlayingThisStep
                                ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/40"
                                : "bg-[#0B1120]/80 text-slate-400 hover:text-cyan-200 border border-slate-700/70"
                            }`}
                          >
                            <Play className="w-2 h-2 fill-current" />
                            {formatCompactTime(sched.startTime)}
                          </button>
                        )}
                      </div>

                      <div className="space-y-1">
                        <input
                          type="range"
                          draggable={false}
                          min={0.2}
                          max={5}
                          step={0.1}
                          value={step.duration}
                          onChange={(e) =>
                            updateStep(step.id, {
                              duration: Number(e.target.value),
                            })
                          }
                          className="w-full studio-slider"
                        />
                        <div className="flex items-center gap-1">
                          {[0.5, 1.0, 2.0].map((sec) => (
                            <button
                              key={sec}
                              type="button"
                              onClick={() =>
                                updateStep(step.id, { duration: sec })
                              }
                              className={`flex-1 py-0.5 rounded text-[10px] font-mono border transition-colors ${
                                step.duration === sec
                                  ? "bg-amber-500/20 text-amber-200 border-amber-400/40"
                                  : "bg-[#0B1120] text-slate-400 border-slate-700 hover:text-slate-200"
                              }`}
                            >
                              {sec}s
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Animated Playhead Progress Fill Bar inside currently playing step */}
                  {isPlayingThisStep && (
                    <div className="h-[3px] w-full bg-slate-800/80 rounded-b-xl overflow-hidden shrink-0">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-400 via-sky-300 to-cyan-300 transition-[width] duration-75"
                        style={{ width: `${stepProgressPct}%` }}
                      />
                    </div>
                  )}
                </div>

                {/* Flow connector arrow between steps */}
                {index < timeline.length - 1 && (
                  <div className="flex items-center text-slate-600 shrink-0">
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                )}
              </React.Fragment>
            );
          })
        )}

        {/* Quick-add cards at the end of track */}
        <div className="shrink-0 flex flex-col gap-1.5 justify-center pl-1">
          <button
            type="button"
            onClick={handleAddPlayStep}
            className="w-24 flex-1 rounded-xl border border-dashed border-slate-600/70 hover:border-sky-400/60 bg-[#131C31]/40 hover:bg-sky-500/10 text-slate-400 hover:text-sky-300 text-[11px] font-medium flex items-center justify-center gap-1 transition-colors whitespace-nowrap px-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            + {t("timelineAddPlay")}
          </button>
          <button
            type="button"
            onClick={handleAddWaitStep}
            className="w-24 flex-1 rounded-xl border border-dashed border-slate-600/70 hover:border-amber-400/60 bg-[#131C31]/40 hover:bg-amber-500/10 text-slate-400 hover:text-amber-300 text-[11px] font-medium flex items-center justify-center gap-1 transition-colors whitespace-nowrap px-1.5"
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            + {t("timelineAddWait")}
          </button>
        </div>
      </div>
    </section>
  );
};
