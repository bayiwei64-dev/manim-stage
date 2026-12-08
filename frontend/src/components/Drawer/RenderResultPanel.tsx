import React, { useMemo, useState } from "react";
import {
  Check,
  ChevronRight,
  Code2,
  Download,
  Maximize2,
  Share2,
} from "lucide-react";
import { computeTimelineSchedule } from "../../core";
import { useProjectIO } from "../../hooks/useProjectIO";
import { useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { Button, Chip } from "../common";
import { getQualityDisplayLabel } from "../StepBar/RenderButton";

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Celebratory render-complete panel inside Step ③ RenderDrawer (§5.9;
 * design-a/index.html L515-529). Never issues HEAD (media.py is GET-only);
 * displays file size only if fetched (e.g. via Share).
 */
export const RenderResultPanel: React.FC = () => {
  const { t } = useI18n();
  const { downloadCurrentMedia } = useProjectIO();
  const document = useSceneStore((s) => s.document);

  const videoUrl = useWorkbenchStore((s) => s.videoUrl);
  const lastRenderQuality = useWorkbenchStore((s) => s.lastRenderQuality);
  const quality = useWorkbenchStore((s) => s.quality);
  const lastOutputFormat = useWorkbenchStore((s) => s.lastOutputFormat);
  const exportTransparentMedia = useWorkbenchStore(
    (s) => s.exportTransparentMedia
  );
  const setStageView = useWorkbenchStore((s) => s.setStageView);
  const setFocusMode = useWorkbenchStore((s) => s.setFocusMode);
  const setCodeDrawerOpen = useWorkbenchStore((s) => s.setCodeDrawerOpen);
  const setActiveStep = useWorkbenchStore((s) => s.setActiveStep);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const [fetchedSizeBytes, setFetchedSizeBytes] = useState<number | null>(null);
  const [sharing, setSharing] = useState(false);

  const schedule = useMemo(
    () => computeTimelineSchedule(document.timeline),
    [document.timeline]
  );

  const supportsWebShare =
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function";

  const usedQuality = lastRenderQuality ?? quality;
  const durationStr = schedule.totalDuration.toFixed(1);
  const qualityStr = getQualityDisplayLabel(usedQuality, t);
  const formatStr = lastOutputFormat.toUpperCase();

  const metaLine =
    fetchedSizeBytes !== null
      ? t("resultMeta", {
          d: durationStr,
          q: qualityStr,
          f: formatStr,
          size: formatFileSize(fetchedSizeBytes),
        })
      : t("resultMetaNoSize", {
          d: durationStr,
          q: qualityStr,
          f: formatStr,
        });

  const handleShare = async () => {
    if (!videoUrl || !supportsWebShare || sharing) return;
    setSharing(true);
    try {
      const res = await fetch(videoUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      setFetchedSizeBytes(blob.size);
      const safeName = (document.meta.title || "manim-animation").replace(
        /[\\/:*?"<>|]/g,
        "_"
      );
      const file = new File([blob], `${safeName}.${lastOutputFormat}`, {
        type: blob.type || "video/mp4",
      });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: document.meta.title || "ManimStage",
        });
      } else {
        downloadCurrentMedia();
      }
    } catch (err) {
      // User cancelling share dialog throws AbortError — ignore silently
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        showToast(t("toastCopyFailed"), "warning");
      }
    } finally {
      setSharing(false);
    }
  };

  const handleFullscreenPlay = () => {
    setStageView("video");
    const vid = window.document.querySelector<HTMLVideoElement>("video");
    if (vid && typeof vid.requestFullscreen === "function") {
      void vid.requestFullscreen().catch(() => {
        setFocusMode(true);
      });
      return;
    }
    setFocusMode(true);
  };

  return (
    <aside className="h-full bg-ms-surface rounded-ms-xl shadow-ms-1 px-[18px] pt-6 pb-4 flex flex-col select-none">
      <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 -mr-0.5">
        {/* Celebratory Mint Check Header */}
        <div className="flex flex-col items-center text-center pt-1">
          <div className="w-16 h-16 rounded-ms-xl bg-mint-50 text-mint-700 grid place-items-center">
            <Check className="w-8 h-8" strokeWidth={3} />
          </div>
          <h2 className="text-[20px] font-extrabold text-ms-ink mt-3.5 leading-tight">
            {t("resultTitle")}
          </h2>
          <p className="text-[13px] text-ms-muted mt-1.5 tabular-nums">
            {metaLine}
          </p>
        </div>

        {/* Primary Download CTA */}
        <div className="mt-5">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Download className="w-[18px] h-[18px]" />}
            onClick={() => downloadCurrentMedia()}
          >
            {t("resultDownload")}
          </Button>
        </div>

        {/* Secondary Share & Fullscreen */}
        <div
          className={`mt-2.5 grid gap-2 ${
            supportsWebShare ? "grid-cols-2" : "grid-cols-1"
          }`}
        >
          {supportsWebShare ? (
            <Button
              variant="line"
              size="md"
              loading={sharing}
              icon={<Share2 className="w-4 h-4" />}
              onClick={() => void handleShare()}
            >
              {t("resultShare")}
            </Button>
          ) : null}
          <Button
            variant="line"
            size="md"
            icon={<Maximize2 className="w-4 h-4" />}
            onClick={handleFullscreenPlay}
          >
            {t("resultFullscreen")}
          </Button>
        </div>

        {/* Other formats chips */}
        <div className="text-[12px] font-bold text-ms-faint tracking-[0.5px] mt-6 mb-2.5 px-0.5">
          {t("resultOtherFormats")}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Chip
            onClick={() =>
              void exportTransparentMedia("gif", { transparent: false })
            }
          >
            {t("formatGif")}
          </Chip>
          <Chip
            onClick={() =>
              void exportTransparentMedia("webm", { transparent: true })
            }
          >
            {t("formatWebmT")}
          </Chip>
          <Chip
            onClick={() =>
              void exportTransparentMedia("gif", { transparent: true })
            }
          >
            {t("formatGifT")}
          </Chip>
          <Chip
            onClick={() =>
              void exportTransparentMedia("png", { transparent: true })
            }
          >
            {t("formatPngT")}
          </Chip>
        </div>

        {/* For coders */}
        <div className="text-[12px] font-bold text-ms-faint tracking-[0.5px] mt-6 mb-2 px-0.5">
          {t("resultForCoders")}
        </div>
        <button
          type="button"
          onClick={() => setCodeDrawerOpen(true)}
          className="w-full rounded-[16px] border-[1.5px] border-ms-line bg-ms-surface-2 hover:bg-ms-surface hover:border-primary-ring px-3 py-2.5 flex items-center gap-3 text-left transition-all"
        >
          <span className="w-[34px] h-[34px] rounded-[11px] bg-primary-50 text-primary-600 grid place-items-center shrink-0">
            <Code2 className="w-[17px] h-[17px]" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[14px] font-bold text-ms-ink leading-tight">
              {t("resultViewCode")}
            </span>
            <span className="block text-[12px] text-ms-muted mt-0.5 truncate">
              {t("resultViewCodeSub")}
            </span>
          </span>
          <ChevronRight className="w-4 h-4 text-ms-faint shrink-0" />
        </button>
      </div>

      {/* Bottom Back to Editing */}
      <div className="shrink-0 pt-3">
        <Button
          variant="soft"
          size="md"
          fullWidth
          onClick={() => setActiveStep(1, "user")}
          className="h-[44px]"
        >
          {t("resultBackToEdit")}
        </Button>
      </div>
    </aside>
  );
};
