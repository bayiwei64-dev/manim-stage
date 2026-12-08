import React, { useMemo } from "react";
import { Film } from "lucide-react";
import {
  computeTimelineSchedule,
  estimateRenderSeconds,
  getEmittedStepIds,
  parseRenderingStepIndex,
} from "../../core";
import { useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";

/**
 * Concept A calm frosted progress card over the dark stage while Manim is rendering (§5.12 & `rendering.png`):
 * Displays current shot progress (`正在渲染第 i/n 幕…`), active step label + dynamic ETA,
 * lavender progress bar, and reassuring "你可以继续修改，不会打断" copy.
 */
export const RenderOverlay: React.FC = () => {
  const { t } = useI18n();
  const document = useSceneStore((s) => s.document);

  const renderProgress = useWorkbenchStore((s) => s.renderProgress);
  const renderStage = useWorkbenchStore((s) => s.renderStage);
  const quality = useWorkbenchStore((s) => s.quality);
  const lastRenderDurationMs = useWorkbenchStore((s) => s.lastRenderDurationMs);
  const lastRenderQuality = useWorkbenchStore((s) => s.lastRenderQuality);
  const isTransientRenderActive = useWorkbenchStore(
    (s) => s.isTransientRenderActive
  );

  const emittedIds = useMemo(() => getEmittedStepIds(document), [document]);
  const parsed = useMemo(
    () =>
      parseRenderingStepIndex(renderStage, emittedIds, {
        isTransientStepRender: isTransientRenderActive,
      }),
    [renderStage, emittedIds, isTransientRenderActive]
  );

  const schedule = useMemo(
    () => computeTimelineSchedule(document.timeline),
    [document.timeline]
  );

  const pct = Math.max(0, Math.min(100, Math.round(renderProgress)));

  const currentStepLabel = useMemo(() => {
    if (parsed?.currentStepId) {
      const step = document.timeline.find((s) => s.id === parsed.currentStepId);
      if (step?.label) return step.label;
    }
    return renderStage || t("stageRenderingTitle");
  }, [parsed, document.timeline, renderStage, t]);

  const remainingSeconds = useMemo(() => {
    if (pct < 10 || pct >= 99) return null;
    const totalEst = estimateRenderSeconds(
      schedule.totalDuration,
      quality,
      lastRenderDurationMs ?? undefined,
      lastRenderQuality ?? undefined
    );
    if (totalEst === null) return null;
    return Math.max(1, Math.round((totalEst * (100 - pct)) / 100));
  }, [
    pct,
    schedule.totalDuration,
    quality,
    lastRenderDurationMs,
    lastRenderQuality,
  ]);

  const heading = parsed
    ? t("renderOverlayTitle", { i: parsed.current, n: parsed.total })
    : renderStage || t("stageRenderingTitle");

  const subline =
    remainingSeconds !== null
      ? t("renderOverlaySub", {
          label: currentStepLabel,
          s: remainingSeconds,
        })
      : currentStepLabel;

  return (
    <div className="absolute inset-0 z-30 bg-ms-stage/55 backdrop-blur-[2px] flex items-center justify-center p-5 pointer-events-none">
      <div className="w-[360px] max-w-[92%] rounded-ms-xl bg-ms-surface shadow-ms-3 border border-ms-line/80 p-6 text-center space-y-3.5 pointer-events-auto animate-ms-pop">
        {/* Soft lavender film icon tile */}
        <div className="w-12 h-12 rounded-ms-md bg-primary-50 text-primary-600 flex items-center justify-center mx-auto">
          <Film className="w-6 h-6" />
        </div>

        {/* Heading & Subtitle */}
        <div className="space-y-1">
          <h3 className="text-[17px] font-extrabold text-ms-ink tracking-tight">
            {heading}
          </h3>
          <p className="text-[12.5px] text-ms-muted truncate px-2">{subline}</p>
        </div>

        {/* Lavender Progress Bar */}
        <div className="h-2 w-full rounded-full bg-primary-50 overflow-hidden">
          <div
            className="h-full rounded-full bg-ms-cta transition-all duration-300"
            style={{ width: `${Math.max(6, pct)}%` }}
          />
        </div>

        {/* Footer row */}
        <div className="flex items-center justify-between text-[12px] pt-0.5">
          <span className="font-mono font-bold tabular-nums text-primary-600">
            {pct}%
          </span>
          <span className="text-ms-muted">{t("renderOverlayKeepEditing")}</span>
        </div>
      </div>
    </div>
  );
};
