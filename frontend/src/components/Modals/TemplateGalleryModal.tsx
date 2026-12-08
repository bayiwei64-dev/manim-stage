import React, { useMemo, useState } from "react";
import { BookOpen, Film, Layers, Play, Sparkles, X } from "lucide-react";
import { getLocalizedTemplates } from "../../templates";
import type { TemplateDescriptor } from "../../core";
import { useI18n, type MessageKey } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useProjectsStore } from "../../store/useProjectsStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { SchematicOverlay } from "../Stage/SchematicOverlay";
import { Button, Chip, IconButton } from "../common";

type FilterKey = "all" | "math" | "graph" | "geometry" | "shorts";

const FILTER_TABS: Array<{ key: FilterKey; labelKey: MessageKey }> = [
  { key: "all", labelKey: "galleryFilterAll" },
  { key: "math", labelKey: "galleryFilterMath" },
  { key: "graph", labelKey: "galleryFilterGraph" },
  { key: "geometry", labelKey: "galleryFilterGeometry" },
  { key: "shorts", labelKey: "galleryFilterShorts" },
];

function matchesFilter(tpl: TemplateDescriptor, filter: FilterKey): boolean {
  if (filter === "all") return true;
  const cat = tpl.category.toLowerCase();
  if (filter === "shorts") {
    return (
      tpl.document.settings.aspectRatio === "9:16" ||
      cat.includes("竖屏") ||
      cat.includes("short")
    );
  }
  if (filter === "math") {
    return (
      cat.includes("数学推导") ||
      cat.includes("proof") ||
      cat.includes("derivation") ||
      cat.includes("formula")
    );
  }
  if (filter === "graph") {
    return (
      cat.includes("函数图像") ||
      cat.includes("graph") ||
      cat.includes("calculus") ||
      cat.includes("function")
    );
  }
  if (filter === "geometry") {
    return cat.includes("几何演示") || cat.includes("geometry");
  }
  return true;
}

/**
 * Classroom Template Gallery Modal (warm light Concept A restyle, §5.21).
 */
