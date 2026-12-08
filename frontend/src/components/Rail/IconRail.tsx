import React, { useState } from "react";
import {
  Activity,
  Clapperboard,
  HelpCircle,
  Keyboard,
  Layers,
  Lightbulb,
  Puzzle,
  ShieldCheck,
} from "lucide-react";
import { useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import {
  useWorkbenchStore,
  type FlowStep,
  type RailTab,
} from "../../store/useWorkbenchStore";
import { MenuItem, Popover } from "../common";

/**
 * Concept A 68px left navigation rail (§5.6; design-a/index.html L449-460).
 * Mirrors Steps ①②③ plus Layers toggle and Help mini-popover.
 */
export const IconRail: React.FC = () => {
  const { t } = useI18n();
  const objectCount = useSceneStore((s) => s.document.objects.length);

  const activeStep = useWorkbenchStore((s) => s.activeStep);
  const drawerPanel = useWorkbenchStore((s) => s.drawerPanel);
  const drawerCollapsed = useWorkbenchStore((s) => s.drawerCollapsed);
  const allBlocksOpen = useWorkbenchStore((s) => s.allBlocksOpen);
  const isPlayground = useWorkbenchStore((s) => s.isPlayground);

  const setActiveStep = useWorkbenchStore((s) => s.setActiveStep);
  const setDrawerPanel = useWorkbenchStore((s) => s.setDrawerPanel);
  const setDrawerCollapsed = useWorkbenchStore((s) => s.setDrawerCollapsed);
  const setAllBlocksOpen = useWorkbenchStore((s) => s.setAllBlocksOpen);
  const setShortcutsModalOpen = useWorkbenchStore(
    (s) => s.setShortcutsModalOpen
  );
  const setEnvModalOpen = useWorkbenchStore((s) => s.setEnvModalOpen);
  const setPlaygroundModalOpen = useWorkbenchStore(
    (s) => s.setPlaygroundModalOpen
  );
  const replayTour = useWorkbenchStore((s) => s.replayTour);

  const [helpOpen, setHelpOpen] = useState(false);

  const handleStepClick = (step: FlowStep, tab: RailTab) => {
    if (allBlocksOpen) setAllBlocksOpen(false);
    const isCurrentlyShown =
      !drawerCollapsed && activeStep === step && drawerPanel === tab;
    if (isCurrentlyShown) {
      setDrawerCollapsed(true);
      return;
    }
    setActiveStep(step, "user");
    setDrawerPanel(tab);
    if (drawerCollapsed) setDrawerCollapsed(false);
  };

  const handleLayersClick = () => {
    if (allBlocksOpen) setAllBlocksOpen(false);
    if (!drawerCollapsed && drawerPanel === "layers") {
      setDrawerCollapsed(true);
      return;
    }
    setDrawerPanel("layers");
    if (drawerCollapsed) setDrawerCollapsed(false);
  };

  const stepItems: Array<{
    step: FlowStep;
    tab: RailTab;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      step: 1,
      tab: "blocks",
      label: t("railBlocks"),
      icon: <Puzzle className="w-[21px] h-[21px]" strokeWidth={2} />,
    },
    {
      step: 2,
      tab: "animations",
      label: t("railAnimate"),
      icon: <Activity className="w-[21px] h-[21px]" strokeWidth={2} />,
    },
    {
      step: 3,
      tab: "render",
      label: t("railExport"),
      icon: <Clapperboard className="w-[21px] h-[21px]" strokeWidth={2} />,
    },
  ];

  const isLayersActive = !drawerCollapsed && drawerPanel === "layers";

  return (
    <nav
      aria-label={t("stepBarLabel")}
      className="w-[68px] h-full bg-ms-surface rounded-ms-xl shadow-ms-1 flex flex-col items-center py-3 gap-1.5 select-none"
    >
      {stepItems.map((item) => {
        const isActive =
          !drawerCollapsed &&
          activeStep === item.step &&
          drawerPanel !== "layers";
        const isCollapsedCurrent = drawerCollapsed && activeStep === item.step;

        return (
          <button
            key={item.step}
            type="button"
            aria-pressed={isActive}
            onClick={() => handleStepClick(item.step, item.tab)}
            title={`${item.step}. ${item.label}`}
            className={`relative w-[54px] h-[58px] rounded-[15px] flex flex-col items-center justify-center gap-1 text-[11.5px] font-semibold whitespace-nowrap transition-all duration-fast ease-ms ${
              isActive
                ? "bg-primary-50 text-primary-600"
                : "text-ms-muted hover:bg-ms-sunken hover:text-ms-ink"
            }`}
          >
            <span
              className={`absolute top-[3px] right-[2px] w-[15px] h-[15px] rounded-full text-[9.5px] font-extrabold grid place-items-center ${
                isActive
                  ? "bg-primary text-white"
                  : isCollapsedCurrent
                  ? "bg-primary text-white ring-2 ring-primary-50"
                  : "bg-[#F3ECE3] text-ms-muted"
              }`}
            >
              {item.step}
            </span>
            {item.icon}
            <span className="leading-none">{item.label}</span>
          </button>
        );
      })}

      <hr className="w-8 border-0 border-t-[1.5px] border-[#F2E9DE] my-1" />

      <button
        type="button"
        aria-pressed={isLayersActive}
        onClick={handleLayersClick}
        title={`${t("railLayers")} (${objectCount})`}
        className={`relative w-[54px] h-[58px] rounded-[15px] flex flex-col items-center justify-center gap-1 text-[11.5px] font-semibold whitespace-nowrap transition-all duration-fast ease-ms ${
          isLayersActive
            ? "bg-primary-50 text-primary-600"
            : "text-ms-muted hover:bg-ms-sunken hover:text-ms-ink"
        }`}
      >
        {objectCount > 0 ? (
          <span
            className={`absolute top-[3px] right-[2px] min-w-[16px] h-[15px] px-1 rounded-full text-[9.5px] font-extrabold grid place-items-center ${
              isLayersActive
                ? "bg-primary text-white"
                : "bg-[#F3ECE3] text-ms-muted"
            }`}
          >
            {objectCount}
          </span>
        ) : null}
        <Layers className="w-[21px] h-[21px]" strokeWidth={2} />
        <span className="leading-none">{t("railLayers")}</span>
      </button>

      <div className="flex-1" />

      <Popover
        open={helpOpen}
        onOpenChange={setHelpOpen}
        side="top"
        align="start"
        width={220}
        aria-label={t("railHelp")}
        trigger={
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={helpOpen}
            onClick={() => setHelpOpen((prev) => !prev)}
            title={t("railHelp")}
            className={`w-[54px] h-[58px] rounded-[15px] flex flex-col items-center justify-center gap-1 text-[11.5px] font-semibold whitespace-nowrap transition-all duration-fast ease-ms ${
              helpOpen
                ? "bg-[#F3EADF] text-ms-ink"
                : "text-ms-muted hover:bg-ms-sunken hover:text-ms-ink"
            }`}
          >
            <HelpCircle className="w-[21px] h-[21px]" strokeWidth={2} />
            <span className="leading-none">{t("railHelp")}</span>
          </button>
        }
      >
        <MenuItem
          icon={<Keyboard className="w-4 h-4" />}
          label={t("appMenuShortcuts")}
          trailing="?"
          onClick={() => {
            setHelpOpen(false);
            setShortcutsModalOpen(true);
          }}
        />
        <MenuItem
          icon={<Lightbulb className="w-4 h-4" />}
          label={t("appMenuReplayTour")}
          onClick={() => {
            setHelpOpen(false);
            replayTour();
            setActiveStep(1, "user");
          }}
        />
        <MenuItem
          icon={<ShieldCheck className="w-4 h-4" />}
          label={t("appMenuEnv")}
          onClick={() => {
            setHelpOpen(false);
            if (isPlayground) {
              setPlaygroundModalOpen(true);
            } else {
              setEnvModalOpen(true);
            }
          }}
        />
      </Popover>
    </nav>
  );
};
