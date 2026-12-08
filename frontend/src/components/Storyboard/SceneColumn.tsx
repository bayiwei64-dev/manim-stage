import React, { useState } from "react";
import { GripVertical, Play, Plus } from "lucide-react";
import type { Diagnostic, PlayStep, SceneDocument } from "../../core";
import { getFriendlyAnimName, useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { ActionChip } from "./ActionChip";
import { ParallelComposer } from "./ParallelComposer";
import { SceneMenu } from "./SceneMenu";
import { SceneThumb } from "./SceneThumb";

export interface SceneColumnProps {
  document: SceneDocument;
  step: PlayStep;
  stepIndex: number;
  totalSteps: number;
  shotNumber: number;
  duration: number;
  selectedStep: boolean;
  selectedActionId: string | null;
  hasError: boolean;
  diagnostics: Diagnostic[];
  onSelectStep: () => void;
  onSelectAction: (actionId: string) => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  onKeyMove: (direction: "up" | "down") => void;
}

/**
 * Concept A expanded Storyboard column for Step 2 (`step2.png`, §5.16):
 * 172px column with drag grip ⋮⋮, shot number + duration + quick preview ▶ + ⋯ menu,
 * 52px live SceneThumb, double-click renameable label, 'Together' badge when parallel,
 * stacked ActionChips, and '+ Play together' ParallelComposer.
 */
export const SceneColumn: React.FC<SceneColumnProps> = ({
  document,
  step,
  stepIndex,
  totalSteps,
  shotNumber,
  duration,
  selectedStep,
  selectedActionId,
  hasError,
  diagnostics,
  onSelectStep,
  onSelectAction,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onKeyMove,
}) => {
  const { lang, t } = useI18n();
  const updateStep = useSceneStore((s) => s.updateStep);
  const deleteAction = useSceneStore((s) => s.deleteAction);
  const isPlayground = useWorkbenchStore((s) => s.isPlayground);
  const renderStatus = useWorkbenchStore((s) => s.renderStatus);
  const renderStepPreview = useWorkbenchStore((s) => s.renderStepPreview);

  const [editingLabel, setEditingLabel] = useState(false);
  const [labelDraft, setLabelDraft] = useState(step.label ?? "");
  const [addingParallel, setAddingParallel] = useState(false);

  const isRendering = renderStatus === "queued" || renderStatus === "running";
  const canPreview =
    !isPlayground && !isRendering && !step.disabled && step.actions.length > 0;

  const fallbackLabel = (() => {
    const first = step.actions[0];
    if (!first) return t("timelineEmptyStepHint");
    const obj = document.objects.find((o) => o.id === first.objectId);
    const animName = getFriendlyAnimName(first.type, lang);
    return obj ? `${obj.name} · ${animName}` : animName;
  })();

  const commitLabel = () => {
    setEditingLabel(false);
    const trimmed = labelDraft.trim();
    if (trimmed !== (step.label ?? "")) {
      updateStep(step.id, { label: trimmed || undefined });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (editingLabel) return;
    if (e.altKey && e.key === "ArrowLeft") {
      e.preventDefault();
      onKeyMove("up");
    } else if (e.altKey && e.key === "ArrowRight") {
      e.preventDefault();
      onKeyMove("down");
    }
  };

  const hasSelectedActionInside =
    selectedActionId !== null &&
    step.actions.some((a) => a.id === selectedActionId);

  return (
    <div
      role="listitem"
      data-step-id={step.id}
      draggable={!editingLabel}
      tabIndex={0}
      onClick={onSelectStep}
      onKeyDown={handleKeyDown}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className={`w-[176px] shrink-0 h-full rounded-ms-md border-[1.5px] p-2 flex flex-col gap-1.5 transition-all select-none ${
        step.disabled ? "opacity-55" : ""
      } ${
        hasError
          ? "border-sun bg-sun-50/30"
          : selectedStep || hasSelectedActionInside
          ? "border-primary-ring bg-primary-25/35 shadow-sm"
          : "border-ms-line bg-ms-surface-2 hover:border-primary-ring/70"
      }`}
    >
      {/* Header row: [Grip + Preview ▶ + Shot N + Duration] left, [Menu ⋯] right */}
      <div className="flex items-center justify-between gap-1 shrink-0 min-w-0">
        <div className="flex items-center gap-1 min-w-0">
          <GripVertical
            aria-hidden="true"
            className="w-3.5 h-3.5 text-ms-decor cursor-grab active:cursor-grabbing shrink-0"
          />
          <button
            type="button"
            disabled={!canPreview}
            aria-label={t("shotMenuPreview")}
            title={
              isPlayground
                ? t("stagePlaygroundBanner")
                : t("shotMenuPreview")
            }
            onClick={(e) => {
              e.stopPropagation();
              void renderStepPreview(step.id);
            }}
            className="w-5 h-5 rounded flex items-center justify-center text-ms-muted hover:text-primary-600 hover:bg-primary-50 disabled:opacity-35 transition-colors shrink-0"
          >
            <Play className="w-3 h-3 fill-current" />
          </button>
          <span className="text-[11.5px] font-extrabold text-primary-600 whitespace-nowrap">
            {t("storyboardShotN", { n: shotNumber })}
          </span>
          <span className="text-[10.5px] font-mono tabular-nums text-ms-muted whitespace-nowrap">
            {duration.toFixed(1)}
            {lang === "en" ? "s" : "秒"}
          </span>
        </div>

        <SceneMenu step={step} index={stepIndex} totalSteps={totalSteps} />
      </div>

      {/* Live miniature canvas thumbnail */}
      <div className="shrink-0">
        <SceneThumb document={document} stepIndex={stepIndex} height={50} />
      </div>

      {/* Renameable Shot Label + Parallel 'Together' pill */}
      <div className="flex items-center justify-between gap-1 shrink-0 px-0.5">
        {editingLabel ? (
          <input
            type="text"
            autoFocus
            value={labelDraft}
            onChange={(e) => setLabelDraft(e.target.value)}
            onBlur={commitLabel}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitLabel();
              if (e.key === "Escape") {
                setEditingLabel(false);
                setLabelDraft(step.label ?? "");
              }
            }}
            className="w-full rounded-md bg-ms-surface border border-primary px-1.5 py-0.5 text-[11.5px] font-bold text-ms-ink outline-none"
          />
        ) : (
          <span
            onDoubleClick={(e) => {
              e.stopPropagation();
              setLabelDraft(step.label ?? "");
              setEditingLabel(true);
            }}
            title={
              lang === "en" ? "Double-click to rename" : "双击重命名"
            }
            className="text-[12px] font-bold text-ms-ink truncate cursor-text"
          >
            {step.label || fallbackLabel}
          </span>
        )}

        {step.actions.length > 1 && (
          <span className="shrink-0 px-1.5 py-0.5 rounded-full bg-mint-50 text-mint-700 text-[10px] font-bold whitespace-nowrap">
            {t("storyboardTogether")}
          </span>
        )}
      </div>

      {/* Action Chips Stack */}
      <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
        {step.actions.length === 0 ? (
          <div className="rounded-ms-sm border border-dashed border-ms-line-strong px-2 py-3 text-center text-[11px] text-ms-faint">
            {t("timelineEmptyStepHint")}
          </div>
        ) : (
          step.actions.map((act) => {
            const targetObj =
              document.objects.find((o) => o.id === act.objectId) ?? null;
            const actDiags = diagnostics.filter(
              (d) => d.actionId === act.id || d.nodeId === act.id
            );
            return (
              <ActionChip
                key={act.id}
                action={act}
                targetObject={targetObj}
                selected={selectedActionId === act.id}
                diagnostics={actDiags}
                onSelect={() => onSelectAction(act.id)}
                onDelete={() => deleteAction(step.id, act.id)}
              />
            );
          })
        )}

        {addingParallel && (
          <ParallelComposer
            step={step}
            onClose={() => setAddingParallel(false)}
          />
        )}
      </div>

      {/* Footer: + Play together button */}
      {!addingParallel && document.objects.length > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setAddingParallel(true);
          }}
          className="shrink-0 w-full py-1.5 rounded-ms-sm border border-dashed border-ms-line-strong hover:border-primary hover:bg-primary-25 text-[11.5px] font-semibold text-ms-muted hover:text-primary-600 inline-flex items-center justify-center gap-1 transition-colors"
        >
          <Plus className="w-3 h-3 shrink-0" />
          <span>{t("storyboardAddParallel").replace(/^[+＋]\s*/, "")}</span>
        </button>
      )}
    </div>
  );
};
