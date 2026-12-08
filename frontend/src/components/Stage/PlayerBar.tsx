import React, { useMemo } from "react";
import { Maximize2, Minimize2, Play, SkipBack } from "lucide-react";
import { computeTimelineSchedule, type RenderQuality } from "../../core";
import { useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";

export interface PlayerBarProps {
  onTriggerRender: (opts?: { qualityOverride?: RenderQuality }) => void;
}

function formatShortTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  const whole = Math.floor(secs);
  const tenths = Math.floor((secs - whole) * 10);
  return `${String(mins).padStart(2, "0")}:${String(whole).padStart(
    2,
    "0"
  )}.${tenths}`;
}

/**
 * Concept A centered white pill transport bar beneath the dark stage frame (§5.12, `step1.png`, `rendering.png`):
 * ⏮ rewind, ▶ play (or draft preview if not rendered), tabular-nums time readout, and ⛶ focus mode.
 */
export const PlayerBar: React.FC<PlayerBarProps> = ({ onTriggerRender }) => {
  const { t } = useI18n();
  const timeline = useSceneStore((s) => s.document.timeline);
  const objectCount = useSceneStore((s) => s.document.objects.length);

  const playbackTime = useWorkbenchStore((s) => s.playbackTime);
  const requestSeek = useWorkbenchStore((s) => s.requestSeek);
  const requestPlay = useWorkbenchStore((s) => s.requestPlay);
  const videoUrl = useWorkbenchStore((s) => s.videoUrl);
  const setStageView = useWorkbenchStore((s) => s.setStageView);
  const focusMode = useWorkbenchStore((s) => s.focusMode);
  const toggleFocusMode = useWorkbenchStore((s) => s.toggleFocusMode);
  const isPlayground = useWorkbenchStore((s) => s.isPlayground);
  const setPlaygroundModalOpen = useWorkbenchStore(
    (s) => s.setPlaygroundModalOpen
  );
  const renderStatus = useWorkbenchStore((s) => s.renderStatus);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const schedule = useMemo(() => computeTimelineSchedule(timeline), [timeline]);
  const isRendering = renderStatus === "queued" || renderStatus === "running";

  const handlePlayClick = () => {
    if (videoUrl) {
      setStageView("video");
      requestPlay();
      return;
    }
    if (isPlayground) {
      setPlaygroundModalOpen(true);
      return;
    }
    if (objectCount === 0) {
      showToast(t("ctaDisabledTip"), "info");
      return;
    }
    if (isRendering) return;
    showToast(t("playerPreviewDraft"), "info");
    onTriggerRender({ qualityOverride: "draft" });
  };

  return (
    <div className="shrink-0 flex justify-center pt-0.5">
      <div className="inline-flex items-center gap-2 h-11 px-3 rounded-full bg-ms-surface border border-ms-line shadow-ms-1">
        <button
          type="button"
          onClick={() => requestSeek(0)}
          aria-label={t("videoPrevFrame")}
          title="00:00.0"
          className="w-8 h-8 rounded-full flex items-center justify-center text-ms-muted hover:text-ms-ink hover:bg-ms-sunken transition-colors"
        >
          <SkipBack className="w-4 h-4 fill-current" />
        </button>

        <button
          type="button"
          onClick={handlePlayClick}
          disabled={isRendering && !videoUrl}
          aria-label={t("videoPlay")}
          title={videoUrl ? t("videoPlay") : t("playerPreviewDraft")}
          className="w-8 h-8 rounded-full flex items-center justify-center bg-primary-50 hover:bg-primary text-primary-600 hover:text-white transition-colors disabled:opacity-45"
        >
          <Play className="w-4 h-4 fill-current ml-0.5" />
        </button>

        <div className="px-1.5 font-mono text-[12.5px] tabular-nums select-none whitespace-nowrap">
          <span className="font-bold text-ms-ink">
            {formatShortTime(playbackTime)}
          </span>
          <span className="text-ms-decor mx-1">/</span>
          <span className="text-ms-faint">
            {formatShortTime(schedule.totalDuration)}
          </span>
        </div>

        <button
          type="button"
          onClick={toggleFocusMode}
          aria-label={focusMode ? t("focusExit") : t("stageFocusEnter")}
          title={focusMode ? `${t("focusExit")} (F)` : `${t("stageFocusEnter")} (F)`}
          className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
            focusMode
              ? "bg-primary-50 text-primary-600"
              : "text-ms-muted hover:text-ms-ink hover:bg-ms-sunken"
          }`}
        >
          {focusMode ? (
            <Minimize2 className="w-4 h-4" />
          ) : (
            <Maximize2 className="w-4 h-4" />
          )}
        </button>
      </div>
    </div>
  );
};