export const TemplateGalleryModal: React.FC = () => {
  const { lang, t } = useI18n();
  const templateGalleryOpen = useWorkbenchStore((s) => s.templateGalleryOpen);
  const setTemplateGalleryOpen = useWorkbenchStore(
    (s) => s.setTemplateGalleryOpen
  );
  const activeTemplateId = useWorkbenchStore((s) => s.activeTemplateId);
  const setActiveTemplateId = useWorkbenchStore((s) => s.setActiveTemplateId);
  const selectObject = useWorkbenchStore((s) => s.selectObject);
  const selectSettings = useWorkbenchStore((s) => s.selectSettings);
  const resetForDocumentSwitch = useWorkbenchStore(
    (s) => s.resetForDocumentSwitch
  );
  const setStageView = useWorkbenchStore((s) => s.setStageView);
  const setActiveStep = useWorkbenchStore((s) => s.setActiveStep);
  const resetVisitedSteps = useWorkbenchStore((s) => s.resetVisitedSteps);
  const envReport = useWorkbenchStore((s) => s.envReport);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const loadTemplate = useSceneStore((s) => s.loadTemplate);
  const setActiveProjectId = useProjectsStore((s) => s.setActiveProjectId);

  const [activeFilter, setActiveFilter] = useState<FilterKey>("all");

  const templates = useMemo(() => getLocalizedTemplates(lang), [lang]);
  const filtered = useMemo(
    () => templates.filter((tpl) => matchesFilter(tpl, activeFilter)),
    [templates, activeFilter]
  );

  if (!templateGalleryOpen) return null;

  const handleLoad = (tpl: TemplateDescriptor) => {
    const loaded = loadTemplate(tpl.id, lang);
    if (!loaded) return;
    setActiveTemplateId(tpl.id);
    setActiveProjectId(null);
    resetForDocumentSwitch();
    setStageView("canvas");
    setActiveStep(1, "user");
    resetVisitedSteps();
    if (loaded.objects.length > 0) {
      selectObject(loaded.objects[0].id);
    } else {
      selectSettings();
    }
    setTemplateGalleryOpen(false);
    showToast(t("toastLoadedTemplate", { title: tpl.title }), "success");
  };

  const latexMissingGlobal = envReport !== null && !envReport.readyForLatex;

  return (
    <div
      className="fixed inset-0 z-modal flex items-center justify-center bg-[rgba(43,37,64,0.22)] backdrop-blur-[2px] p-4"
      onClick={() => setTemplateGalleryOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="template-gallery-title"
        className="w-full max-w-5xl rounded-ms-xl bg-ms-surface border border-ms-line shadow-ms-3 overflow-hidden flex flex-col max-h-[88vh] animate-ms-pop"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-ms-line flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-ms-sm bg-peach-50 text-peach-700 grid place-items-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="template-gallery-title"
                className="text-[16px] font-extrabold text-ms-ink flex items-center gap-2"
              >
                {t("galleryTitle")}
                <span className="text-[11.5px] font-bold px-2 py-0.5 rounded-full bg-primary-50 text-primary-700">
                  {t("galleryCountBadge", { count: templates.length })}
                </span>
              </h2>
              <p className="text-[12.5px] text-ms-muted">
                {t("gallerySubtitle")}
              </p>
            </div>
          </div>

          <IconButton
            aria-label={t("closeBtn")}
            size="sm"
            onClick={() => setTemplateGalleryOpen(false)}
          >
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        {/* Category Filter Pills */}
        <div className="px-6 py-3 border-b border-ms-line bg-ms-surface-2 flex items-center gap-2 flex-wrap">
          {FILTER_TABS.map((tab) => {
            const count = templates.filter((tpl) =>
              matchesFilter(tpl, tab.key)
            ).length;
            const active = activeFilter === tab.key;
            return (
              <Chip
                key={tab.key}
                selected={active}
                onClick={() => setActiveFilter(tab.key)}
              >
                <span>{t(tab.labelKey)}</span>
                <span className="text-[11px] font-mono opacity-80">
                  {count}
                </span>
              </Chip>
            );
          })}
        </div>

        {/* Visual Card Grid */}
        <div className="flex-1 overflow-y-auto p-6 bg-ms-bg/50">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-[14px] text-ms-muted">
              {t("galleryEmpty")}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((tpl) => {
                const isActive = tpl.id === activeTemplateId;
                const aspect = tpl.document.settings.aspectRatio;
                const needsLatexWarn = latexMissingGlobal && tpl.requiresLatex;

                return (
                  <div
                    key={tpl.id}
                    className={`group rounded-ms-lg border-[1.5px] overflow-hidden flex flex-col transition-all bg-ms-surface ${
                      isActive
                        ? "border-primary-ring shadow-[0_0_0_3px_#EFEBFF]"
                        : "border-ms-line hover:border-primary-ring hover:shadow-ms-2"
                    }`}
                  >
                    {/* Live Mini Stage Thumbnail (dark stage kept intentionally per §10) */}
                    <div className="h-40 bg-ms-stage border-b border-ms-line relative flex items-center justify-center p-2.5 overflow-hidden">
                      <div
                        className={`relative rounded-lg overflow-hidden border border-white/10 ${
                          aspect === "9:16"
                            ? "aspect-[9/16] h-full"
                            : aspect === "1:1"
                            ? "aspect-square h-full"
                            : "aspect-video w-full max-h-full"
                        }`}
                      >
                        <SchematicOverlay
                          document={tpl.document}
                          selectedObjectId={null}
                          onSelectObject={() => {}}
                          overlayMode={false}
                          interactive={false}
                          compact
                        />
                      </div>

                      <div className="absolute top-2 right-2 flex items-center gap-1">
                        <span className="text-[10.5px] font-mono font-bold px-2 py-0.5 rounded-full bg-ms-surface/90 text-ms-ink shadow-sm">
                          {aspect}
                        </span>
                        <span
                          className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full shadow-sm ${
                            tpl.requiresLatex
                              ? needsLatexWarn
                                ? "bg-sun-50 text-sun-800"
                                : "bg-primary-50 text-primary-700"
                              : "bg-mint-50 text-mint-700"
                          }`}
                        >
                          {tpl.requiresLatex
                            ? t("galleryHasLatex")
                            : t("galleryNoLatex")}
                        </span>
                      </div>

                      {isActive && (
                        <span className="absolute top-2 left-2 inline-flex items-center gap-1 text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-primary text-white shadow">
                          <Sparkles className="w-2.5 h-2.5" />
                          {t("galleryCurrentBadge")}
                        </span>
                      )}
                    </div>

                    {/* Card Details */}
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="text-[14.5px] font-bold text-ms-ink leading-snug">
                          {tpl.title}
                        </div>
                        <p className="text-[12.5px] text-ms-muted leading-relaxed line-clamp-2">
                          {tpl.description}
                        </p>
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {tpl.tags.slice(0, 4).map((tag) => (
                            <span
                              key={tag}
                              className="text-[11px] font-medium text-ms-faint bg-ms-sunken px-2 py-0.5 rounded-full"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2.5 border-t border-ms-line">
                        <div className="flex items-center gap-3 text-[12px] text-ms-muted">
                          <span className="inline-flex items-center gap-1">
                            <Layers className="w-3.5 h-3.5 text-peach-700" />
                            {t("galleryObjectsCount", {
                              count: tpl.document.objects.length,
                            })}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Film className="w-3.5 h-3.5 text-primary-600" />
                            {t("galleryStepsCount", {
                              count: tpl.document.timeline.length,
                            })}
                          </span>
                        </div>

                        <Button
                          variant="soft"
                          size="sm"
                          icon={<Play className="w-3 h-3 fill-current" />}
                          onClick={() => handleLoad(tpl)}
                        >
                          {t("galleryLoadBtn")}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
