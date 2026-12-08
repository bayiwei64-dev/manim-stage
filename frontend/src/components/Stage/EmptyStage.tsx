import React, { useMemo } from "react";
import { Plus } from "lucide-react";
import { BUILTIN_TEMPLATES, getLocalizedTemplates } from "../../templates";
import { useI18n, type MessageKey } from "../../i18n";
import { useProjectsStore } from "../../store/useProjectsStore";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { Coach } from "../common";
import { SchematicOverlay } from "./SchematicOverlay";

const FEATURED_TEMPLATE_SPECS: Array<{
  id: string;
  hintKey: MessageKey;
}> = [
  { id: "geometry-basics", hintKey: "emptyTplHintGeometry" },
  { id: "quadratic-explorer", hintKey: "emptyTplHintQuadratic" },
  { id: "calculus-dynamic", hintKey: "emptyTplHintCalculus" },
];

/** Display-only title cleaner: strips inline "(No LaTeX)" / "（免 LaTeX）" so the mint pill owns that badge cleanly. */
function stripNoLatexSuffix(title: string): string {
  return title
    .replace(/\s*[（(](?:免\s*LaTeX|No\s*LaTeX)[）)]\s*/gi, "")
    .trim();
}

/**
 * Concept A friendly EmptyStage inside the dark stage frame (§5.12 & `empty.png`):
 * Dashed '+' tile, clear onboarding copy, 3 real template starter cards (using SchematicOverlay compact),
 * "See all 8 templates ›" link, and optional first-run Coach bubble pointing left to the Block Drawer.
 */
export const EmptyStage: React.FC = () => {
  const { lang, t } = useI18n();
  const loadTemplate = useSceneStore((s) => s.loadTemplate);
  const setActiveProjectId = useProjectsStore((s) => s.setActiveProjectId);

  const resetForDocumentSwitch = useWorkbenchStore(
    (s) => s.resetForDocumentSwitch
  );
  const setActiveTemplateId = useWorkbenchStore((s) => s.setActiveTemplateId);
  const resetVisitedSteps = useWorkbenchStore((s) => s.resetVisitedSteps);
  const setStageView = useWorkbenchStore((s) => s.setStageView);
  const selectObject = useWorkbenchStore((s) => s.selectObject);
  const selectSettings = useWorkbenchStore((s) => s.selectSettings);
  const setTemplateGalleryOpen = useWorkbenchStore(
    (s) => s.setTemplateGalleryOpen
  );
  const coachStage = useWorkbenchStore((s) => s.coachStage);
  const setCoachStage = useWorkbenchStore((s) => s.setCoachStage);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const featuredCards = useMemo(() => {
    const localized = getLocalizedTemplates(lang);
    return FEATURED_TEMPLATE_SPECS.map((spec) => {
      const tpl = localized.find((item) => item.id === spec.id);
      if (!tpl) return null;
      return {
        tpl,
        cleanTitle: stripNoLatexSuffix(tpl.title),
        hint: t(spec.hintKey),
      };
    }).filter((x): x is NonNullable<typeof x> => x !== null);
  }, [lang, t]);

  const handlePickTemplate = (tplId: string, cleanTitle: string) => {
    loadTemplate(tplId, lang);
    resetForDocumentSwitch();
    setActiveTemplateId(tplId);
    setActiveProjectId(null);
    resetVisitedSteps();
    setStageView("canvas");
    setCoachStage("done");

    const objs = useSceneStore.getState().document.objects;
    const firstVisual = objs.find((o) => o.type !== "value_tracker") ?? objs[0];
    if (firstVisual) {
      selectObject(firstVisual.id);
    } else {
      selectSettings();
    }
    showToast(t("toastLoadedTemplate", { title: cleanTitle }), "success");
  };

  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center p-5 sm:p-7 text-center select-none overflow-hidden bg-ms-stage">
      {/* Subtle dark mathematical grid texture */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-25"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(148,163,184,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.16) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      />

      {/* Optional First-Run Coach Bubble pointing left toward the Block Drawer (`empty.png`) */}
      {coachStage === "pickBlock" && (
        <div className="hidden lg:block absolute left-3 top-[22%] z-20 text-left">
          <Coach
            tail="left"
            title={t("coachStartTitle")}
            body={t("coachStartBody")}
            onDismiss={() => setCoachStage("done")}
          />
        </div>
      )}

      <div className="relative z-10 w-full max-w-[660px] flex flex-col items-center gap-4">
        {/* Dashed '+' tile */}
        <div className="w-12 h-12 rounded-ms-md border-2 border-dashed border-white/25 bg-white/[0.04] flex items-center justify-center text-white/75">
          <Plus className="w-5 h-5" />
        </div>

        {/* Heading & Subheading */}
        <div className="space-y-1">
          <h2 className="text-[19px] font-extrabold text-white tracking-tight">
            {t("emptyTitle")}
          </h2>
          <p className="text-[13px] text-white/65">{t("emptySub")}</p>
        </div>

        {/* 3 Starter Template Cards */}
        <div className="w-full grid grid-cols-3 gap-3 mt-1">
          {featuredCards.map(({ tpl, cleanTitle, hint }) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => handlePickTemplate(tpl.id, cleanTitle)}
              className="group text-left rounded-ms-md bg-ms-surface p-2 shadow-ms-2 border-2 border-transparent hover:border-primary-ring hover:-translate-y-0.5 transition-all flex flex-col gap-2"
            >
              <div className="w-full h-[88px] sm:h-[96px] rounded-[10px] overflow-hidden bg-ms-stage relative">
                <SchematicOverlay
                  document={tpl.document}
                  selectedObjectId={null}
                  overlayMode={false}
                  interactive={false}
                  compact
                  fillContainer
                />
              </div>

              <div className="px-1 pb-0.5 space-y-1">
                <div className="text-[13px] font-bold text-ms-ink group-hover:text-primary-600 transition-colors truncate">
                  {cleanTitle}
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {!tpl.requiresLatex && (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-mint-50 text-mint-700 text-[10.5px] font-bold whitespace-nowrap">
                      {t("emptyTagNoLatex")}
                    </span>
                  )}
                  <span className="text-[11px] text-ms-muted truncate">
                    {hint}
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* See all templates link */}
        <button
          type="button"
          onClick={() => setTemplateGalleryOpen(true)}
          className="text-[12.5px] font-semibold text-primary-ring hover:text-white transition-colors mt-0.5"
        >
          {t("emptySeeAll", { n: BUILTIN_TEMPLATES.length })}
        </button>
      </div>
    </div>
  );
};
