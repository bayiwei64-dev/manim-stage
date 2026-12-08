import React, { useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Copy,
  Eye,
  EyeOff,
  MoreHorizontal,
  Play,
  Trash2,
} from "lucide-react";
import type { TimelineStep } from "../../core";
import { useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { MenuDivider, MenuItem, Popover } from "../common";

export interface SceneMenuProps {
  step: TimelineStep;
  index: number;
  totalSteps: number;
}

export const SceneMenu: React.FC<SceneMenuProps> = ({
  step,
  index,
  totalSteps,
}) => {
  const { lang, t } = useI18n();
  const duplicateStep = useSceneStore((s) => s.duplicateStep);
  const updateStep = useSceneStore((s) => s.updateStep);
  const moveStep = useSceneStore((s) => s.moveStep);
  const deleteStep = useSceneStore((s) => s.deleteStep);

  const isPlayground = useWorkbenchStore((s) => s.isPlayground);
  const renderStatus = useWorkbenchStore((s) => s.renderStatus);
  const renderStepPreview = useWorkbenchStore((s) => s.renderStepPreview);
  const renderStepStillFrame = useWorkbenchStore((s) => s.renderStepStillFrame);
  const selectStep = useWorkbenchStore((s) => s.selectStep);
  const selectSettings = useWorkbenchStore((s) => s.selectSettings);

  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);

  const isRendering = renderStatus === "queued" || renderStatus === "running";
  const canStepPreview =
    step.kind === "play" &&
    step.actions.length > 0 &&
    !step.disabled &&
    !isPlayground &&
    !isRendering;
  const canStillFrame = !step.disabled && !isPlayground && !isRendering;

  const previewDisabledTip = isPlayground
    ? t("stagePlaygroundBanner")
    : step.disabled
    ? t("shotBadgeSkipped")
    : undefined;

  return (
    <div
      className="inline-flex shrink-0"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <Popover
        open={open}
        onClose={() => setOpen(false)}
        placement="top-end"
        width={184}
        panelClassName="p-1.5"
        trigger={
          <button
            ref={btnRef}
            type="button"
            aria-label={t("topMore")}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="w-6 h-6 rounded-md flex items-center justify-center text-ms-muted hover:text-ms-ink hover:bg-ms-sunken transition-colors shrink-0"
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
        }
      >
        {step.kind === "play" && (
          <MenuItem
            icon={<Play className="w-3.5 h-3.5" />}
            disabled={!canStepPreview}
            title={previewDisabledTip}
            onClick={() => {
              setOpen(false);
              void renderStepPreview(step.id);
            }}
          >
            {t("shotMenuPreview")}
          </MenuItem>
        )}

        <MenuItem
          icon={<Camera className="w-3.5 h-3.5" />}
          disabled={!canStillFrame}
          title={previewDisabledTip}
          onClick={() => {
            setOpen(false);
            void renderStepStillFrame(step.id, false);
          }}
        >
          {t("shotMenuStill")}
        </MenuItem>

        <MenuDivider />

        <MenuItem
          icon={<Copy className="w-3.5 h-3.5" />}
          onClick={() => {
            setOpen(false);
            const newId = duplicateStep(step.id, lang);
            if (newId) selectStep(newId);
          }}
        >
          {t("shotMenuDuplicate")}
        </MenuItem>

        <MenuItem
          icon={
            step.disabled ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )
          }
          onClick={() => {
            setOpen(false);
            updateStep(step.id, { disabled: !step.disabled });
          }}
        >
          {step.disabled ? t("shotMenuUnskip") : t("shotMenuSkip")}
        </MenuItem>

        <MenuItem
          icon={<ArrowLeft className="w-3.5 h-3.5" />}
          disabled={index === 0}
          onClick={() => {
            setOpen(false);
            moveStep(step.id, "up");
          }}
        >
          {t("shotMenuEarlier")}
        </MenuItem>

        <MenuItem
          icon={<ArrowRight className="w-3.5 h-3.5" />}
          disabled={index >= totalSteps - 1}
          onClick={() => {
            setOpen(false);
            moveStep(step.id, "down");
          }}
        >
          {t("shotMenuLater")}
        </MenuItem>

        <MenuDivider />

        <MenuItem
          icon={<Trash2 className="w-3.5 h-3.5" />}
          danger
          onClick={() => {
            setOpen(false);
            deleteStep(step.id);
            selectSettings();
          }}
        >
          {t("shotMenuDelete")}
        </MenuItem>
      </Popover>
    </div>
  );
};
