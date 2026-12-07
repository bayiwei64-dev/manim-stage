import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Film,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  ANIMATION_LIST,
  animationRegistry,
  type AnimationType,
  type CompileResult,
} from "../../core";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";

interface TimelinePanelProps {
  compiled: CompileResult;
}

export const TimelinePanel: React.FC<TimelinePanelProps> = ({ compiled }) => {
  const objects = useSceneStore((s) => s.document.objects);
  const timeline = useSceneStore((s) => s.document.timeline);
  const addPlayStep = useSceneStore((s) => s.addPlayStep);
  const addWaitStep = useSceneStore((s) => s.addWaitStep);
  const updateStep = useSceneStore((s) => s.updateStep);
  const deleteStep = useSceneStore((s) => s.deleteStep);
  const moveStep = useSceneStore((s) => s.moveStep);
  const addActionToStep = useSceneStore((s) => s.addActionToStep);
  const deleteAction = useSceneStore((s) => s.deleteAction);

  const { selection, selectAction, selectStep, showToast } = useWorkbenchStore();

  // Inline "+ 并行动画" composer state for a specific PlayStep card
  const [addingStepId, setAddingStepId] = useState<string | null>(null);
  const [draftObjectId, setDraftObjectId] = useState<string>("");
  const [draftAnimType, setDraftAnimType] = useState<AnimationType>("fade_in");

  const objById = useMemo(
    () => new Map(objects.map((o) => [o.id, o])),
    [objects]
  );

  // Diagnostics grouped by actionId and stepId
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

  const totalDuration = useMemo(() => {
    let total = 0;
    for (const step of timeline) {
      if (step.disabled) continue;
      if (step.kind === "wait") {
        total += step.duration;
      } else if (step.actions.length > 0) {
        total += Math.max(...step.actions.map((a) => a.runTime));
      }
    }
    return total;
  }, [timeline]);

  const handleOpenAddAction = (stepId: string) => {
    if (objects.length === 0) {
      showToast("请先从左侧积木库添加至少一个场景对象", "warning");
      return;
    }
    if (addingStepId === stepId) {
      setAddingStepId(null);
      return;
    }
    const defaultObj = objects[objects.length - 1];
    setDraftObjectId(defaultObj.id);
    setDraftAnimType("fade_in");
    setAddingStepId(stepId);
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
      showToast("请先从左侧积木库添加一个对象，再创建动画步骤", "warning");
      return;
    }
    const res = addPlayStep();
    if (res.actionId) {
      selectAction(res.stepId, res.actionId);
    } else {
      selectStep(res.stepId);
    }
  };

  const handleAddWaitStep = () => {
    const id = addWaitStep(1.0);
    selectStep(id);
  };

  const selectedDraftObject = objById.get(draftObjectId);
  const compatibleDraftAnims = ANIMATION_LIST.filter((a) => {
    if (!selectedDraftObject || !a.allowedObjectTypes) return true;
    return a.allowedObjectTypes.includes(selectedDraftObject.type);
  });

  return (
    <section className="h-[220px] shrink-0 bg-[#0F172A] border-t border-slate-400/15 flex flex-col overflow-hidden select-none">
      {/* Timeline Header */}
      <div className="h-10 shrink-0 px-4 border-b border-slate-400/10 bg-[#131C31]/75 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Film className="w-3.5 h-3.5 text-sky-400" />
            <span>分步动画时间轴</span>
          </div>
          <span className="text-[11px] text-slate-400">
            共 <strong className="text-slate-200 font-mono">{timeline.length}</strong> 步
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-amber-300 bg-amber-500/10 border border-amber-400/25 px-2 py-0.5 rounded-full">
            <Clock className="w-3 h-3" />
            预计总时长 {totalDuration.toFixed(1)}s
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleAddPlayStep}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-400/30 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            添加动画步骤
          </button>
          <button
            type="button"
            onClick={handleAddWaitStep}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-[#182235] hover:bg-[#1E2A42] text-amber-300 border border-amber-400/25 transition-colors"
          >
            <Clock className="w-3.5 h-3.5" />
            添加停顿 (Wait)
          </button>
        </div>
      </div>

      {/* Horizontal Scrollable Step Cards */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden px-4 py-3 flex items-stretch gap-2.5">
        {timeline.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 text-xs text-slate-400 gap-2">
            <span>时间轴还是空的 — 点击右上角「添加动画步骤」或从左侧添加积木即可开始编排。</span>
          </div>
        ) : (
          timeline.map((step, index) => {
            const isStepSelected =
              (selection.kind === "step" || selection.kind === "action") &&
              selection.stepId === step.id;
            const isPlay = step.kind === "play";
            const stepDuration = isPlay
              ? step.actions.length > 0
                ? Math.max(...step.actions.map((a) => a.runTime))
                : 0
              : step.duration;

            return (
              <React.Fragment key={step.id}>
                <div
                  onClick={() => selectStep(step.id)}
                  className={`relative shrink-0 rounded-xl border flex flex-col transition-all ${
                    isPlay ? "w-[258px]" : "w-[172px]"
                  } ${
                    step.disabled
                      ? "opacity-50 bg-[#0B1120]/70 border-slate-700/60"
                      : isStepSelected
                      ? "bg-[#162137] border-sky-400/55 shadow-lg shadow-sky-500/10"
                      : "bg-[#131C31] border-slate-400/15 hover:border-slate-400/30"
                  }`}
                >
                  {/* Step Card Header */}
                  <div className="px-2.5 py-1.5 border-b border-slate-400/10 flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                      <span
                        className={`shrink-0 text-[10px] font-mono font-bold px-1.5 py-0.2 rounded ${
                          isPlay
                            ? "bg-sky-500/20 text-sky-300"
                            : "bg-amber-500/20 text-amber-300"
                        }`}
                      >
                        #{index + 1}
                      </span>
                      <input
                        type="text"
                        value={step.label ?? (isPlay ? `步骤 ${index + 1}` : "停顿")}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          updateStep(step.id, { label: e.target.value })
                        }
                        className="min-w-0 flex-1 bg-transparent hover:bg-slate-800/60 focus:bg-[#0B1120] rounded px-1 py-0.5 text-[11px] font-medium text-slate-200 outline-none truncate"
                      />
                    </div>

                    {/* Step Mini Actions: Move Left/Right, Toggle Enable, Delete */}
                    <div
                      className="flex items-center gap-0.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => moveStep(step.id, "up")}
                        title="前移一步"
                        className="p-0.5 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-700/60 disabled:opacity-25"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={index === timeline.length - 1}
                        onClick={() => moveStep(step.id, "down")}
                        title="后移一步"
                        className="p-0.5 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-700/60 disabled:opacity-25"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateStep(step.id, { disabled: !step.disabled })
                        }
                        title={step.disabled ? "启用此步骤" : "暂时跳过此步骤"}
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
                        title="删除此步骤"
                        className="p-0.5 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/15"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Step Card Body */}
                  {isPlay ? (
                    <div className="flex-1 min-h-0 p-2 flex flex-col justify-between gap-1.5 overflow-hidden">
                      <div className="flex-1 overflow-y-auto space-y-1 pr-0.5">
                        {step.actions.length === 0 ? (
                          <div className="text-[11px] text-slate-500 text-center py-3">
                            暂无动画，点击下方添加
                          </div>
                        ) : (
                          step.actions.map((act) => {
                            const obj = objById.get(act.objectId);
                            const animDesc = animationRegistry[act.type];
                            const isActSelected =
                              selection.kind === "action" &&
                              selection.stepId === step.id &&
                              selection.actionId === act.id;
                            const diagSev = actionDiagMap.get(act.id);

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
                                className={`group flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg border text-[11px] cursor-pointer transition-colors ${
                                  isActSelected
                                    ? "bg-sky-500/20 border-sky-400/55 text-white"
                                    : "bg-[#0B1120]/85 border-slate-400/15 hover:border-slate-400/35 text-slate-200"
                                }`}
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{
                                      backgroundColor: obj?.style.color ?? "#64748B",
                                    }}
                                  />
                                  <span className="font-medium truncate max-w-[82px]">
                                    {obj?.name ?? "已删除对象"}
                                  </span>
                                  <span className="text-sky-300/90 truncate">
                                    {animDesc?.displayName ?? act.type}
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
                                    title="移除该动画"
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

                      {/* "+ 并行动画" composer or button */}
                      {addingStepId === step.id ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="rounded-lg bg-[#0B1120] border border-sky-400/40 p-1.5 space-y-1.5"
                        >
                          <div className="grid grid-cols-2 gap-1">
                            <select
                              value={draftObjectId}
                              onChange={(e) => setDraftObjectId(e.target.value)}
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
                                setDraftAnimType(e.target.value as AnimationType)
                              }
                              className="bg-[#131C31] text-[11px] text-slate-200 border border-slate-600/50 rounded px-1 py-0.5 outline-none"
                            >
                              {compatibleDraftAnims.map((a) => (
                                <option key={a.type} value={a.type}>
                                  {a.displayName}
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
                              取消
                            </button>
                            <button
                              type="button"
                              onClick={() => handleConfirmAddAction(step.id)}
                              className="px-2 py-0.5 rounded text-[10px] font-medium bg-sky-500 text-slate-950 hover:bg-sky-400"
                            >
                              加入并行
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between pt-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenAddAction(step.id);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 font-medium transition-colors"
                          >
                            <Plus className="w-3 h-3" />
                            并行动画
                          </button>
                          <span className="text-[10px] font-mono text-slate-500">
                            {stepDuration.toFixed(1)}s
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Wait Step Body */
                    <div
                      className="flex-1 p-2.5 flex flex-col justify-between"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-center gap-1.5 py-2 text-amber-300">
                        <Clock className="w-4 h-4" />
                        <span className="text-base font-mono font-bold">
                          {step.duration.toFixed(1)}s
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <input
                          type="range"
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
            className="w-28 flex-1 rounded-xl border border-dashed border-slate-600/70 hover:border-sky-400/60 bg-[#131C31]/40 hover:bg-sky-500/10 text-slate-400 hover:text-sky-300 text-[11px] font-medium flex items-center justify-center gap-1 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            + 动画步骤
          </button>
          <button
            type="button"
            onClick={handleAddWaitStep}
            className="w-28 flex-1 rounded-xl border border-dashed border-slate-600/70 hover:border-amber-400/60 bg-[#131C31]/40 hover:bg-amber-500/10 text-slate-400 hover:text-amber-300 text-[11px] font-medium flex items-center justify-center gap-1 transition-colors"
          >
            <Clock className="w-3.5 h-3.5" />
            + 停顿 Wait
          </button>
        </div>
      </div>
    </section>
  );
};
