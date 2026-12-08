import React from "react";
import { useStore } from "zustand";
import {
  AlertTriangle,
  Folder,
  LayoutGrid,
  Loader2,
  Minimize2,
  Pencil,
  Play,
  Redo2,
  Save,
  Sparkles,
  Undo2,
} from "lucide-react";
import { useBreakpoint } from "../../hooks/useBreakpoint";
import { useI18n } from "../../i18n";
import { useProjectsStore } from "../../store/useProjectsStore";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { Button, IconButton, Segmented } from "../common";
import { AppMenu } from "./AppMenu";
import { resolveEnvStatus } from "./envStatus";

export interface TopBarProps {
  effectiveCode: string;
  onSaveNow: () => void;
  onRetrySave: () => void;
  onTriggerRender: () => void;
}

/**
 * Slimmed warm-light Concept A TopBar (§5.2 & §3.5 focus mode; design-a/index.html L415-431).
 */
export const TopBar: React.FC<TopBarProps> = ({
  effectiveCode,
  onSaveNow,
  onRetrySave,
  onTriggerRender,
}) => {
  const { lang, setLang, t } = useI18n();
  const bp = useBreakpoint();

  const title = useSceneStore((s) => s.document.meta.title);
  const updateMeta = useSceneStore((s) => s.updateMeta);
  const objectCount = useSceneStore((s) => s.document.objects.length);

  const pastStates = useStore(useSceneStore.temporal, (s) => s.pastStates);
  const futureStates = useStore(useSceneStore.temporal, (s) => s.futureStates);
  const undo = useStore(useSceneStore.temporal, (s) => s.undo);
  const redo = useStore(useSceneStore.temporal, (s) => s.redo);

  const activeProjectId = useProjectsStore((s) => s.activeProjectId);
  const projectsCount = useProjectsStore((s) => s.projects.length);

  const focusMode = useWorkbenchStore((s) => s.focusMode);
  const setFocusMode = useWorkbenchStore((s) => s.setFocusMode);
  const saveStatus = useWorkbenchStore((s) => s.saveStatus);
  const isPlayground = useWorkbenchStore((s) => s.isPlayground);
  const envReport = useWorkbenchStore((s) => s.envReport);
  const envLoading = useWorkbenchStore((s) => s.envLoading);
  const renderStatus = useWorkbenchStore((s) => s.renderStatus);
  const renderProgress = useWorkbenchStore((s) => s.renderProgress);
  const setTemplateGalleryOpen = useWorkbenchStore(
    (s) => s.setTemplateGalleryOpen
  );
  const setProjectsModalOpen = useWorkbenchStore((s) => s.setProjectsModalOpen);
  const setEnvModalOpen = useWorkbenchStore((s) => s.setEnvModalOpen);
  const setPlaygroundModalOpen = useWorkbenchStore(
    (s) => s.setPlaygroundModalOpen
  );

  const envStatus = resolveEnvStatus({ isPlayground, envLoading, envReport });
  const isRendering = renderStatus === "queued" || renderStatus === "running";

  const brandMark = (
    <div className="flex items-center gap-2.5 shrink-0 select-none">
      <div
        className="w-[34px] h-[34px] rounded-[11px] grid place-items-center shadow-[0_4px_10px_rgba(108,90,230,0.35)]"
        style={{
          background: "linear-gradient(140deg, #9C8DFF, #6A57E6)",
        }}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M3 18c3-9 6-13 9-13s4 6 9 6"
            stroke="#fff"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <circle cx="12" cy="5" r="2.4" fill="#FFD2B8" />
        </svg>
      </div>
      <span className="font-extrabold text-[17px] tracking-[-0.2px] text-ms-ink whitespace-nowrap">
        {t("brandTitle")}
      </span>
    </div>
  );

  // §3.5 Focus mode compressed TopBar
  if (focusMode) {
    return (
      <header className="h-[52px] shrink-0 px-5 flex items-center gap-3 select-none">
        {brandMark}
        <div className="flex-1" />
        <Button
          variant="line"
          size="sm"
          icon={<Minimize2 className="w-3.5 h-3.5" />}
          onClick={() => setFocusMode(false)}
        >
          {t("focusExit")}
        </Button>
        <Button
          variant="primary"
          size="sm"
          disabled={objectCount === 0 && !isPlayground}
          loading={isRendering}
          icon={<Play className="w-3.5 h-3.5 fill-current" />}
          onClick={onTriggerRender}
        >
          {isRendering
            ? t("ctaRendering", { p: Math.round(renderProgress) })
            : t("ctaRender")}
        </Button>
      </header>
    );
  }

  const envChipLabel =
    envStatus.kind === "playground"
      ? t("envChipPlayground")
      : envStatus.kind === "no_latex"
      ? t("envChipNoLatex")
      : t("envChipMissing");

  return (
    <header
      style={{ height: `${bp.metrics.topBarHeight}px` }}
      className={`shrink-0 flex items-center gap-3 select-none ${
        bp.isCompact ? "px-4" : "px-5"
      }`}
    >
      {brandMark}

      <div className="w-px h-[22px] bg-[#EADFD2] shrink-0" aria-hidden="true" />

      {/* Editable project title */}
      <div className="group flex items-center gap-1.5 min-w-0 max-w-[260px] lg:max-w-[320px]">
        <input
          type="text"
          value={title}
          onChange={(e) => updateMeta({ title: e.target.value })}
          placeholder={t("sceneTitlePlaceholder")}
          title={t("sceneTitleTooltip")}
          aria-label={t("sceneTitleTooltip")}
          className="bg-transparent text-[14px] font-semibold text-ms-ink placeholder:text-ms-faint px-2 py-1 -ml-2 rounded-ms-xs hover:bg-ms-surface/70 focus:bg-ms-surface focus:shadow-ms-1 transition-all truncate min-w-[90px] w-full"
        />
        <Pencil
          className="w-3.5 h-3.5 text-ms-faint opacity-45 group-hover:opacity-80 shrink-0 pointer-events-none"
          aria-hidden="true"
        />
      </div>

      {/* SaveStatus chip (§5.2) */}
      <div className="hidden md:flex items-center shrink-0">
        {activeProjectId ? (
          saveStatus === "saving" ? (
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ms-muted whitespace-nowrap">
              <Loader2 className="w-3.5 h-3.5 ms-spin text-primary" />
              {t("saveStatusSaving")}
            </span>
          ) : saveStatus === "error" ? (
            <button
              type="button"
              onClick={onRetrySave}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-sun-50 text-sun-800 text-[12.5px] font-semibold hover:bg-[#FDEBC0] transition-colors whitespace-nowrap"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              {t("saveStatusError")}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ms-muted whitespace-nowrap">
              <span
                className="w-[7px] h-[7px] rounded-full bg-mint inline-block"
                aria-hidden="true"
              />
              {t("saveStatusSaved")}
            </span>
          )
        ) : (
          <button
            type="button"
            onClick={onSaveNow}
            title={t("quickSaveTooltip")}
            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[12.5px] font-semibold text-ms-muted hover:bg-[#F3EADF] hover:text-ms-ink transition-colors whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            {t("saveStatusUnsaved")}
          </button>
        )}
      </div>

      <div className="flex-1 min-w-2" />

      {/* Undo / Redo */}
      <div className="flex items-center gap-1 shrink-0">
        <IconButton
          aria-label={t("undoTooltip")}
          disabled={pastStates.length === 0}
          onClick={() => undo()}
        >
          <Undo2 className="w-[18px] h-[18px]" />
        </IconButton>
        <IconButton
          aria-label={t("redoTooltip")}
          disabled={futureStates.length === 0}
          onClick={() => redo()}
        >
          <Redo2 className="w-[18px] h-[18px]" />
        </IconButton>
      </div>

      <div className="w-px h-[22px] bg-[#EADFD2] shrink-0" aria-hidden="true" />

      {/* Templates & Projects */}
      <div className="flex items-center gap-1 shrink-0">
        <Button
          variant="ghost"
          size="sm"
          icon={<LayoutGrid className="w-[16px] h-[16px]" />}
          title={t("templatesTooltip")}
          onClick={() => setTemplateGalleryOpen(true)}
          className="h-9 rounded-ms-sm px-3 text-[13.5px] font-medium"
        >
          {t("templatesBtn")}
        </Button>

        <Button
          variant="ghost"
          size="sm"
          icon={<Folder className="w-[16px] h-[16px]" />}
          title={t("projectsTooltip")}
          onClick={() => setProjectsModalOpen(true)}
          className="h-9 rounded-ms-sm px-3 text-[13.5px] font-medium"
          rightIcon={
            projectsCount > 0 ? (
              <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-full bg-[#EFE5D8] text-ms-muted leading-none">
                {projectsCount}
              </span>
            ) : undefined
          }
        >
          {t("projectsBtn")}
        </Button>
      </div>

      {/* Conditional EnvChip (quiet when ready!) */}
      {envStatus.showTopBarChip ? (
        <button
          type="button"
          title={t(envStatus.tooltipKey)}
          onClick={() => {
            if (envStatus.targetModal === "playground") {
              setPlaygroundModalOpen(true);
            } else {
              setEnvModalOpen(
                true,
                envStatus.kind === "no_latex" ? "tinytex" : null
              );
            }
          }}
          className={`h-8 px-2.5 rounded-full text-[12px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${envStatus.chipClass}`}
        >
          {envStatus.kind === "playground" ? (
            <Sparkles className="w-3.5 h-3.5" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5" />
          )}
          <span>{envChipLabel}</span>
        </button>
      ) : null}

      {/* 中 / EN language segmented */}
      <Segmented
        aria-label={t("langSwitchTooltip")}
        variant="warm"
        size="sm"
        value={lang}
        onChange={setLang}
        options={[
          { value: "zh", label: "中" },
          { value: "en", label: "EN" },
        ]}
      />

      {/* ⋯ AppMenu */}
      <AppMenu effectiveCode={effectiveCode} />
    </header>
  );
};
