import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Copy,
  Layers,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { objectRegistry, type CompileResult } from "../../core";
import { getFriendlyBlockName, useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { Button, IconByName } from "../common";

export interface LayersPanelProps {
  compiled: CompileResult;
}

/**
 * Layers outliner drawer panel (§5.10).
 * Ports LeftSidebar outliner (select, double-click rename, ✨ derive, duplicate,
 * delete with undo toast, ValueTracker f(t) badge + note, diagnostic icons) to Concept A.
 */
export const LayersPanel: React.FC<LayersPanelProps> = ({ compiled }) => {
  const { lang, t } = useI18n();
  const objects = useSceneStore((s) => s.document.objects);
  const updateObjectMeta = useSceneStore((s) => s.updateObjectMeta);
  const duplicateObject = useSceneStore((s) => s.duplicateObject);
  const deleteObject = useSceneStore((s) => s.deleteObject);

  const selection = useWorkbenchStore((s) => s.selection);
  const selectObject = useWorkbenchStore((s) => s.selectObject);
  const selectSettings = useWorkbenchStore((s) => s.selectSettings);
  const openDeriveWizard = useWorkbenchStore((s) => s.openDeriveWizard);
  const setDrawerPanel = useWorkbenchStore((s) => s.setDrawerPanel);
  const setActiveStep = useWorkbenchStore((s) => s.setActiveStep);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");

  const diagByObj = useMemo(() => {
    const map = new Map<string, "error" | "warning">();
    for (const d of compiled.diagnostics) {
      if (!d.nodeId) continue;
      const prev = map.get(d.nodeId);
      if (d.severity === "error" || !prev) {
        map.set(d.nodeId, d.severity);
      }
    }
    return map;
  }, [compiled.diagnostics]);

  const handleDuplicate = (e: React.MouseEvent, objectId: string) => {
    e.stopPropagation();
    const copyId = duplicateObject(objectId, lang);
    if (copyId) {
      selectObject(copyId);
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
    showToast(t("toastDeletedUndo", { name }), "info", {
      label: t("toastUndoAction"),
      onClick: () => useSceneStore.temporal.getState().undo(),
    });
  };

  const commitRename = (objectId: string) => {
    const trimmed = draftName.trim();
    if (trimmed) {
      updateObjectMeta(objectId, { name: trimmed });
    }
    setEditingId(null);
  };

  return (
    <aside className="h-full bg-ms-surface rounded-ms-xl shadow-ms-1 px-[18px] pt-5 pb-4 flex flex-col select-none">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <h2 className="text-[18px] font-extrabold text-ms-ink">
            {t("layersTitle")}
          </h2>
          <span className="text-[12px] font-bold text-ms-muted bg-[#F7F1EA] px-2.5 py-0.5 rounded-full">
            {t("layersCount", { n: objects.length })}
          </span>
        </div>
      </div>

      {/* Object list */}
      <div className="flex-1 min-h-0 overflow-y-auto mt-3.5 space-y-1.5 pr-0.5 -mr-0.5">
        {objects.length === 0 ? (
          <div className="py-10 px-3 text-center rounded-ms-lg border-[1.5px] border-dashed border-ms-line-strong bg-ms-surface-2">
            <div className="w-10 h-10 rounded-ms-sm bg-[#F7F1EA] text-ms-faint grid place-items-center mx-auto mb-2.5">
              <Layers className="w-5 h-5" />
            </div>
            <p className="text-[13px] text-ms-muted whitespace-pre-line leading-relaxed">
              {t("sceneObjectsEmpty")}
            </p>
            <Button
              variant="soft"
              size="sm"
              icon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => {
                setActiveStep(1, "user");
                setDrawerPanel("blocks");
              }}
              className="mt-3"
            >
              {t("drawerBlocksTitle")}
            </Button>
          </div>
        ) : (
          objects.map((obj) => {
            const desc = objectRegistry[obj.type];
            const isSelected =
              selection.kind === "object" && selection.objectId === obj.id;
            const diag = diagByObj.get(obj.id);
            const isNonVisual = Boolean(desc?.isNonVisual);
            const friendlyType = getFriendlyBlockName(obj.type, lang);
            const isEditing = editingId === obj.id;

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
                title={`${obj.name} · ${obj.varName}`}
                className={`group rounded-ms-md border-[1.5px] px-2.5 py-2 cursor-pointer transition-all duration-fast ease-ms ${
                  isSelected
                    ? "border-primary-ring bg-primary-25 shadow-[0_0_0_3px_#F1EDFF]"
                    : "border-ms-line bg-ms-surface-2 hover:bg-ms-surface hover:border-ms-line-strong"
                }`}
              >
                <div className="flex items-center gap-2">
                  {/* Color dot or ValueTracker f(t) badge */}
                  {isNonVisual ? (
                    <span className="w-6 h-6 rounded-[8px] bg-sun-50 text-sun-800 font-mono text-[10px] font-bold grid place-items-center shrink-0">
                      f(t)
                    </span>
                  ) : (
                    <span className="w-6 h-6 rounded-[8px] bg-[#F7F1EA] grid place-items-center shrink-0 relative">
                      <IconByName
                        name={desc?.icon}
                        className="w-3.5 h-3.5 text-ms-muted"
                      />
                      <span
                        className="w-2 h-2 rounded-full absolute -bottom-0.5 -right-0.5 ring-2 ring-white"
                        style={{ backgroundColor: obj.style.color }}
                      />
                    </span>
                  )}

                  {/* Name & friendly type */}
                  <div className="flex-1 min-w-0">
                    {isEditing ? (
                      <input
                        type="text"
                        value={draftName}
                        autoFocus
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setDraftName(e.target.value)}
                        onBlur={() => commitRename(obj.id)}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === "Enter") commitRename(obj.id);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        className="w-full px-1.5 py-0.5 rounded bg-ms-surface border border-primary text-[13px] font-bold text-ms-ink outline-none"
                      />
                    ) : (
                      <div
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          setEditingId(obj.id);
                          setDraftName(obj.name);
                        }}
                        className={`text-[13.5px] font-bold truncate leading-tight ${
                          isSelected ? "text-primary-700" : "text-ms-ink"
                        }`}
                      >
                        {obj.name}
                      </div>
                    )}
                    <div className="text-[11.5px] text-ms-faint truncate mt-0.5">
                      {friendlyType}
                    </div>
                  </div>

                  {/* Diagnostic icon */}
                  {diag === "error" ? (
                    <AlertCircle
                      className="w-4 h-4 text-rose2-700 shrink-0"
                      aria-label="Error"
                    />
                  ) : diag === "warning" ? (
                    <AlertTriangle
                      className="w-4 h-4 text-sun-800 shrink-0"
                      aria-label="Warning"
                    />
                  ) : null}

                  {/* Hover actions */}
                  <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                    {obj.type === "math_tex" ? (
                      <button
                        type="button"
                        title={t("outlinerDeriveTooltip")}
                        aria-label={t("outlinerDeriveTooltip")}
                        onClick={(e) => {
                          e.stopPropagation();
                          selectObject(obj.id);
                          openDeriveWizard(obj.id);
                        }}
                        className="w-6 h-6 rounded-[8px] grid place-items-center text-primary-600 hover:bg-primary-50 transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      title={t("outlinerDuplicateTooltip")}
                      aria-label={t("outlinerDuplicateTooltip")}
                      onClick={(e) => handleDuplicate(e, obj.id)}
                      className="w-6 h-6 rounded-[8px] grid place-items-center text-ms-muted hover:bg-[#F3EADF] hover:text-ms-ink transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title={t("outlinerDeleteTooltip")}
                      aria-label={t("outlinerDeleteTooltip")}
                      onClick={(e) => handleDelete(e, obj.id, obj.name)}
                      className="w-6 h-6 rounded-[8px] grid place-items-center text-rose2-700 hover:bg-rose2-50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Non-visual ValueTracker hint (§5.10) */}
                {isNonVisual ? (
                  <div className="mt-1.5 text-[11px] text-sun-800 bg-sun-50 rounded-[8px] px-2 py-1 leading-snug">
                    {t("cardTrackerNote")}
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
