import React from "react";
import { Clock, Trash2 } from "lucide-react";
import type { WaitStep } from "../../core";
import { useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { Chip, IconButton } from "../common";
import { FloatingCard } from "./FloatingCard";

export interface WaitCardProps {
  step: WaitStep;
  width: number;
  maxHeight: number;
  tail: "left" | "right" | "bottom" | "none";
  tailOffset: number;
  onClose: () => void;
  style?: React.CSSProperties;
  className?: string;
}

const WAIT_PRESETS = [0.5, 1, 2] as const;

export const WaitCard: React.FC<WaitCardProps> = ({
  step,
  width,
  maxHeight,
  tail,
  tailOffset,
  onClose,
  style,
  className,
}) => {
  const { lang, t } = useI18n();
  const updateStep = useSceneStore((s) => s.updateStep);
  const deleteStep = useSceneStore((s) => s.deleteStep);
  const selectSettings = useWorkbenchStore((s) => s.selectSettings);

  return (
    <FloatingCard
      title={t("waitTitle")}
      subtitle={`${step.duration.toFixed(1)}${lang === "en" ? "s" : " 秒"}`}
      icon={<Clock className="w-[18px] h-[18px]" />}
      iconTileClass="bg-ms-sunken text-ms-muted border border-ms-line"
      width={width}
      maxHeight={maxHeight}
      tail={tail}
      tailOffset={tailOffset}
      onClose={onClose}
      style={style}
      className={className}
    >
      {/* Optional Wait Label */}
      <div className="space-y-1.5">
        <label className="text-[12px] font-bold text-ms-ink block">
          {t("waitLabelInput")}
        </label>
        <input
          type="text"
          value={step.label ?? ""}
          onChange={(e) => updateStep(step.id, { label: e.target.value })}
          placeholder={t("waitTitle")}
          className="w-full rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus:border-primary focus:bg-ms-surface px-2.5 py-1.5 text-[12.5px] text-ms-ink outline-none"
        />
      </div>

      {/* Duration slider + quick chips */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-[12px] font-bold text-ms-ink">
            {t("actionDuration")}
          </label>
          <span className="text-[12.5px] font-bold font-mono tabular-nums text-primary-600">
            {step.duration.toFixed(1)}
            {lang === "en" ? "s" : " 秒"}
          </span>
        </div>

        <input
          type="range"
          min={0.2}
          max={5}
          step={0.1}
          value={step.duration}
          aria-label={t("actionDuration")}
          onChange={(e) =>
            updateStep(step.id, { duration: Number(e.target.value) })
          }
          className="w-full ms-slider"
        />

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1.5">
            {WAIT_PRESETS.map((preset) => (
              <Chip
                key={preset}
                active={Math.abs(step.duration - preset) < 0.05}
                onClick={() => updateStep(step.id, { duration: preset })}
              >
                {preset}
                {lang === "en" ? "s" : "秒"}
              </Chip>
            ))}
          </div>

          <IconButton
            label={t("shotMenuDelete")}
            size="sm"
            tone="danger"
            onClick={() => {
              deleteStep(step.id);
              selectSettings();
            }}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </IconButton>
        </div>
      </div>
    </FloatingCard>
  );
};
