import { useCallback } from "react";
import type React from "react";
import { parseSceneDocument } from "../core";
import { useI18n } from "../i18n";
import { downloadTextFile, triggerMediaDownload } from "../services/api";
import { useProjectsStore } from "../store/useProjectsStore";
import { useSceneStore } from "../store/useSceneStore";
import { useWorkbenchStore } from "../store/useWorkbenchStore";

export interface ProjectIOHandlers {
  /** Saves current document to localStorage projects list with a confirmation toast. */
  quickSaveProject: () => void;
  /** Downloads the current Python script (.py) with a confirmation toast. */
  exportPython: (effectiveCode: string) => void;
  /** Copies the current Python script to clipboard with a toast. Returns true on success. */
  copyPython: (effectiveCode: string) => Promise<boolean>;
  /** Exports the current SceneDocument as a .manim-stage.json file. */
  exportProjectJson: () => void;
  /** Imports a SceneDocument from a File object (clears activeProjectId per §5.3). */
  importJsonFile: (file: File) => Promise<boolean>;
  /** Change handler for `<input type="file" accept=".json,application/json" />`. */
  handleImportJsonChange: (
    e: React.ChangeEvent<HTMLInputElement>
  ) => Promise<boolean>;
  /** Triggers download of the latest rendered media file (video/GIF/WebM/PNG). */
  downloadCurrentMedia: () => boolean;
}

/**
 * Shared project file I/O actions extracted from TopBar.tsx L128-205 and
 * CenterStage.tsx L196-215 for reuse across AppMenu, RenderMenu,
 * RenderResultPanel, CodeDrawer, and PlaygroundCard (§5.24).
 */
export function useProjectIO(): ProjectIOHandlers {
  const { lang, t } = useI18n();
  const document = useSceneStore((s) => s.document);
  const loadDocument = useSceneStore((s) => s.loadDocument);

  const saveCurrentProject = useProjectsStore((s) => s.saveCurrentProject);
  const setActiveProjectId = useProjectsStore((s) => s.setActiveProjectId);

  const videoUrl = useWorkbenchStore((s) => s.videoUrl);
  const lastOutputFormat = useWorkbenchStore((s) => s.lastOutputFormat);
  const resetForDocumentSwitch = useWorkbenchStore(
    (s) => s.resetForDocumentSwitch
  );
  const setStageView = useWorkbenchStore((s) => s.setStageView);
  const setActiveTemplateId = useWorkbenchStore((s) => s.setActiveTemplateId);
  const selectObject = useWorkbenchStore((s) => s.selectObject);
  const selectSettings = useWorkbenchStore((s) => s.selectSettings);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const quickSaveProject = useCallback(() => {
    const saved = saveCurrentProject(document);
    showToast(t("toastSavedProject", { title: saved.title }), "success");
  }, [document, saveCurrentProject, showToast, t]);

  const exportPython = useCallback(
    (effectiveCode: string) => {
      const safeName = (document.settings.sceneClassName || "scene").replace(
        /[^\w-]/g,
        "_"
      );
      const filename = `${safeName}.py`;
      downloadTextFile(filename, effectiveCode, "text/x-python;charset=utf-8");
      showToast(t("toastExportedPy", { filename }), "success");
    },
    [document.settings.sceneClassName, showToast, t]
  );

  const copyPython = useCallback(
    async (effectiveCode: string): Promise<boolean> => {
      try {
        await navigator.clipboard.writeText(effectiveCode);
        showToast(t("toastCopiedPy"), "success");
        return true;
      } catch {
        showToast(t("toastCopyFailed"), "warning");
        return false;
      }
    },
    [showToast, t]
  );

  const exportProjectJson = useCallback(() => {
    const safeName = (document.meta.title || "manim-scene").replace(
      /[\\/:*?"<>|]/g,
      "_"
    );
    const filename = `${safeName}.manim-stage.json`;
    downloadTextFile(
      filename,
      JSON.stringify(document, null, 2),
      "application/json;charset=utf-8"
    );
    showToast(t("toastSavedJson", { filename }), "success");
  }, [document, showToast, t]);

  const importJsonFile = useCallback(
    async (file: File): Promise<boolean> => {
      try {
        const text = await file.text();
        const parsed = parseSceneDocument(text, lang);
        if (!parsed.ok) {
          showToast(t("toastImportFailed", { error: parsed.error }), "error");
          return false;
        }
        loadDocument(parsed.data);
        resetForDocumentSwitch();
        setStageView("canvas");
        setActiveTemplateId("custom");
        // Detach active project so autosave never overwrites a previously opened project
        setActiveProjectId(null);
        if (parsed.data.objects.length > 0) {
          selectObject(parsed.data.objects[0].id);
        } else {
          selectSettings();
        }
        showToast(
          t("toastImportedProject", { title: parsed.data.meta.title }),
          "success"
        );
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Invalid JSON";
        showToast(t("toastImportFailed", { error: msg }), "error");
        return false;
      }
    },
    [
      lang,
      loadDocument,
      resetForDocumentSwitch,
      setStageView,
      setActiveTemplateId,
      setActiveProjectId,
      selectObject,
      selectSettings,
      showToast,
      t,
    ]
  );

  const handleImportJsonChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>): Promise<boolean> => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return false;
      return importJsonFile(file);
    },
    [importJsonFile]
  );

  const downloadCurrentMedia = useCallback((): boolean => {
    if (!videoUrl) return false;
    const safeName = (
      document.meta.title ||
      document.settings.sceneClassName ||
      "animation"
    )
      .replace(/[\\/:*?"<>|]/g, "_")
      .trim();
    const ext = `.${lastOutputFormat}`;
    triggerMediaDownload(videoUrl, `${safeName || "animation"}${ext}`);
    showToast(
      t("toastDownloadStarted", { ext: lastOutputFormat.toUpperCase() }),
      "success"
    );
    return true;
  }, [
    videoUrl,
    document.meta.title,
    document.settings.sceneClassName,
    lastOutputFormat,
    showToast,
    t,
  ]);

  return {
    quickSaveProject,
    exportPython,
    copyPython,
    exportProjectJson,
    importJsonFile,
    handleImportJsonChange,
    downloadCurrentMedia,
  };
}
