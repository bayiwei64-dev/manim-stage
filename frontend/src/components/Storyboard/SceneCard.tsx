import React from "react";
import { AlertCircle, Check, Clock } from "lucide-react";
import type { SceneDocument, TimelineStep } from "../../core";
import { getFriendlyAnimName, useI18n } from "../../i18n";
import { SceneMenu } from "./SceneMenu";
import { SceneThumb } from "./SceneThumb";

export type ShotRenderBadgeState = "idle" | "done" | "rendering" | "queued";

export interface SceneCardProps {
  document: SceneDocument;
  step: TimelineStep;
  stepIndex: number;
  totalSteps: number;
  /** 1-based play-shot number (null for wait steps) */
  shotNumber: number | null;
  duration: number;
  selected: boolean;
  isCurrentPlayback: boolean;
  renderBadge: ShotRenderBadgeState;
  hasError: boolean;
  onSelect: () => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  onKeyMove: (direction: "up" | "down") => void;
}

/**
 * Concept A compact Storyboard card used in Steps 1 & 3 (`step1.png`, `rendering.png`, `done.png`, `error.png`):
 * 170px play card with live SceneThumb, status pill, shot number, duration, and label;
 * or 84px dashed Wait card.
 */
export const SceneCard: React.FC<SceneCardProps> = ({
  document,
  step,
  stepIndex,
  totalSteps,
  shotNumber,
  duration,
  selected,
  isCurrentPlayback,
  renderBadge,
  hasError,
  onSelect,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onKeyMove,
}) => {
  const { lang, t } = useI18n();

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.altKey && e.key === "ArrowLeft") {
      e.preventDefault();
      onKeyMove("up");
    } else if (e.altKey && e.key === "ArrowRight") {
      e.preventDefault();
      onKeyMove("down");
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect();
    }
  };

  // Compact Wait Card (84px dashed)
  if (step.kind === "wait") {
    return (
      <div
        role="listitem"
        data-step-id={step.id}
        draggable
        tabIndex={0}
        onClick={onSelect}
        onKeyDown={handleKeyDown}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDrop={onDrop}
        onDragEnd={onDragEnd}
        className={`group relative w-[86px] shrink-0 rounded-ms-md border-[1.5px] border-dashed p-2 flex flex-col items-center justify-center gap-1 cursor-pointer transition-all select-none ${
          step.disabled ? "opacity-50" : ""
        } ${
          selected
            ? "bg-primary-50/70 border-primary text-primary-700"
            : isCurrentPlayback
            ? "bg-peach-50/50 border-peach-700/60"
            : "bg-ms-sunken/70 border-ms-line-strong hover:border-primary-ring hover:bg-primary-25/40"
        }`}
      >
        <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <SceneMenu step={step} index={stepIndex} totalSteps={totalSteps} />
        </div>
        <Clock className="w-4 h-4 text-ms-muted" />
        <span className="text-[11.5px] font-bold text-ms-ink truncate max-w-full">
          {step.label || t("waitTitle")}
        </span>
        <span className="text-[11px] font-mono tabular-nums text-ms-muted">
          {step.duration.toFixed(1)}
          {lang === "en" ? "s" : " 秒"}
        </span>
      </div>
    );
  }

  // Derived title when step.label isn't explicitly set
  const fallbackLabel = (() => {
    const first = step.actions[0];
    if (!first) return t("timelineEmptyStepHint");
    const obj = document.objects.find((o) => o.id === first.objectId);
    const animName = getFriendlyAnimName(first.type, lang);
    return obj ? `${obj.name} · ${animName}` : animName;
  })();

  const cardLabel = step.label || fallbackLabel;
  const durLabel = `${duration.toFixed(1)}${lang === "en" ? "s" : " 秒"}`;

  const borderStyle = hasError
    ? "border-sun bg-sun-50/35 ring-2 ring-sun/35"
    : renderBadge === "rendering"
    ? "border-primary bg-primary-25/50 ring-2 ring-primary-ring/50"
    : selected
    ? "border-primary bg-primary-25/40 shadow-sm"
    : isCurrentPlayback
    ? "border-peach-700/75 bg-peach-50/25"
    : "border-ms-line bg-ms-surface hover:border-primary-ring";

  return (
    <div
      role="listitem"
      data-step-id={step.id}
      draggable
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={handleKeyDown}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className={`group relative w-[170px] h-full shrink-0 rounded-ms-md border-[1.5px] p-1.5 flex flex-col gap-1 cursor-pointer transition-all select-none ${
        step.disabled ? "opacity-55" : ""
      } ${borderStyle}`}
    >
      {/* Top-right status badge (rendering / queued / error / skipped) */}
      <div className="absolute -top-2 right-2 z-10 flex items-center gap-1">
        {hasError && (
          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-sun text-ms-ink text-[10px] font-extrabold shadow-sm">
            <AlertCircle className="w-3 h-3" />
          </span>
        )}
        {!hasError && renderBadge === "rendering" && (
          <span className="px-2 py-0.5 rounded-full bg-primary text-white text-[10px] font-bold shadow-sm">
            {t("shotBadgeRendering")}
          </span>
        )}
        {!hasError && renderBadge === "queued" && (
          <span className="px-2 py-0.5 rounded-full bg-ms-sunken text-ms-muted border border-ms-line text-[10px] font-semibold shadow-sm">
            {t("shotBadgeQueued")}
          </span>
        )}
        {step.disabled && (
          <span className="px-2 py-0.5 rounded-full bg-ms-sunken text-ms-muted border border-ms-line text-[10px] font-semibold">
            {t("shotBadgeSkipped")}
          </span>
        )}
      </div>

      {/* Live miniature canvas thumb (scales cleanly at 1280x720) + hover menu */}
      <div className="relative flex-1 min-h-[34px] max-h-[62px]">
        <SceneThumb
          document={document}
          stepIndex={stepIndex}
          height={null}
          className="h-full"
        />
        <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity bg-ms-surface/90 rounded-md shadow-sm">
          <SceneMenu step={step} index={stepIndex} totalSteps={totalSteps} />
        </div>
      </div>

      {/* Shot number & duration row */}
      <div className="shrink-0 flex items-center justify-between gap-1 px-0.5">
        <span
          className={`inline-flex items-center gap-1 text-[11.5px] font-bold ${
            hasError
              ? "text-sun-800"
              : renderBadge === "done"
              ? "text-mint-700"
              : renderBadge === "rendering" || selected
              ? "text-primary-600"
              : "text-ms-muted"
          }`}
        >
          {renderBadge === "done" && !hasError && (
            <Check className="w-3 h-3 stroke-[2.5]" />
          )}
          {shotNumber !== null ? t("storyboardShotN", { n: shotNumber }) : ""}
        </span>
        <span className="px-1.5 py-0.5 rounded-full bg-ms-sunken text-ms-muted text-[10.5px] font-mono tabular-nums">
          {durLabel}
        </span>
      </div>

      {/* Step title */}
      <div className="shrink-0 px-0.5 text-[12px] font-bold text-ms-ink truncate leading-tight">
        {cardLabel}
      </div>
    </div>
  );
};
