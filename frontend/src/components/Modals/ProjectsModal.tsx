import React, { useRef, useState } from "react";
import {
  Check,
  Clock,
  Copy,
  FilePlus2,
  Film,
  FolderHeart,
  FolderOpen,
  Layers,
  Pencil,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { parseSceneDocument, type AspectRatio } from "../../core";
import { useI18n, type Language } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useProjectsStore, type SavedProject } from "../../store/useProjectsStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";

function formatTimestamp(
  ts: number,
  lang: Language,
  t: (k: "timeJustNow" | "timeMinsAgo" | "timeHoursAgo", p?: Record<string, number>) => string
): string {
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return t("timeJustNow");
  if (diffSec < 3600) return t("timeMinsAgo", { n: Math.floor(diffSec / 60) });
  if (diffSec < 86400) return t("timeHoursAgo", { n: Math.floor(diffSec / 3600) });
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return lang === "zh"
    ? `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
    : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const ProjectsModal: React.FC = () => {
  const { lang, t } = useI18n();
  const document = useSceneStore((s) => s.document);
  const loadDocument = useSceneStore((s) => s.loadDocument);

  const {
    projects,
    activeProjectId,
    saveCurrentProject,
    saveAsNewProject,
    loadProject,
    renameProject,
    duplicateProject,
    deleteProject,
    createBlankProject,
  } = useProjectsStore();

  const {
    projectsModalOpen,
    setProjectsModalOpen,
    setActiveTemplateId,
    resetForDocumentSwitch,
    selectObject,
    selectSettings,
    setStageView,
    showToast,
  } = useWorkbenchStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [blankAspect, setBlankAspect] = useState<AspectRatio>("16:9");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!projectsModalOpen) return null;

  const handleSaveCurrent = () => {
    const saved = saveCurrentProject(document);
    showToast(t("toastSavedProject", { title: saved.title }), "success");
  };

  const handleSaveAsNew = () => {
    const suffix = lang === "zh" ? "（快照）" : " (Snapshot)";
    const saved = saveAsNewProject(document, `${document.meta.title}${suffix}`);
    showToast(t("toastSavedCopy", { title: saved.title }), "success");
  };

  const handleOpenProject = (proj: SavedProject) => {
    const doc = loadProject(proj.id);
    if (!doc) return;
    loadDocument(doc);
    resetForDocumentSwitch();
    setActiveTemplateId("custom");
    setStageView("canvas");
    if (doc.objects.length > 0) {
      selectObject(doc.objects[0].id);
    } else {
      selectSettings();
    }
    setProjectsModalOpen(false);
    showToast(t("toastOpenedProject", { title: proj.title }), "success");
  };

  const handleCreateBlank = () => {
    const { document: blankDoc } = createBlankProject(blankAspect, lang);
    loadDocument(blankDoc);
    resetForDocumentSwitch();
    setActiveTemplateId("custom");
    selectSettings();
    setStageView("canvas");
    setProjectsModalOpen(false);
    showToast(t("toastCreatedBlank", { aspect: blankAspect }), "success");
  };

  const handleCommitRename = (id: string) => {
    if (editingTitle.trim()) {
      renameProject(id, editingTitle.trim());
      showToast(t("toastRenamedProject"), "info");
    }
    setEditingId(null);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseSceneDocument(text, lang);
      if (!parsed.ok) {
        showToast(t("toastImportFailed", { error: parsed.error }), "error");
        return;
      }
      const saved = saveAsNewProject(parsed.data, parsed.data.meta.title);
      loadDocument(parsed.data);
      resetForDocumentSwitch();
      setActiveTemplateId("custom");
      setStageView("canvas");
      if (parsed.data.objects.length > 0) {
        selectObject(parsed.data.objects[0].id);
      } else {
        selectSettings();
      }
      setProjectsModalOpen(false);
      showToast(t("toastImportedProject", { title: saved.title }), "success");
    } catch (err) {
      showToast(
        t("toastImportFailed", {
          error: err instanceof Error ? err.message : "Invalid JSON",
        }),
        "error"
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={() => setProjectsModalOpen(false)}
    >
      <div
        className="w-full max-w-3xl rounded-2xl bg-[#131C31] border border-slate-400/20 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-400/15 bg-[#0F172A]/85 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <FolderHeart className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                {t("projectsTitle")}
              </h2>
              <p className="text-xs text-slate-400">{t("projectsSubtitle")}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setProjectsModalOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/50 transition-colors"
            title={t("closeBtn")}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Strip */}
        <div className="px-6 py-3 border-b border-slate-400/10 bg-[#0F172A]/50 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleSaveCurrent}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              {t("projectsSaveCurrent")}
            </button>
            <button
              type="button"
              onClick={handleSaveAsNew}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#182235] hover:bg-[#1E2A42] text-slate-200 border border-slate-400/20 transition-colors"
            >
              <Copy className="w-3.5 h-3.5 text-sky-400" />
              {t("projectsSaveCopy")}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#182235] hover:bg-[#1E2A42] text-slate-200 border border-slate-400/20 transition-colors"
            >
              <Upload className="w-3.5 h-3.5 text-indigo-400" />
              {t("projectsImportJson")}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.manim-stage.json,.manim-studio.json,.manimstudio.json,application/json"
              onChange={handleImportJson}
              className="hidden"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <select
              value={blankAspect}
              onChange={(e) => setBlankAspect(e.target.value as AspectRatio)}
              className="bg-[#0B1120] border border-slate-400/20 rounded-lg px-2 py-1.5 text-xs text-slate-200 outline-none"
            >
              <option value="16:9">{t("aspect169")}</option>
              <option value="9:16">{t("aspect916")}</option>
              <option value="1:1">{t("aspect11")}</option>
            </select>
            <button
              type="button"
              onClick={handleCreateBlank}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-400/30 transition-colors"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              {t("projectsNewBlank")}
            </button>
          </div>
        </div>

        {/* Saved Projects List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-2.5">
          {projects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-700 py-12 px-6 text-center space-y-2">
              <FolderOpen className="w-9 h-9 text-slate-600 mx-auto" />
              <div className="text-sm font-medium text-slate-300">
                {t("projectsEmptyTitle")}
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                {t("projectsEmptyDesc")}
              </p>
            </div>
          ) : (
            projects.map((proj) => {
              const isActive = proj.id === activeProjectId;
              const isEditing = editingId === proj.id;

              return (
                <div
                  key={proj.id}
                  className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 transition-colors ${
                    isActive
                      ? "bg-sky-500/10 border-sky-400/45"
                      : "bg-[#182235]/80 border-slate-400/15 hover:border-slate-400/30"
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    {isEditing ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editingTitle}
                          autoFocus
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleCommitRename(proj.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          className="flex-1 rounded-lg bg-[#0B1120] border border-sky-400 px-2.5 py-1 text-xs text-white outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleCommitRename(proj.id)}
                          className="p-1.5 rounded-lg bg-sky-500 text-slate-950"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-100 truncate">
                          {proj.title}
                        </span>
                        {isActive && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30 shrink-0">
                            {t("projectsCurrentBadge")}
                          </span>
                        )}
                        <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 border border-slate-700 shrink-0">
                          {proj.aspectRatio}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center gap-3 text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatTimestamp(proj.updatedAt, lang, t)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Layers className="w-3 h-3 text-amber-400" />
                        {t("galleryObjectsCount", { count: proj.objectCount })}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Film className="w-3 h-3 text-sky-400" />
                        {t("galleryStepsCount", { count: proj.stepCount })}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenProject(proj)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-500/15 hover:bg-sky-400 text-sky-200 hover:text-slate-950 border border-sky-400/35 transition-colors"
                    >
                      {t("projectsOpenBtn")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(proj.id);
                        setEditingTitle(proj.title);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/60 transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const copy = duplicateProject(proj.id, lang);
                        if (copy)
                          showToast(
                            t("toastSavedCopy", { title: copy.title }),
                            "info"
                          );
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-sky-300 hover:bg-slate-700/60 transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteProject(proj.id);
                        showToast(
                          t("toastDeletedProject", { title: proj.title }),
                          "info"
                        );
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-400/15 bg-[#0F172A]/80 flex items-center justify-between text-xs text-slate-400">
          <span>{t("projectsFooterCount", { count: projects.length })}</span>
          <button
            type="button"
            onClick={() => setProjectsModalOpen(false)}
            className="px-3.5 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 font-medium transition-colors"
          >
            {t("closeBtn")}
          </button>
        </div>
      </div>
    </div>
  );
};
