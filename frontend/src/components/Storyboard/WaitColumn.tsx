import React from "react";
import { Clock } from "lucide-react";
import type { WaitStep } from "../../core";
import { useI18n } from "../../i18n";
import { SceneMenu } from "./SceneMenu";

export interface WaitColumnProps {
  step: WaitStep;
  stepIndex: number;
  totalSteps: number;
  selected: boolean;
  onSelect: () => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  onKeyMove: (direction: "up" | "down") => void;
}

/**
 * Concept A expanded Wait column in Step 2 Storyboard (`step2.png`, 76px dashed pill column).
 */
export const WaitColumn: React.FC<WaitColumnProps> = ({
  step,
  stepIndex,
  totalSteps,
  selected,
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
      className={`group relative w-[76px] shrink-0 h-full rounded-ms-md border-[1.5px] border-dashed p-2 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all select-none ${
        step.disabled ? "opacity-50" : ""
      } ${
        selected
          ? "bg-primary-50/75 border-primary text-primary-700 shadow-sm"
          : "bg-ms-sunken/70 border-ms-line-strong hover:border-primary-ring hover:bg-primary-25/40"
      }`}
    >
      <div className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
        <SceneMenu step={step} index={stepIndex} totalSteps={totalSteps} />
      </div>

      <div className="w-8 h-8 rounded-full bg-ms-surface border border-ms-line flex items-center justify-center text-ms-muted">
        <Clock className="w-4 h-4" />
      </div>
      <span className="text-[12px] font-bold text-ms-ink text-center leading-tight line-clamp-2">
        {step.label || t("waitTitle")}
      </span>
      <span className="px-1.5 py-0.5 rounded-full bg-ms-surface border border-ms-line text-[11px] font-mono font-semibold tabular-nums text-ms-muted">
        {step.duration.toFixed(1)}
        {lang === "en" ? "s" : " 秒"}
      </span>
    </div>
  );
};
