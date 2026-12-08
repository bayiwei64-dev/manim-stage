import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ChevronDown, Play, X } from "lucide-react";
import {
  getEmittedStepIds,
  parseRenderingStepIndex,
  type CompileResult,
  type RenderQuality,
} from "../../core";
import { useBreakpoint } from "../../hooks/useBreakpoint";
import { useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import {
  useWorkbenchStore,
  type PreferredExportFormat,
} from "../../store/useWorkbenchStore";
import { RenderMenu } from "./RenderMenu";

export interface RenderButtonProps {
  compiled: CompileResult;
  effectiveCode: string;
  step3Done: boolean;
  onTriggerRender: (opts?: { qualityOverride?: RenderQuality }) => void;
}

export function getQualityDisplayLabel(
  quality: RenderQuality,
  t: ReturnType<typeof useI18n>["t"]
): string {
  switch (quality) {
    case "draft":
      return t("qualityDraft");
    case "hd720":
      return t("qualityHd720");
    case "hd1080":
      return t("qualityHd1080");
    case "preview":
    default:
      return t("qualityPreview");
  }
}

export function getExportShortLabel(format: PreferredExportFormat): string {
  switch (format) {
    case "gif":
      return "GIF";
    case "webm_t":
      return "WebM α";
    case "gif_t":
      return "GIF α";
    case "png_t":
      return "PNG α";
    case "mp4":
    default:
      return "MP4";
  }
}

/**
 * Primary split CTA button + RenderMeta summary + RenderMenu dropdown (§5.5;
 * design-a/index.html L436-446). Supports idle, disabled, has-errors, rendering
 * (MP4 + GIF/WebM/PNG exports), done, and Playground states.
 */
export const RenderButton: React.FC<RenderButtonProps> = ({
  compiled,
  effectiveCode,
  step3Done,
  onTriggerRender,
}) => {
  const { lang, t } = useI18n();
  const bp = useBreakpoint();
  const document = useSceneStore((s) => s.document);
  const objectCount = document.objects.length;

  const isPlayground = useWorkbenchStore((s) => s.isPlayground);
  const quality = useWorkbenchStore((s) => s.quality);
  const preferredExport = useWorkbenchStore((s) => s.preferredExport);
  const codeEditUnlocked = useWorkbenchStore((s) => s.codeEditUnlocked);
  const renderStatus = useWorkbenchStore((s) => s.renderStatus);
  const renderProgress = useWorkbenchStore((s) => s.renderProgress);
  const renderStage = useWorkbenchStore((s) => s.renderStage);
  const isTransientRenderActive = useWorkbenchStore(
    (s) => s.isTransientRenderActive
  );
  const lastRenderDurationMs = useWorkbenchStore((s) => s.lastRenderDurationMs);
  const lastRenderCacheHit = useWorkbenchStore((s) => s.lastRenderCacheHit);
  const exportingMedia = useWorkbenchStore((s) => s.exportingMedia);
  const exportProgress = useWorkbenchStore((s) => s.exportProgress);
  const coachStage = useWorkbenchStore((s) => s.coachStage);
  const setActiveStep = useWorkbenchStore((s) => s.setActiveStep);
  const stopRender = useWorkbenchStore((s) => s.stopRender);
  const renderError = useWorkbenchStore((s) => s.renderError);

  const [menuOpen, setMenuOpen] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const renderStartTsRef = useRef<number | null>(null);
  const lastAnnounceTsRef = useRef<number>(0);

  const isRendering =
    renderStatus === "queued" || renderStatus === "running" || exportingMedia;

  const pct = Math.min(
    100,
    Math.max(
      0,
      Math.round(
        exportingMedia && renderStatus !== "running" && renderStatus !== "queued"
          ? exportProgress
          : renderProgress
      )
    )
  );

  // Track start timestamp for ETA calculation (§5.11)
  useEffect(() => {
    if (isRendering) {
      if (renderStartTsRef.current === null) {
        renderStartTsRef.current = Date.now();
      }
    } else {
      renderStartTsRef.current = null;
    }
  }, [isRendering]);

  const emittedStepIds = useMemo(() => getEmittedStepIds(document), [document]);
  const parsedStep = useMemo(
    () =>
      isRendering
        ? parseRenderingStepIndex(renderStage, emittedStepIds, {
            isTransientStepRender: isTransientRenderActive,
          })
        : null,
    [isRendering, renderStage, emittedStepIds, isTransientRenderActive]
  );

  const etaSec = useMemo(() => {
    if (!isRendering || pct < 10 || renderStartTsRef.current === null) {
      return null;
    }
    const elapsedSec = (Date.now() - renderStartTsRef.current) / 1000;
    if (elapsedSec <= 0.5) return null;
    return Math.max(1, Math.round((elapsedSec / pct) * (100 - pct)));
  }, [isRendering, pct]);

  // Clear stale live-region copy immediately on language switch (prevents cross-locale leaks)
  useEffect(() => {
    setLiveAnnouncement("");
    lastAnnounceTsRef.current = 0;
  }, [lang]);

  // §8.3 aria-live polite announcements (throttled every 5s while busy)
  useEffect(() => {
    if (isRendering) {
      const now = Date.now();
      if (now - lastAnnounceTsRef.current >= 5000) {
        lastAnnounceTsRef.current = now;
        if (parsedStep) {
          setLiveAnnouncement(
            t("ctaMetaRendering", {
              i: parsedStep.current,
              n: parsedStep.total,
            })
          );
        } else {
          setLiveAnnouncement(t("ctaRendering", { p: pct }));
        }
      }
    } else if (renderStatus === "done" && step3Done) {
      setLiveAnnouncement(t("resultTitle"));
      lastAnnounceTsRef.current = 0;
    } else if (renderStatus === "error" && renderError) {
      setLiveAnnouncement(renderError.title);
      lastAnnounceTsRef.current = 0;
    } else {
      setLiveAnnouncement("");
      lastAnnounceTsRef.current = 0;
    }
  }, [isRendering, parsedStep, pct, renderStatus, step3Done, renderError, t]);

  const errorCount = useMemo(
    () => compiled.diagnostics.filter((d) => d.severity === "error").length,
    [compiled.diagnostics]
  );
  const hasCompileErrors = !codeEditUnlocked && compiled.hasErrors;
  const isDisabled = !isPlayground && !codeEditUnlocked && objectCount === 0;

  const qualityLabel = getQualityDisplayLabel(quality, t);
  const formatShort = getExportShortLabel(preferredExport);
  const metaSummary = `${qualityLabel} · ${formatShort}`;

  const handleMainClick = () => {
    if (isDisabled) return;
    setActiveStep(3, "auto");
    onTriggerRender();
  };

  const mainTitle = isDisabled
    ? t("ctaDisabledTip")
    : hasCompileErrors
    ? t("ctaErrorsTip", { n: Math.max(1, errorCount) })
    : `${t("ctaRender")} (${metaSummary}) · Ctrl+Enter`;

  const heightCls = bp.isCompact ? "h-[44px]" : "h-[50px]";

  // Meta block (hidden at compact breakpoints; moved to CTA title per §3.2)
  const renderMeta = !bp.isCompact ? (
    <div className="text-right text-[12.5px] text-ms-muted leading-[1.45] whitespace-nowrap select-none">
      {isRendering ? (
        <>
          <div className="font-semibold text-ms-ink tabular-nums">
            {parsedStep
              ? t("ctaMetaRendering", {
                  i: parsedStep.current,
                  n: parsedStep.total,
                })
              : t("renderProgress", { p: pct })}
          </div>
          <div className="tabular-nums">
            {etaSec !== null ? t("ctaMetaEta", { s: etaSec }) : renderStage || "…"}
          </div>
        </>
      ) : step3Done ? (
        <>
          <div className="font-semibold text-ms-ink inline-flex items-center gap-1.5 tabular-nums">
            <span
              className="w-[7px] h-[7px] rounded-full bg-mint inline-block"
              aria-hidden="true"
            />
            <span>
              {t("ctaMetaDone", {
                d:
                  lastRenderDurationMs !== null
                    ? (lastRenderDurationMs / 1000).toFixed(1)
                    : "0.0",
              })}
              {lastRenderCacheHit ? ` · ${t("ctaMetaCached")}` : ""}
            </span>
          </div>
          <div>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="text-primary-600 font-semibold hover:underline"
            >
              {t("ctaMetaLink")}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="font-semibold text-ms-ink">{metaSummary}</div>
          <div>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="text-primary-600 font-semibold hover:underline"
            >
              {t("ctaMetaLink")}
            </button>
          </div>
        </>
      )}
    </div>
  ) : null;

  return (
    <div className="ml-auto flex items-center gap-3 shrink-0">
      <span className="sr-only" aria-live="polite" role="status">
        {liveAnnouncement}
      </span>

      {renderMeta}

      {isRendering ? (
        <div
          aria-busy="true"
          className={`flex ${heightCls} rounded-[16px] overflow-hidden bg-primary-50 select-none`}
        >
          <div
            style={{
              background: `linear-gradient(90deg, #DCD5FF 0 ${pct}%, #EFEBFF ${pct}% 100%)`,
            }}
            className="min-w-[168px] px-4 flex items-center gap-2.5 text-[15px] font-bold text-primary-700 whitespace-nowrap tabular-nums"
          >
            <span
              aria-hidden="true"
              className="w-4 h-4 rounded-full border-[2.5px] border-[#DCD5FF] border-t-primary ms-spin shrink-0"
            />
            <span>{t("ctaRendering", { p: pct })}</span>
          </div>
          <button
            type="button"
            aria-label={t("ctaCancel")}
            title={t("ctaCancel")}
            onClick={() => void stopRender()}
            className="w-10 bg-[#E4DEFF] hover:bg-[#D8CEFF] text-primary-700 grid place-items-center border-l border-white transition-colors"
          >
            <X className="w-4 h-4" strokeWidth={2.6} />
          </button>
        </div>
      ) : (
        <RenderMenu
          open={menuOpen}
          onOpenChange={setMenuOpen}
          effectiveCode={effectiveCode}
          triggerRef={moreBtnRef}
          trigger={
            <div
              className={`flex ${heightCls} rounded-[16px] overflow-hidden select-none transition-all duration-fast ease-ms ${
                step3Done
                  ? "bg-ms-surface ring-[1.5px] ring-inset ring-primary-ring"
                  : isDisabled
                  ? "bg-ms-cta opacity-45 saturate-[0.6]"
                  : "bg-ms-cta shadow-ms-cta hover:brightness-[1.04]"
              } ${
                coachStage === "render" && !step3Done && !isDisabled
                  ? "animate-ms-pulse"
                  : ""
              }`}
            >
              <button
                type="button"
                disabled={isDisabled}
                title={mainTitle}
                aria-label={`${step3Done ? t("ctaRerender") : t("ctaRender")}, ${metaSummary}`}
                onClick={handleMainClick}
                className={`flex items-center gap-2.5 px-4 sm:px-5 text-[15px] sm:text-[16px] font-bold whitespace-nowrap active:translate-y-[1px] transition-transform disabled:cursor-not-allowed ${
                  step3Done ? "text-primary-700 hover:bg-primary-25" : "text-white"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-[26px] h-[26px] rounded-full grid place-items-center shrink-0 ${
                    hasCompileErrors
                      ? "bg-sun text-sun-800"
                      : step3Done
                      ? "bg-primary-50 text-primary-600"
                      : "bg-white/20 text-white"
                  }`}
                >
                  {hasCompileErrors ? (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3 h-3 fill-current ml-0.5" />
                  )}
                </span>
                <span>{step3Done ? t("ctaRerender") : t("ctaRender")}</span>
              </button>

              <button
                ref={moreBtnRef}
                type="button"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label={t("ctaMetaLink")}
                title={t("ctaMetaLink")}
                onClick={() => setMenuOpen((prev) => !prev)}
                className={`w-10 grid place-items-center transition-colors ${
                  step3Done
                    ? "bg-ms-surface hover:bg-primary-25 text-primary-600 border-l-[1.5px] border-primary-ring"
                    : "bg-[#5038CC] hover:bg-[#462FC0] text-white border-l border-white/20"
                }`}
              >
                <ChevronDown className="w-4 h-4" strokeWidth={2.6} />
              </button>
            </div>
          }
        />
      )}
    </div>
  );
};
