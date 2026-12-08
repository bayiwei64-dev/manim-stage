import React, { useMemo } from "react";
import { Camera, Check, Code2, Download, Play } from "lucide-react";
import type { RenderQuality } from "../../core";
import { useProjectIO } from "../../hooks/useProjectIO";
import { useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import {
  useWorkbenchStore,
  type PreferredExportFormat,
} from "../../store/useWorkbenchStore";
import {
  MenuDivider,
  MenuItem,
  MenuSectionLabel,
  Popover,
  Segmented,
} from "../common";

export interface RenderMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  effectiveCode: string;
  trigger: React.ReactNode;
  triggerRef?: React.RefObject<HTMLElement | null>;
}

/**
 * Dropdown menu attached to RenderButton's `▾` split half and RenderMeta link
 * (§5.5; design-a/index.html L753-771).
 */
export const RenderMenu: React.FC<RenderMenuProps> = ({
  open,
  onOpenChange,
  effectiveCode,
  trigger,
  triggerRef,
}) => {
  const { lang, t } = useI18n();
  const { exportPython } = useProjectIO();
  const timeline = useSceneStore((s) => s.document.timeline);

  const isPlayground = useWorkbenchStore((s) => s.isPlayground);
  const quality = useWorkbenchStore((s) => s.quality);
  const setQuality = useWorkbenchStore((s) => s.setQuality);
  const preferredExport = useWorkbenchStore((s) => s.preferredExport);
  const setPreferredExport = useWorkbenchStore((s) => s.setPreferredExport);
  const selection = useWorkbenchStore((s) => s.selection);
  const codeEditUnlocked = useWorkbenchStore((s) => s.codeEditUnlocked);
  const renderStepPreview = useWorkbenchStore((s) => s.renderStepPreview);
  const renderStepStillFrame = useWorkbenchStore((s) => s.renderStepStillFrame);
  const setCodeDrawerOpen = useWorkbenchStore((s) => s.setCodeDrawerOpen);
  const setPlaygroundModalOpen = useWorkbenchStore(
    (s) => s.setPlaygroundModalOpen
  );

  // Resolve selected play step & fallback last enabled play step with actions (§5.5)
  const { selectedPlayStep, stillTargetStepId } = useMemo(() => {
    const selectedStepId =
      selection.kind === "step" || selection.kind === "action"
        ? selection.stepId
        : null;

    let playIdx = 0;
    let foundSelected: { id: string; shotNum: number } | null = null;
    let lastValidPlayId: string | null = null;

    for (const step of timeline) {
      if (step.kind === "play") {
        playIdx += 1;
        const hasActions = !step.disabled && step.actions.length > 0;
        if (hasActions) {
          lastValidPlayId = step.id;
        }
        if (step.id === selectedStepId && hasActions) {
          foundSelected = { id: step.id, shotNum: playIdx };
        }
      }
    }

    return {
      selectedPlayStep: foundSelected,
      stillTargetStepId: foundSelected?.id ?? lastValidPlayId,
    };
  }, [timeline, selection]);

  const segmentedQualityValue: "preview" | "hd720" | "hd1080" =
    quality === "hd1080" ? "hd1080" : quality === "hd720" ? "hd720" : "preview";

  const handleSelectFormat = (fmt: PreferredExportFormat) => {
    setPreferredExport(fmt);
    onOpenChange(false);
  };

  const handleStillFrame = () => {
    onOpenChange(false);
    if (isPlayground) {
      setPlaygroundModalOpen(true);
      return;
    }
    if (stillTargetStepId) {
      void renderStepStillFrame(stillTargetStepId, false);
    }
  };

  const handlePreviewSelectedShot = () => {
    onOpenChange(false);
    if (isPlayground) {
      setPlaygroundModalOpen(true);
      return;
    }
    if (selectedPlayStep) {
      void renderStepPreview(selectedPlayStep.id);
    }
  };

  const checkGlyph = (
    <Check className="w-3.5 h-3.5 text-primary-600" strokeWidth={3} />
  );

  return (
    <Popover
      open={open}
      onOpenChange={onOpenChange}
      trigger={trigger}
      triggerRef={triggerRef}
      align="end"
      side="bottom"
      width={286}
      aria-label={t("ctaMetaLink")}
    >
      <MenuSectionLabel>{t("renderMenuQuality")}</MenuSectionLabel>
      <div className="px-1.5 pt-1 pb-1.5">
        <Segmented<"preview" | "hd720" | "hd1080">
          variant="tabs"
          aria-label={t("renderMenuQuality")}
          value={segmentedQualityValue}
          onChange={(q: RenderQuality) => setQuality(q)}
          options={[
            { value: "preview", label: lang === "zh" ? "流畅" : "480p" },
            { value: "hd720", label: lang === "zh" ? "标准" : "720p" },
            { value: "hd1080", label: lang === "zh" ? "高清" : "1080p" },
          ]}
        />
      </div>

      <MenuSectionLabel>{t("renderMenuFormat")}</MenuSectionLabel>
      <MenuItem
        role="menuitemradio"
        checked={preferredExport === "mp4"}
        highlighted={preferredExport === "mp4"}
        icon={<Play className="w-3.5 h-3.5 fill-current" />}
        label={t("formatMp4")}
        trailing={preferredExport === "mp4" ? checkGlyph : "MP4"}
        onClick={() => handleSelectFormat("mp4")}
      />
      <MenuItem
        role="menuitemradio"
        checked={preferredExport === "gif"}
        highlighted={preferredExport === "gif"}
        icon={<span className="text-[10px] font-extrabold">GIF</span>}
        label={t("formatGif")}
        trailing={
          preferredExport === "gif" ? (
            <span className="inline-flex items-center gap-1.5">
              <span>{t("gifMaxNote")}</span>
              {checkGlyph}
            </span>
          ) : (
            t("gifMaxNote")
          )
        }
        onClick={() => handleSelectFormat("gif")}
      />

      <MenuSectionLabel>{t("renderMenuTransparent")}</MenuSectionLabel>
      <MenuItem
        role="menuitemradio"
        checked={preferredExport === "webm_t"}
        highlighted={preferredExport === "webm_t"}
        icon={<span className="w-full h-full rounded-[9px] bg-checkerboard-light block" />}
        iconBgClass="p-0 overflow-hidden border border-ms-line"
        label={t("formatWebmT")}
        trailing={preferredExport === "webm_t" ? checkGlyph : "WebM"}
        onClick={() => handleSelectFormat("webm_t")}
      />
      <MenuItem
        role="menuitemradio"
        checked={preferredExport === "gif_t"}
        highlighted={preferredExport === "gif_t"}
        icon={<span className="w-full h-full rounded-[9px] bg-checkerboard-light block" />}
        iconBgClass="p-0 overflow-hidden border border-ms-line"
        label={t("formatGifT")}
        trailing={preferredExport === "gif_t" ? checkGlyph : "GIF"}
        onClick={() => handleSelectFormat("gif_t")}
      />
      <MenuItem
        role="menuitemradio"
        checked={preferredExport === "png_t"}
        highlighted={preferredExport === "png_t"}
        icon={<span className="w-full h-full rounded-[9px] bg-checkerboard-light block" />}
        iconBgClass="p-0 overflow-hidden border border-ms-line"
        label={t("formatPngT")}
        trailing={preferredExport === "png_t" ? checkGlyph : "PNG"}
        onClick={() => handleSelectFormat("png_t")}
      />

      <MenuDivider />

      <MenuItem
        icon={<Camera className="w-3.5 h-3.5" />}
        label={t("renderMenuStill")}
        trailing="PNG"
        disabled={!stillTargetStepId || codeEditUnlocked}
        title={
          codeEditUnlocked
            ? t("timelineFreeCodeDisabledTip")
            : !stillTargetStepId
            ? t("toastStepPreviewEmpty")
            : undefined
        }
        onClick={handleStillFrame}
      />

      {selectedPlayStep ? (
        <MenuItem
          icon={<Play className="w-3.5 h-3.5 fill-current" />}
          label={t("renderMenuPreviewStep", { n: selectedPlayStep.shotNum })}
          disabled={codeEditUnlocked}
          title={codeEditUnlocked ? t("timelineFreeCodeDisabledTip") : undefined}
          onClick={handlePreviewSelectedShot}
        />
      ) : null}

      <MenuDivider />

      <MenuItem
        icon={<Code2 className="w-3.5 h-3.5" />}
        label={t("renderMenuViewCode")}
        onClick={() => {
          onOpenChange(false);
          setCodeDrawerOpen(true);
        }}
      />
      <MenuItem
        icon={<Download className="w-3.5 h-3.5" />}
        label={t("renderMenuDownloadPy")}
        onClick={() => {
          onOpenChange(false);
          exportPython(effectiveCode);
        }}
      />
    </Popover>
  );
};
