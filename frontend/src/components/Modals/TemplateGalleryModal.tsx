import React, { useMemo, useState } from "react";
import { BookOpen, Film, Layers, Play, Sparkles, X } from "lucide-react";
import { getLocalizedTemplates } from "../../templates";
import type { TemplateDescriptor } from "../../core";
import { useI18n, type MessageKey } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useProjectsStore } from "../../store/useProjectsStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { SchematicOverlay } from "../Stage/SchematicOverlay";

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

export const TemplateGalleryModal: React.FC = () => {
  const { lang, t } = useI18n();
  const {
    templateGalleryOpen,
    setTemplateGalleryOpen,
    activeTemplateId,
    setActiveTemplateId,
    selectObject,
    selectSettings,
    resetForDocumentSwitch,
    setStageView,
    envReport,
    showToast,
  } = useWorkbenchStore();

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={() => setTemplateGalleryOpen(false)}
    >
      <div
        className="w-full max-w-5xl rounded-2xl bg-[#131C31] border border-slate-400/20 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-400/15 bg-[#0F172A]/85 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-300">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
                {t("galleryTitle")}
                <span className="text-[11px] font-mono font-normal px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/25">
                  {t("galleryCountBadge", { count: templates.length })}
                </span>
              </h2>
              <p className="text-xs text-slate-400">{t("gallerySubtitle")}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setTemplateGalleryOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/50 transition-colors"
            title={t("closeBtn")}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Category Filter Pills */}
        <div className="px-6 py-3 border-b border-slate-400/10 bg-[#0F172A]/45 flex items-center gap-2 flex-wrap">
          {FILTER_TABS.map((tab) => {
            const count = templates.filter((tpl) =>
              matchesFilter(tpl, tab.key)
            ).length;
            const active = activeFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveFilter(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                  active
                    ? "bg-sky-500/20 text-sky-200 border-sky-400/50 shadow-sm"
                    : "bg-[#182235] text-slate-300 border-slate-400/15 hover:border-slate-400/35 hover:text-white"
                }`}
              >
                <span>{t(tab.labelKey)}</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                    active
                      ? "bg-sky-400/25 text-sky-100"
                      : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Visual Card Grid */}
        <div className="flex-1 overflow-y-auto p-6">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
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
                    className={`group rounded-2xl border overflow-hidden flex flex-col transition-all bg-[#0F172A] ${
                      isActive
                        ? "border-sky-400/60 ring-1 ring-sky-400/30 shadow-lg shadow-sky-500/10"
                        : "border-slate-400/15 hover:border-sky-400/40 hover:shadow-xl"
                    }`}
                  >
                    {/* Live Mini Schematic Preview */}
                    <div className="h-40 bg-[#070B14] border-b border-slate-400/10 relative flex items-center justify-center p-2.5 overflow-hidden">
                      <div
                        className={`relative rounded-lg overflow-hidden border border-slate-400/15 shadow-inner ${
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
                        <span
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md border backdrop-blur-sm ${
                            aspect === "9:16"
                              ? "bg-purple-500/25 text-purple-200 border-purple-400/40"
                              : aspect === "1:1"
                              ? "bg-indigo-500/25 text-indigo-200 border-indigo-400/40"
                              : "bg-slate-900/80 text-slate-300 border-slate-600/60"
                          }`}
                        >
                          {aspect}
                        </span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded-md border backdrop-blur-sm ${
                            tpl.requiresLatex
                              ? needsLatexWarn
                                ? "bg-amber-500/25 text-amber-200 border-amber-400/45"
                                : "bg-sky-500/20 text-sky-200 border-sky-400/35"
                              : "bg-emerald-500/20 text-emerald-200 border-emerald-400/35"
                          }`}
                        >
                          {tpl.requiresLatex
                            ? t("galleryHasLatex")
                            : t("galleryNoLatex")}
                        </span>
                      </div>

                      {isActive && (
                        <span className="absolute top-2 left-2 inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-md bg-sky-500 text-slate-950 shadow">
                          <Sparkles className="w-2.5 h-2.5" />
                          {t("galleryCurrentBadge")}
                        </span>
                      )}
                    </div>

                    {/* Card Details */}
                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="text-sm font-semibold text-slate-100 leading-snug">
                          {tpl.title}
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                          {tpl.description}
                        </p>
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {tpl.tags.slice(0, 4).map((tag) => (
                            <span
                              key={tag}
                              className="text-[10px] text-slate-400 bg-slate-800/80 px-1.5 py-0.5 rounded"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-400/10">
                        <div className="flex items-center gap-3 text-[11px] text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <Layers className="w-3 h-3 text-amber-400" />
                            {t("galleryObjectsCount", {
                              count: tpl.document.objects.length,
                            })}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Film className="w-3 h-3 text-sky-400" />
                            {t("galleryStepsCount", {
                              count: tpl.document.timeline.length,
                            })}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleLoad(tpl)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-500/20 hover:bg-sky-400 text-sky-200 hover:text-slate-950 border border-sky-400/35 transition-colors"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          {t("galleryLoadBtn")}
                        </button>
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
