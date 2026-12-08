import { useCallback, useEffect, useRef } from "react";
import { useI18n } from "../i18n";
import { useProjectsStore } from "../store/useProjectsStore";
import { useSceneStore } from "../store/useSceneStore";
import { useWorkbenchStore } from "../store/useWorkbenchStore";

const AUTOSAVE_DEBOUNCE_MS = 1500;

export interface AutosaveController {
  /** Immediately saves current document to projects (creates one if none active). */
  saveNow: (opts?: { silent?: boolean }) => boolean;
  /** Retries persisting the active project after a quota/storage error. */
  retrySave: () => boolean;
}

/**
 * Debounced 1500ms autosave for the active local project (§5.2 & §9.2).
 * - Only runs when `activeProjectId != null`
 * - Skips during active canvas drags (Zundo `isTracking === false`) and rendering
 * - Surfaces `saveStatus: "error"` when `localStorage` quota fails
 */
export function useAutosave(): AutosaveController {
  const { t } = useI18n();
  const document = useSceneStore((s) => s.document);
  const activeProjectId = useProjectsStore((s) => s.activeProjectId);
  const saveCurrentProjectWithStatus = useProjectsStore(
    (s) => s.saveCurrentProjectWithStatus
  );

  const renderStatus = useWorkbenchStore((s) => s.renderStatus);
  const setSaveStatus = useWorkbenchStore((s) => s.setSaveStatus);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const isRendering = renderStatus === "queued" || renderStatus === "running";
  const lastSavedKeyRef = useRef<string | null>(null);
  const lastProjectIdRef = useRef<string | null>(activeProjectId);

  const saveNow = useCallback(
    (opts?: { silent?: boolean }): boolean => {
      setSaveStatus("saving");
      const currentDoc = useSceneStore.getState().document;
      const { project, ok } = saveCurrentProjectWithStatus(currentDoc);
      if (ok) {
        lastSavedKeyRef.current = `${project.id}:${JSON.stringify(currentDoc)}`;
        setSaveStatus("saved");
        if (!opts?.silent) {
          showToast(t("toastSavedProject", { title: project.title }), "success");
        }
        return true;
      }
      setSaveStatus("error");
      if (!opts?.silent) {
        showToast(t("saveStatusError"), "error");
      }
      return false;
    },
    [saveCurrentProjectWithStatus, setSaveStatus, showToast, t]
  );

  const retrySave = useCallback(() => saveNow({ silent: false }), [saveNow]);

  useEffect(() => {
    if (!activeProjectId) {
      lastProjectIdRef.current = null;
      lastSavedKeyRef.current = null;
      setSaveStatus("idle");
      return;
    }

    const serialized = `${activeProjectId}:${JSON.stringify(document)}`;

    // When switching to / loading a project, record baseline without immediately rewriting
    if (lastProjectIdRef.current !== activeProjectId) {
      lastProjectIdRef.current = activeProjectId;
      lastSavedKeyRef.current = serialized;
      setSaveStatus("saved");
      return;
    }

    if (serialized === lastSavedKeyRef.current) return;
    if (isRendering) return;

    const timer = setTimeout(() => {
      // Skip if user is mid-drag (undo paused)
      if (!useSceneStore.temporal.getState().isTracking) {
        return;
      }
      setSaveStatus("saving");
      const latestDoc = useSceneStore.getState().document;
      const { project, ok } = saveCurrentProjectWithStatus(latestDoc);
      if (ok) {
        lastSavedKeyRef.current = `${project.id}:${JSON.stringify(latestDoc)}`;
        setSaveStatus("saved");
      } else {
        setSaveStatus("error");
      }
    }, AUTOSAVE_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [
    document,
    activeProjectId,
    isRendering,
    saveCurrentProjectWithStatus,
    setSaveStatus,
  ]);

  return { saveNow, retrySave };
}
