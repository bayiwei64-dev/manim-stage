import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Play } from "lucide-react";
import {
  computeTimelineSchedule,
  estimateRenderSeconds,
  type AspectRatio,
  type RenderQuality,
} from "../../core";
import { useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import {
  useWorkbenchStore,
  type PreferredExportFormat,
} from "../../store/useWorkbenchStore";
import { Button, Chip, OptionRow, Tile, Toggle } from "../common";
import { PlaygroundCard } from "./PlaygroundCard";
import { RenderProgressCard } from "./RenderProgressCard";
import { RenderResultPanel } from "./RenderResultPanel";

export interface RenderDrawerProps {
  effectiveCode: string;
  onTriggerRender: (opts?: { qualityOverride?: RenderQuality }) => void;
}

/**
 * Step ③ RenderDrawer (§5.9; design-a/index.html L513-560).
 * Switches cleanly between PlaygroundCard, RenderResultPanel (done),
 * settings + RenderProgressCard (rendering), and settings + primary CTA.
 */
export const RenderDrawer: React.FC<RenderDrawerProps> = ({
  effectiveCode,
  onTriggerRender,
}) => {
  const { t } = useI18n();
  const document = useSceneStore((s) => s.document);
  const updateSettings = useSceneStore((s) => s.updateSettings);

  const isPlayground = useWorkbenchStore((s) => s.isPlayground);
  const quality = useWorkbenchStore((s) => s.quality);
  const setQuality = useWorkbenchStore((s) => s.setQuality);
  const preferredExport = useWorkbenchStore((s) => s.preferredExport);
  const setPreferredExport = useWorkbenchStore((s) => s.setPreferredExport);
  const disableCache = useWorkbenchStore((s) => s.disableCache);
  const setDisableCache = useWorkbenchStore((s) => s.setDisableCache);
  const renderStatus = useWorkbenchStore((s) => s.renderStatus);
  const exportingMedia = useWorkbenchStore((s) => s.exportingMedia);
  const isTransientRenderActive = useWorkbenchStore(
    (s) => s.isTransientRenderActive
  );
  const videoUrl = useWorkbenchStore((s) => s.videoUrl);
  const lastRenderDurationMs = useWorkbenchStore((s) => s.lastRenderDurationMs);
  const lastRenderQuality = useWorkbenchStore((s) => s.lastRenderQuality);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const [advancedOpen, setAdvancedOpen] = useState(false);

  const schedule = useMemo(
    () => computeTimelineSchedule(document.timeline),
    [document.timeline]
  );

  const estHd1080 = useMemo(
    () =>
      estimateRenderSeconds(
        schedule.totalDuration,
        "hd1080",
        lastRenderDurationMs,
        lastRenderQuality
      ),
    [schedule.totalDuration, lastRenderDurationMs, lastRenderQuality]
  );

  const estCurrent = useMemo(
    () =>
      estimateRenderSeconds(
        schedule.totalDuration,
        quality,
        lastRenderDurationMs,
        lastRenderQuality
      ),
    [schedule.totalDuration, quality, lastRenderDurationMs, lastRenderQuality]
  );

  if (isPlayground) {
    return <PlaygroundCard effectiveCode={effectiveCode} />;
  }

  const isBusy =
    renderStatus === "queued" || renderStatus === "running" || exportingMedia;

  if (
    renderStatus === "done" &&
    videoUrl &&
    !isBusy &&
    !isTransientRenderActive
  ) {
    return <RenderResultPanel />;
  }

  const isTransparentFormat =
    preferredExport === "webm_t" ||
    preferredExport === "gif_t" ||
    preferredExport === "png_t";

  const handleAspectChange = (next: AspectRatio) => {
    if (document.settings.aspectRatio === next) return;
    updateSettings({ aspectRatio: next });
    showToast(t("aspectChangedToast"), "info");
  };

  const handleFormatGroupSelect = (group: "mp4" | "gif" | "transparent") => {
    if (group === "mp4") {
      setPreferredExport("mp4");
    } else if (group === "gif") {
      setPreferredExport("gif");
    } else if (!isTransparentFormat) {
      setPreferredExport("webm_t");
    }
  };

  const transparentOptions: Array<{
    value: PreferredExportFormat;
    label: string;
  }> = [
    { value: "webm_t", label: "WebM" },
    { value: "gif_t", label: "GIF" },
    { value: "png_t", label: "PNG" },
  ];

  const isEmpty = document.objects.length === 0;

  return (
    <aside className="h-full bg-ms-surface rounded-ms-xl shadow-ms-1 px-[18px] pt-5 pb-4 flex flex-col select-none">
      {/* Header */}
      <div className="shrink-0">
        <h2 className="text-[18px] font-extrabold text-ms-ink leading-tight">
          {t("renderDrawerTitle")}
        </h2>
        <p className="text-[13px] text-ms-muted mt-1 leading-snug">
          {t("renderDrawerSub")}
        </p>
      </div>

      {/* Scrollable settings */}
      <div
        className={`flex-1 min-h-0 overflow-y-auto pr-0.5 -mr-0.5 transition-opacity ${
          isBusy ? "opacity-45 saturate-[0.6] pointer-events-none" : ""
        }`}
      >
        {/* Quality */}
        <div className="text-[12px] font-bold text-ms-faint tracking-[0.5px] mt-3.5 mb-2 px-0.5">
          {t("renderQualityLabel")}
        </div>
        <div role="radiogroup" aria-label={t("renderQualityLabel")} className="space-y-1.5">
          <OptionRow
            compact
            selected={quality === "preview"}
            onSelect={() => setQuality("preview")}
            title={t("qualityPreview")}
            subtitle={t("qualityPreviewSub")}
          />
          <OptionRow
            compact
            selected={quality === "hd720"}
            onSelect={() => setQuality("hd720")}
            title={t("qualityHd720")}
            subtitle={t("qualityHd720Sub")}
          />
          <OptionRow
            compact
            selected={quality === "hd1080"}
            onSelect={() => setQuality("hd1080")}
            title={t("qualityHd1080")}
            subtitle={
              estHd1080 !== null
                ? t("qualityHd1080Sub", { s: estHd1080 })
                : undefined
            }
            tag={t("qualityRecommended")}
          />
        </div>

        {/* Aspect Ratio */}
        <div className="text-[12px] font-bold text-ms-faint tracking-[0.5px] mt-3.5 mb-2 px-0.5">
          {t("renderAspectLabel")}
        </div>
        <div
          role="radiogroup"
          aria-label={t("renderAspectLabel")}
          className="grid grid-cols-3 gap-2"
        >
          <Tile
            compact
            selected={document.settings.aspectRatio === "16:9"}
            onSelect={() => handleAspectChange("16:9")}
            icon={
              <span
                className={`w-[36px] h-[21px] rounded-[5px] border-[2.5px] block ${
                  document.settings.aspectRatio === "16:9"
                    ? "border-primary-700"
                    : "border-[#B9AFC6]"
                }`}
              />
            }
            label={t("aspectLandscape")}
            sublabel="16:9"
          />
          <Tile
            compact
            selected={document.settings.aspectRatio === "9:16"}
            onSelect={() => handleAspectChange("9:16")}
            icon={
              <span
                className={`w-[18px] h-[28px] rounded-[5px] border-[2.5px] block ${
                  document.settings.aspectRatio === "9:16"
                    ? "border-primary-700"
                    : "border-[#B9AFC6]"
                }`}
              />
            }
            label={t("aspectPortrait")}
            sublabel="9:16"
          />
          <Tile
            compact
            selected={document.settings.aspectRatio === "1:1"}
            onSelect={() => handleAspectChange("1:1")}
            icon={
              <span
                className={`w-[24px] h-[24px] rounded-[5px] border-[2.5px] block ${
                  document.settings.aspectRatio === "1:1"
                    ? "border-primary-700"
                    : "border-[#B9AFC6]"
                }`}
              />
            }
            label={t("aspectSquare")}
            sublabel="1:1"
          />
        </div>

        {/* Format */}
        <div className="text-[12px] font-bold text-ms-faint tracking-[0.5px] mt-3.5 mb-2 px-0.5">
          {t("renderFormatLabel")}
        </div>
        <div
          role="radiogroup"
          aria-label={t("renderFormatLabel")}
          className="grid grid-cols-3 gap-2"
        >
          <Tile
            compact
            selected={preferredExport === "mp4"}
            onSelect={() => handleFormatGroupSelect("mp4")}
            icon={
              <Play
                className={`w-5 h-5 fill-current ${
                  preferredExport === "mp4"
                    ? "text-primary-600"
                    : "text-[#B9AFC6]"
                }`}
              />
            }
            label={t("formatMp4")}
            sublabel={t("formatMp4Sub")}
          />
          <Tile
            compact
            selected={preferredExport === "gif"}
            onSelect={() => handleFormatGroupSelect("gif")}
            icon={
              <span
                className={`text-[13px] font-extrabold ${
                  preferredExport === "gif"
                    ? "text-primary-600"
                    : "text-[#B9AFC6]"
                }`}
              >
                GIF
              </span>
            }
            label={t("formatGif")}
            sublabel={t("formatGifSub")}
          />
          <Tile
            compact
            selected={isTransparentFormat}
            onSelect={() => handleFormatGroupSelect("transparent")}
            icon={
              <span className="w-[24px] h-[24px] rounded-[6px] bg-checkerboard-light border-[1.5px] border-ms-line-strong block" />
            }
            label={t("formatTransparent")}
            sublabel={t("formatTransparentSub")}
          />
        </div>

        {/* Sub-choice chips when Transparent format selected */}
        {isTransparentFormat ? (
          <div className="mt-2.5 flex items-center gap-1.5">
            {transparentOptions.map((opt) => (
              <Chip
                key={opt.value}
                selected={preferredExport === opt.value}
                onClick={() => setPreferredExport(opt.value)}
                className="flex-1 justify-center"
              >
                {opt.label}
              </Chip>
            ))}
          </div>
        ) : null}

        {/* Advanced collapsible */}
        <div className="mt-3.5 rounded-[16px] border-[1.5px] border-ms-line bg-ms-surface-2 overflow-hidden">
          <button
            type="button"
            aria-expanded={advancedOpen}
            onClick={() => setAdvancedOpen((prev) => !prev)}
            className="w-full px-3 py-2.5 flex items-center gap-2 text-left hover:bg-ms-surface transition-colors"
          >
            <div className="flex-1 min-w-0">
              <div className="text-[13.5px] font-bold text-ms-ink leading-tight">
                {t("renderAdvanced")}
              </div>
              <div className="text-[12px] text-ms-muted truncate mt-0.5">
                {t("renderAdvancedSub")}
              </div>
            </div>
            {advancedOpen ? (
              <ChevronUp className="w-4 h-4 text-ms-faint shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-ms-faint shrink-0" />
            )}
          </button>

          {advancedOpen ? (
            <div className="px-3 pb-3 pt-1 space-y-2.5 border-t border-ms-line">
              <div className="flex items-center justify-between gap-2 pt-1.5">
                <span className="text-[12.5px] font-semibold text-ms-ink">
                  {t("qualityDraft")}
                </span>
                <Chip
                  selected={quality === "draft"}
                  onClick={() =>
                    setQuality(quality === "draft" ? "preview" : "draft")
                  }
                >
                  {quality === "draft" ? "360p ✓" : "360p"}
                </Chip>
              </div>
              <Toggle
                checked={disableCache}
                onChange={setDisableCache}
                label={t("appMenuBypassCache")}
                className="bg-ms-surface"
              />
            </div>
          ) : null}
        </div>
      </div>

      {/* Bottom pinned progress card or primary CTA */}
      <div className="shrink-0 pt-3">
        {isBusy ? (
          <RenderProgressCard />
        ) : (
          <Button
            variant="primary"
            size="lg"
            fullWidth
            disabled={isEmpty}
            title={isEmpty ? t("ctaDisabledTip") : undefined}
            icon={<Play className="w-4 h-4 fill-current" />}
            onClick={() => onTriggerRender()}
          >
            {estCurrent !== null
              ? t("renderStart", { s: estCurrent })
              : t("renderStartNoEta")}
          </Button>
        )}
      </div>
    </aside>
  );
};
