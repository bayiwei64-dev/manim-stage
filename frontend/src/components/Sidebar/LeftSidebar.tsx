import React from "react";
import {
  AlertCircle,
  AlertTriangle,
  Copy,
  Layers,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  OBJECT_LIST,
  objectRegistry,
  type CompileResult,
  type ObjectCategory,
  type ObjectDescriptor,
  type ObjectType,
} from "../../core";
import {
  getLocalizedCategoryLabel,
  getLocalizedObjectMeta,
  useI18n,
} from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { IconByName } from "../common/IconByName";

interface LeftSidebarProps {
  compiled: CompileResult;
  width?: number;
}

const CATEGORIES: ObjectCategory[] = ["math", "graph", "geometry", "annotation"];

function descriptorNeedsLatex(desc: ObjectDescriptor<any, any>): boolean {
  if (typeof desc.requiresLatex === "function") {
    return desc.requiresLatex(desc.defaultProps as never);
  }
  return Boolean(desc.requiresLatex);
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  compiled,
  width,
}) => {
  const { lang, t } = useI18n();
  const objects = useSceneStore((s) => s.document.objects);
  const addObject = useSceneStore((s) => s.addObject);
  const duplicateObject = useSceneStore((s) => s.duplicateObject);
  const deleteObject = useSceneStore((s) => s.deleteObject);

  const selection = useWorkbenchStore((s) => s.selection);
  const selectObject = useWorkbenchStore((s) => s.selectObject);
  const selectSettings = useWorkbenchStore((s) => s.selectSettings);
  const openDeriveWizard = useWorkbenchStore((s) => s.openDeriveWizard);
  const envReport = useWorkbenchStore((s) => s.envReport);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const latexUnavailable = envReport !== null && !envReport.readyForLatex;

  const handleAddBlock = (type: ObjectType) => {
    const desc = objectRegistry[type];
    const meta = getLocalizedObjectMeta(desc, lang);
    const res = addObject(type, true, lang);
    selectObject(res.objectId);
    if (res.isNonVisual) {
      showToast(t("toastAddedNonVisual", { name: meta.displayName }), "info");
    } else if (latexUnavailable && descriptorNeedsLatex(desc)) {
      showToast(t("toastAddedLatexWarn", { name: meta.displayName }), "warning");
    } else {
      showToast(t("toastAddedObject", { name: meta.displayName }), "success");
    }
  };

  const handleDuplicate = (e: React.MouseEvent, objectId: string) => {
    e.stopPropagation();
    const newId = duplicateObject(objectId, lang);
    if (newId) {
      selectObject(newId);
      showToast(t("toastDuplicatedObject"), "info");
    }
  };

  const handleDelete = (e: React.MouseEvent, objectId: string, name: string) => {
    e.stopPropagation();
    deleteObject(objectId);
    if (selection.kind === "object" && selection.objectId === objectId) {
      const remaining = objects.filter((o) => o.id !== objectId);
      if (remaining.length > 0) {
        selectObject(remaining[0].id);
      } else {
        selectSettings();
      }
    }
    showToast(t("toastDeletedObject", { name }), "info");
  };

  const diagByObj = new Map<string, "error" | "warning">();
  for (const d of compiled.diagnostics) {
    if (!d.nodeId) continue;
    const prev = diagByObj.get(d.nodeId);
    if (d.severity === "error" || !prev) {
      diagByObj.set(d.nodeId, d.severity);
    }
  }

  return (
    <aside
      style={{ width: width ? `${width}px` : undefined }}
      className="w-[264px] shrink-0 bg-[#0F172A] border-r border-slate-400/15 flex flex-col overflow-hidden select-none"
    >
      {/* Top half: 14-Block Object Library */}
      <div className="flex flex-col min-h-0 border-b border-slate-400/15 max-h-[60%]">
        <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-slate-400/10 bg-[#131C31]/60">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Sparkles className="w-3.5 h-3.5 text-sky-400" />
            <span>{t("libraryTitle")}</span>
            <span className="text-[10px] font-mono text-slate-500">
              ({OBJECT_LIST.length})
            </span>
          </div>
          <span className="text-[10px] text-slate-400">{t("libraryHint")}</span>
        </div>

        <div className="p-2.5 overflow-y-auto space-y-3">
          {CATEGORIES.map((cat) => {
            const items = OBJECT_LIST.filter((d) => d.category === cat);
            if (items.length === 0) return null;
            return (
              <div key={cat} className="space-y-1.5">
                <div className="text-[11px] font-medium text-slate-400 px-0.5 flex items-center justify-between">
                  <span>{getLocalizedCategoryLabel(cat, lang)}</span>
                  <span className="text-[10px] font-mono text-slate-600">
                    {items.length}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {items.map((desc) => {
                    const meta = getLocalizedObjectMeta(desc, lang);
                    const needsLatex = descriptorNeedsLatex(desc);
                    const warnLatex = latexUnavailable && needsLatex;
                    const isNonVisual = Boolean(
                      (desc as { isNonVisual?: boolean }).isNonVisual
                    );

                    return (
                      <button
                        key={desc.type}
                        type="button"
                        onClick={() => handleAddBlock(desc.type)}
                        title={meta.description}
                        className={`group relative text-left px-2 py-1.5 rounded-xl border transition-all flex flex-col gap-1 ${
                          warnLatex
                            ? "bg-[#131C31]/70 border-amber-500/25 hover:border-amber-400/50 hover:bg-[#182235]"
                            : isNonVisual
                            ? "bg-[#171832] border-purple-400/25 hover:border-purple-400/55 hover:bg-[#1E2042]"
                            : "bg-[#131C31] border-slate-400/15 hover:border-sky-400/45 hover:bg-[#182235]"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="w-6 h-6 rounded-lg flex items-center justify-center border border-white/10"
                            style={{
                              backgroundColor: `${desc.defaultColor}20`,
                              color: desc.defaultColor,
                            }}
                          >
                            <IconByName name={desc.icon} className="w-3.5 h-3.5" />
                          </span>
                          <Plus className="w-3.5 h-3.5 text-slate-500 group-hover:text-sky-400 transition-colors" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11.5px] font-medium text-slate-200 group-hover:text-white truncate">
                            {meta.displayName}
                          </div>
                          {isNonVisual && (
                            <span className="inline-block mt-0.5 text-[9px] font-medium px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-200 border border-purple-400/35">
                              {t("nonVisualBadge")}
                            </span>
                          )}
                          {warnLatex && (
                            <span className="inline-block mt-0.5 text-[9px] font-medium px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              {t("needsLatexBadge")}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom half: Scene Outliner */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-slate-400/10 bg-[#131C31]/60">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Layers className="w-3.5 h-3.5 text-amber-400" />
            <span>{t("sceneObjectsTitle")}</span>
          </div>
          <span className="text-[10px] font-mono text-slate-400 bg-slate-800/80 px-1.5 py-0.5 rounded">
            {objects.length}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {objects.length === 0 ? (
            <div className="text-center py-8 px-3 text-xs text-slate-500 leading-relaxed whitespace-pre-line">
              {t("sceneObjectsEmpty")}
            </div>
          ) : (
            objects.map((obj) => {
              const desc = objectRegistry[obj.type];
              const meta = getLocalizedObjectMeta(desc, lang);
              const isNonVisual = Boolean(
                (desc as { isNonVisual?: boolean } | undefined)?.isNonVisual
              );
              const isSelected =
                selection.kind === "object" && selection.objectId === obj.id;
              const diagSeverity = diagByObj.get(obj.id);

              return (
                <div
                  key={obj.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => selectObject(obj.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      selectObject(obj.id);
                    }
                  }}
                  className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border cursor-pointer transition-all ${
                    isSelected
                      ? "bg-sky-500/15 border-sky-400/45 shadow-sm"
                      : "bg-transparent hover:bg-[#182235] border-transparent hover:border-slate-400/15"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isNonVisual ? (
                      <span className="text-[9px] font-mono font-semibold px-1 py-0.2 rounded bg-purple-500/20 text-purple-200 border border-purple-400/35 shrink-0">
                        f(t)
                      </span>
                    ) : (
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 ring-2 ring-white/10"
                        style={{ backgroundColor: obj.style.color }}
                      />
                    )}
                    <IconByName
                      name={desc?.icon}
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isSelected
                          ? "text-sky-300"
                          : isNonVisual
                          ? "text-purple-300"
                          : "text-slate-400"
                      }`}
                    />
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-medium truncate ${
                          isSelected ? "text-white" : "text-slate-200"
                        }`}
                      >
                        {obj.name}
                      </div>
                      <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
                        <span className="truncate">
                          {meta.displayName || obj.type}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className="font-mono text-slate-500 truncate">
                          {obj.varName}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    {diagSeverity === "error" && (
                      <AlertCircle className="w-3.5 h-3.5 text-rose-400 mr-0.5" />
                    )}
                    {diagSeverity === "warning" && (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 mr-0.5" />
                    )}

                    {obj.type === "math_tex" && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDeriveWizard(obj.id);
                        }}
                        title={t("outlinerDeriveTooltip")}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-amber-300 hover:text-amber-200 hover:bg-amber-500/15 transition-all"
                      >
                        <Sparkles className="w-3 h-3" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => handleDuplicate(e, obj.id)}
                      title={t("outlinerDuplicateTooltip")}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-slate-400 hover:text-sky-300 hover:bg-slate-700/60 transition-all"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDelete(e, obj.id, obj.name)}
                      title={t("outlinerDeleteTooltip")}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 transition-all"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
};
