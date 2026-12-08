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
import {
  useProjectsStore,
  type SavedProject,
} from "../../store/useProjectsStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { Button, IconButton } from "../common";

function formatTimestamp(
  ts: number,
  lang: Language,
  t: (
    k: "timeJustNow" | "timeMinsAgo" | "timeHoursAgo",
    p?: Record<string, number>
  ) => string
): string {
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return t("timeJustNow");
  if (diffSec < 3600) return t("timeMinsAgo", { n: Math.floor(diffSec / 60) });
  if (diffSec < 86400)
    return t("timeHoursAgo", { n: Math.floor(diffSec / 3600) });
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return lang === "zh"
    ? `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(
        d.getHours()
      )}:${pad(d.getMinutes())}`
    : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
        d.getHours()
      )}:${pad(d.getMinutes())}`;
}

/**
 * Local Projects Library Modal (warm light Concept A restyle, §5.21).
 */
export const ProjectsModal: React.FC = () => {
  const { lang, t } = useI18n();
  const document = useSceneStore((s) => s.document);
  const loadDocument = useSceneStore((s) => s.loadDocument);

  const projects = useProjectsStore((s) => s.projects);
  const activeProjectId = useProjectsStore((s) => s.activeProjectId);
  const saveCurrentProjectWithStatus = useProjectsStore(
    (s) => s.saveCurrentProjectWithStatus
  );
  const saveAsNewProject = useProjectsStore((s) => s.saveAsNewProject);
  const loadProject = useProjectsStore((s) => s.loadProject);
  const renameProject = useProjectsStore((s) => s.renameProject);
  const duplicateProject = useProjectsStore((s) => s.duplicateProject);
  const deleteProject = useProjectsStore((s) => s.deleteProject);
  const createBlankProject = useProjectsStore((s) => s.createBlankProject);

  const projectsModalOpen = useWorkbenchStore((s) => s.projectsModalOpen);
  const setProjectsModalOpen = useWorkbenchStore((s) => s.setProjectsModalOpen);
  const setActiveTemplateId = useWorkbenchStore((s) => s.setActiveTemplateId);
  const resetForDocumentSwitch = useWorkbenchStore(
    (s) => s.resetForDocumentSwitch
  );
  const selectObject = useWorkbenchStore((s) => s.selectObject);
  const selectSettings = useWorkbenchStore((s) => s.selectSettings);
  const setStageView = useWorkbenchStore((s) => s.setStageView);
  const setActiveStep = useWorkbenchStore((s) => s.setActiveStep);
  const resetVisitedSteps = useWorkbenchStore((s) => s.resetVisitedSteps);
  const setSaveStatus = useWorkbenchStore((s) => s.setSaveStatus);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [blankAspect, setBlankAspect] = useState<AspectRatio>("16:9");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!projectsModalOpen) return null;

  const handleSaveCurrent = () => {
    const { project, ok } = saveCurrentProjectWithStatus(document);
    setSaveStatus(ok ? "saved" : "error");
    if (ok) {
      showToast(t("toastSavedProject", { title: project.title }), "success");
    } else {
      showToast(t("saveStatusError"), "error");
    }
  };

  const handleSaveAsNew = () => {
    const suffix = lang === "zh" ? "（快照）" : " (Snapshot)";
    const saved = saveAsNewProject(document, `${document.meta.title}${suffix}`);
    setSaveStatus("saved");
    showToast(t("toastSavedCopy", { title: saved.title }), "success");
  };

  const handleOpenProject = (proj: SavedProject) => {
    const doc = loadProject(proj.id);
    if (!doc) return;
    loadDocument(doc);
    resetForDocumentSwitch();
    setActiveTemplateId("custom");
    setStageView("canvas");
    setActiveStep(1, "user");
    resetVisitedSteps();
    setSaveStatus("saved");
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
    setActiveStep(1, "user");
    resetVisitedSteps();
    setSaveStatus("saved");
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
      setActiveStep(1, "user");
      resetVisitedSteps();
      setSaveStatus("saved");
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
      className="fixed inset-0 z-modal flex items-center justify-center bg-[rgba(43,37,64,0.22)] backdrop-blur-[2px] p-4"
      onClick={() => setProjectsModalOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="projects-modal-title"
        className="w-full max-w-3xl rounded-ms-xl bg-ms-surface border border-ms-line shadow-ms-3 overflow-hidden flex flex-col max-h-[86vh] animate-ms-pop"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-ms-line flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-ms-sm bg-primary-50 text-primary-600 grid place-items-center">
              <FolderHeart className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="projects-modal-title"
                className="text-[16px] font-extrabold text-ms-ink"
              >
                {t("projectsTitle")}
              </h2>
              <p className="text-[12.5px] text-ms-muted">
                {t("projectsSubtitle")}
              </p>
            </div>
          </div>

          <IconButton
            aria-label={t("closeBtn")}
            size="sm"
            onClick={() => setProjectsModalOpen(false)}
          >
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        {/* Action Strip */}
        <div className="px-6 py-3 border-b border-ms-line bg-ms-surface-2 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="primary"
              size="sm"
              icon={<Save className="w-3.5 h-3.5" />}
              onClick={handleSaveCurrent}
            >
              {t("projectsSaveCurrent")}
            </Button>
            <Button
              variant="line"
              size="sm"
              icon={<Copy className="w-3.5 h-3.5 text-primary-600" />}
              onClick={handleSaveAsNew}
            >
              {t("projectsSaveCopy")}
            </Button>
            <Button
              variant="line"
              size="sm"
              icon={<Upload className="w-3.5 h-3.5 text-primary-600" />}
              onClick={() => fileInputRef.current?.click()}
            >
              {t("projectsImportJson")}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.manim-stage.json,.manim-studio.json,.manimstudio.json,application/json"
              onChange={(e) => void handleImportJson(e)}
              className="hidden"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <select
              value={blankAspect}
              onChange={(e) => setBlankAspect(e.target.value as AspectRatio)}
              aria-label={t("renderAspectLabel")}
              className="h-[34px] bg-ms-surface border-[1.5px] border-ms-line rounded-[11px] px-2.5 text-[12.5px] font-semibold text-ms-ink outline-none focus:border-primary"
            >
              <option value="16:9">{t("aspect169")}</option>
              <option value="9:16">{t("aspect916")}</option>
              <option value="1:1">{t("aspect11")}</option>
            </select>
            <Button
              variant="soft"
              size="sm"
              icon={<FilePlus2 className="w-3.5 h-3.5" />}
              onClick={handleCreateBlank}
            >
              {t("projectsNewBlank")}
            </Button>
          </div>
        </div>

        {/* Saved Projects List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-2.5 bg-ms-bg/40">
          {projects.length === 0 ? (
            <div className="rounded-ms-lg border-[1.5px] border-dashed border-ms-line-strong bg-ms-surface py-12 px-6 text-center space-y-2">
              <FolderOpen className="w-9 h-9 text-ms-decor mx-auto" />
              <div className="text-[14.5px] font-bold text-ms-ink">
                {t("projectsEmptyTitle")}
              </div>
              <p className="text-[13px] text-ms-muted max-w-md mx-auto leading-relaxed">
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
                  className={`rounded-ms-md border-[1.5px] p-3.5 flex items-center justify-between gap-3 transition-all ${
                    isActive
                      ? "bg-primary-25 border-primary-ring shadow-[0_0_0_3px_#F1EDFF]"
                      : "bg-ms-surface border-ms-line hover:border-ms-line-strong"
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
                          className="flex-1 h-8 rounded-ms-xs bg-ms-surface border-[1.5px] border-primary px-2.5 text-[13.5px] font-semibold text-ms-ink outline-none"
                        />
                        <IconButton
                          aria-label={t("doneBtn")}
                          variant="soft"
                          size="sm"
                          onClick={() => handleCommitRename(proj.id)}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </IconButton>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-[14px] font-bold text-ms-ink truncate">
                          {proj.title}
                        </span>
                        {isActive && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-primary-50 text-primary-700 shrink-0">
                            {t("projectsCurrentBadge")}
                          </span>
                        )}
                        <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full bg-[#F7F1EA] text-ms-muted shrink-0">
                          {proj.aspectRatio}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center gap-3 text-[12px] text-ms-muted">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatTimestamp(proj.updatedAt, lang, t)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Layers className="w-3 h-3 text-peach-700" />
                        {t("galleryObjectsCount", { count: proj.objectCount })}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Film className="w-3 h-3 text-primary-600" />
                        {t("galleryStepsCount", { count: proj.stepCount })}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="soft"
                      size="sm"
                      onClick={() => handleOpenProject(proj)}
                    >
                      {t("projectsOpenBtn")}
                    </Button>
                    <IconButton
                      aria-label={lang === "zh" ? "重命名" : "Rename"}
                      size="sm"
                      onClick={() => {
                        setEditingId(proj.id);
                        setEditingTitle(proj.title);
                      }}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </IconButton>
                    <IconButton
                      aria-label={t("projectsSaveCopy")}
                      size="sm"
                      onClick={() => {
                        const copy = duplicateProject(proj.id, lang);
                        if (copy) {
                          showToast(
                            t("toastSavedCopy", { title: copy.title }),
                            "info"
                          );
                        }
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </IconButton>
                    <IconButton
                      aria-label={t("shotMenuDelete")}
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        deleteProject(proj.id);
                        showToast(
                          t("toastDeletedProject", { title: proj.title }),
                          "info"
                        );
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </IconButton>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-ms-line bg-ms-surface-2 flex items-center justify-between text-[12.5px] text-ms-muted">
          <span>{t("projectsFooterCount", { count: projects.length })}</span>
          <Button
            variant="line"
            size="sm"
            onClick={() => setProjectsModalOpen(false)}
          >
            {t("closeBtn")}
          </Button>
        </div>
      </div>
    </div>
  );
};
