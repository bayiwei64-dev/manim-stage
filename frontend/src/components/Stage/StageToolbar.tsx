import React, { useMemo } from "react";
import {
  AlertTriangle,
  Code2,
  Grid2x2,
  Minimize2,
  Sparkles,
} from "lucide-react";
import { useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { Button, HintChip, Segmented } from "../common";

export interface StageToolbarProps {
  hasUnrenderedChanges: boolean;
  isRendering: boolean;
  onTriggerRender: () => void;
}

/**
 * Concept A slim h-9 toolbar directly above the dark stage frame (§5.10):
 * Left: contextual dismissible HintChip (error warning / step nudge / steady-state tip).
 * Right: aspect pill, Canvas/Video segmented toggle, schematic overlay toggle, and </> Code drawer button.
 */
export const StageToolbar: React.FC<StageToolbarProps> = ({
  hasUnrenderedChanges,
  isRendering,
  onTriggerRender,
}) => {
  const { t } = useI18n();
  const document = useSceneStore((s) => s.document);

  const activeStep = useWorkbenchStore((s) => s.activeStep);
  const setActiveStep = useWorkbenchStore((s) => s.setActiveStep);
  const visitedSteps = useWorkbenchStore((s) => s.visitedSteps);
  const hintDismissed = useWorkbenchStore((s) => s.hintDismissed);
  const dismissHint = useWorkbenchStore((s) => s.dismissHint);

  const stageView = useWorkbenchStore((s) => s.stageView);
  const setStageView = useWorkbenchStore((s) => s.setStageView);
  const codeDrawerOpen = useWorkbenchStore((s) => s.codeDrawerOpen);
  const toggleCodeDrawer = useWorkbenchStore((s) => s.toggleCodeDrawer);
  const codeEditUnlocked = useWorkbenchStore((s) => s.codeEditUnlocked);
  const setSceneSettingsOpen = useWorkbenchStore((s) => s.setSceneSettingsOpen);
  const showSchematicOverlay = useWorkbenchStore((s) => s.showSchematicOverlay);
  const setShowSchematicOverlay = useWorkbenchStore(
    (s) => s.setShowSchematicOverlay
  );
  const focusMode = useWorkbenchStore((s) => s.focusMode);
  const toggleFocusMode = useWorkbenchStore((s) => s.toggleFocusMode);
  const autoRender = useWorkbenchStore((s) => s.autoRender);
  const isPlayground = useWorkbenchStore((s) => s.isPlayground);
  const videoUrl = useWorkbenchStore((s) => s.videoUrl);
  const renderError = useWorkbenchStore((s) => s.renderError);

  const isEmpty = document.objects.length === 0;
  const activeTab: "canvas" | "video" =
    stageView === "video" ? "video" : "canvas";
  const showingVideo = activeTab === "video" && Boolean(videoUrl);

  const leftHint = useMemo(() => {
    if (focusMode || isEmpty) return null;

    if (renderError && !isPlayground) {
      return (
        <HintChip tone="sun" icon={<AlertTriangle className="w-3.5 h-3.5" />}>
          <span>{t("hintLastRenderFailed")}</span>
        </HintChip>
      );
    }

    if (
      activeStep === 1 &&
      document.objects.length >= 2 &&
      !visitedSteps[2] &&
      !hintDismissed["step2Nudge"]
    ) {
      return (
        <HintChip
          onDismiss={() => dismissHint("step2Nudge")}
          dismissLabel={t("hintGotIt")}
        >
          <button
            type="button"
            onClick={() => setActiveStep(2, "user")}
            className="hover:text-primary-600 font-semibold transition-colors"
          >
            {t("hintStep2Nudge")}
          </button>
        </HintChip>
      );
    }

    if (
      activeStep === 2 &&
      document.timeline.length > 0 &&
      !visitedSteps[3] &&
      !hintDismissed["renderNudge"]
    ) {
      return (
        <HintChip
          onDismiss={() => dismissHint("renderNudge")}
          dismissLabel={t("hintGotIt")}
        >
          <button
            type="button"
            onClick={() => setActiveStep(3, "user")}
            className="hover:text-primary-600 font-semibold transition-colors"
          >
            {t("hintRenderNudge")}
          </button>
        </HintChip>
      );
    }

    if (activeStep === 1 && !hintDismissed["clickObject"]) {
      return (
        <HintChip
          onDismiss={() => dismissHint("clickObject")}
          dismissLabel={t("hintGotIt")}
        >
          <span>
            {t("hintClickObjectPre")}
            <strong className="font-bold text-primary-600">
              {t("hintClickObjectEm")}
            </strong>
            {t("hintClickObjectPost")}
          </span>
        </HintChip>
      );
    }

    return null;
  }, [
    focusMode,
    isEmpty,
    renderError,
    isPlayground,
    activeStep,
    document.objects.length,
    document.timeline.length,
    visitedSteps,
    hintDismissed,
    dismissHint,
    setActiveStep,
    t,
  ]);

  const segmentedOptions = useMemo(
    () => [
      { value: "canvas" as const, label: t("stageViewCanvas") },
      {
        value: "video" as const,
        label: (
          <span className="inline-flex items-center gap-1.5">
            <span>{t("stageViewVideo")}</span>
            {autoRender && !isPlayground ? (
              <span
                title={t("stageAutoPreviewOn")}
                className={`w-1.5 h-1.5 rounded-full ${
                  isRendering ? "bg-primary animate-ping" : "bg-mint"
                }`}
              />
            ) : videoUrl ? (
              <span className="w-1.5 h-1.5 rounded-full bg-mint" />
            ) : null}
          </span>
        ),
      },
    ],
    [t, autoRender, isPlayground, isRendering, videoUrl]
  );

  return (
    <div className="h-9 shrink-0 flex items-center justify-between gap-2 min-w-0">
      {/* Left: Contextual HintChip */}
      <div className="min-w-0 flex items-center gap-2 overflow-hidden">
        {leftHint}
      </div>

      {/* Right: Aspect pill, Canvas/Video segmented, Overlay toggle, </> Code */}
      <div className="flex items-center gap-2 shrink-0">
        {showingVideo && hasUnrenderedChanges && !isRendering && !renderError && (
          <button
            type="button"
            onClick={onTriggerRender}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-sun-50 hover:bg-sun/30 border border-sun/45 text-[11.5px] font-semibold text-sun-800 transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden lg:inline">{t("stageUnrendered")}</span>
            <span className="lg:hidden">{t("ctaRerender")}</span>
          </button>
        )}

        {showingVideo && (
          <button
            type="button"
            onClick={() => setShowSchematicOverlay(!showSchematicOverlay)}
            title={t("stageOverlayToggle")}
            className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full text-[12px] font-semibold border transition-colors whitespace-nowrap ${
              showSchematicOverlay
                ? "bg-primary-50 text-primary-700 border-primary-ring"
                : "bg-ms-surface text-ms-muted border-ms-line hover:text-ms-ink hover:border-ms-line-strong"
            }`}
          >
            <Grid2x2 className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">{t("stageOverlayToggle")}</span>
          </button>
        )}

        {!isEmpty && (
          <button
            type="button"
            onClick={() => setSceneSettingsOpen(true)}
            title={t("appMenuSceneSettings")}
            className="h-8 px-2.5 rounded-full bg-ms-surface hover:bg-primary-25 border border-ms-line hover:border-primary-ring text-[11.5px] font-mono font-semibold text-ms-muted hover:text-primary-600 transition-colors whitespace-nowrap"
          >
            {document.settings.aspectRatio}
          </button>
        )}

        <Segmented
          size="sm"
          value={activeTab}
          onChange={(v) => setStageView(v)}
          options={segmentedOptions}
          ariaLabel={t("stageViewCanvas")}
        />

        <button
          type="button"
          onClick={() => toggleCodeDrawer()}
          aria-pressed={codeDrawerOpen}
          title={t("renderMenuViewCode")}
          className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-[12.5px] font-semibold border shadow-ms-1 transition-all whitespace-nowrap ${
            codeDrawerOpen
              ? "bg-primary-50 text-primary-700 border-primary-ring"
              : "bg-ms-surface text-ms-ink border-ms-line hover:bg-primary-25 hover:border-primary-ring"
          }`}
        >
          <Code2 className="w-3.5 h-3.5 text-primary-600 shrink-0" />
          <span>{t("stageCode")}</span>
          {codeEditUnlocked && (
            <span
              className="w-2 h-2 rounded-full bg-sun shrink-0"
              title={t("codeDrawerUnlocked")}
            />
          )}
        </button>

        {focusMode && (
          <Button
            variant="soft"
            size="sm"
            onClick={toggleFocusMode}
            icon={<Minimize2 className="w-3.5 h-3.5" />}
          >
            {t("focusExit")}
          </Button>
        )}
      </div>
    </div>
  );
};
