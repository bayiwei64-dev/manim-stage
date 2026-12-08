import { useEffect } from "react";
import { useI18n } from "../i18n";
import { useSceneStore } from "../store/useSceneStore";
import { useWorkbenchStore } from "../store/useWorkbenchStore";

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  if (target.closest(".cm-editor")) return true;
  return false;
}

export interface UseGlobalShortcutsOptions {
  onTriggerRender: () => void;
  onSaveNow: () => void;
}

/**
 * Registers global keyboard shortcuts (render, save, undo/redo, duplicate/delete,
 * step switching, view toggles, and Escape layered dismissal).
 */
export function useGlobalShortcuts({
  onTriggerRender,
  onSaveNow,
}: UseGlobalShortcutsOptions): void {
  const { lang, t } = useI18n();

  const duplicateObject = useSceneStore((s) => s.duplicateObject);
  const deleteObject = useSceneStore((s) => s.deleteObject);

  const selection = useWorkbenchStore((s) => s.selection);
  const shortcutsModalOpen = useWorkbenchStore((s) => s.shortcutsModalOpen);
  const templateGalleryOpen = useWorkbenchStore((s) => s.templateGalleryOpen);
  const projectsModalOpen = useWorkbenchStore((s) => s.projectsModalOpen);
  const envModalOpen = useWorkbenchStore((s) => s.envModalOpen);
  const playgroundModalOpen = useWorkbenchStore((s) => s.playgroundModalOpen);
  const sceneSettingsOpen = useWorkbenchStore((s) => s.sceneSettingsOpen);
  const allBlocksOpen = useWorkbenchStore((s) => s.allBlocksOpen);
  const codeDrawerOpen = useWorkbenchStore((s) => s.codeDrawerOpen);
  const showLogDrawer = useWorkbenchStore((s) => s.showLogDrawer);
  const focusMode = useWorkbenchStore((s) => s.focusMode);

  const setActiveStep = useWorkbenchStore((s) => s.setActiveStep);
  const selectObject = useWorkbenchStore((s) => s.selectObject);
  const selectSettings = useWorkbenchStore((s) => s.selectSettings);
  const setStageView = useWorkbenchStore((s) => s.setStageView);
  const toggleDrawerCollapsed = useWorkbenchStore((s) => s.toggleDrawerCollapsed);
  const toggleCodeDrawer = useWorkbenchStore((s) => s.toggleCodeDrawer);
  const toggleFocusMode = useWorkbenchStore((s) => s.toggleFocusMode);
  const setShortcutsModalOpen = useWorkbenchStore((s) => s.setShortcutsModalOpen);
  const setTemplateGalleryOpen = useWorkbenchStore((s) => s.setTemplateGalleryOpen);
  const setProjectsModalOpen = useWorkbenchStore((s) => s.setProjectsModalOpen);
  const setEnvModalOpen = useWorkbenchStore((s) => s.setEnvModalOpen);
  const setPlaygroundModalOpen = useWorkbenchStore((s) => s.setPlaygroundModalOpen);
  const setSceneSettingsOpen = useWorkbenchStore((s) => s.setSceneSettingsOpen);
  const setAllBlocksOpen = useWorkbenchStore((s) => s.setAllBlocksOpen);
  const setCodeDrawerOpen = useWorkbenchStore((s) => s.setCodeDrawerOpen);
  const setShowLogDrawer = useWorkbenchStore((s) => s.setShowLogDrawer);
  const setFocusMode = useWorkbenchStore((s) => s.setFocusMode);
  const showToast = useWorkbenchStore((s) => s.showToast);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const keyLower = e.key.toLowerCase();

      // Ctrl+Enter works everywhere (including CodeMirror & inputs)
      if (mod && e.key === "Enter") {
        e.preventDefault();
        setActiveStep(3, "auto");
        onTriggerRender();
        return;
      }

      // Ctrl+S works BEFORE isEditableElement check
      if (mod && keyLower === "s") {
        e.preventDefault();
        onSaveNow();
        return;
      }

      // Escape: close modals/drawers first; blur if inside an input; else close card
      if (e.key === "Escape") {
        const hadModal =
          shortcutsModalOpen ||
          templateGalleryOpen ||
          projectsModalOpen ||
          envModalOpen ||
          playgroundModalOpen ||
          sceneSettingsOpen;

        if (hadModal) {
          setShortcutsModalOpen(false);
          setTemplateGalleryOpen(false);
          setProjectsModalOpen(false);
          setEnvModalOpen(false);
          setPlaygroundModalOpen(false);
          setSceneSettingsOpen(false);
          return;
        }
        if (allBlocksOpen) {
          setAllBlocksOpen(false);
          return;
        }
        if (codeDrawerOpen) {
          setCodeDrawerOpen(false);
          return;
        }
        if (showLogDrawer) {
          setShowLogDrawer(false);
          return;
        }
        if (focusMode) {
          setFocusMode(false);
          return;
        }
        if (isEditableElement(e.target)) {
          (e.target as HTMLElement).blur();
          return;
        }
        if (selection.kind !== "settings") {
          selectSettings();
        }
        return;
      }

      if (isEditableElement(e.target)) return;

      // Alt+1 / Alt+2 / Alt+3 matched via e.code for macOS compatibility
      if (e.altKey && !mod) {
        if (e.code === "Digit1") {
          e.preventDefault();
          setActiveStep(1, "user");
          return;
        }
        if (e.code === "Digit2") {
          e.preventDefault();
          setActiveStep(2, "user");
          return;
        }
        if (e.code === "Digit3") {
          e.preventDefault();
          setActiveStep(3, "user");
          return;
        }
      }

      if (mod && keyLower === "z" && !e.shiftKey) {
        e.preventDefault();
        useSceneStore.temporal.getState().undo();
        return;
      }
      if (mod && ((keyLower === "z" && e.shiftKey) || keyLower === "y")) {
        e.preventDefault();
        useSceneStore.temporal.getState().redo();
        return;
      }
      if (mod && keyLower === "d") {
        if (selection.kind === "object") {
          e.preventDefault();
          const copyId = duplicateObject(selection.objectId, lang);
          if (copyId) {
            selectObject(copyId);
            showToast(t("toastDuplicatedObject"), "info");
          }
        }
        return;
      }

      if (mod || e.altKey) return;

      if (e.key === "Delete" || e.key === "Backspace") {
        if (selection.kind === "object") {
          e.preventDefault();
          const objs = useSceneStore.getState().document.objects;
          const target = objs.find((o) => o.id === selection.objectId);
          if (target) {
            deleteObject(target.id);
            const remaining = objs.filter((o) => o.id !== target.id);
            if (remaining.length > 0) {
              selectObject(remaining[0].id);
            } else {
              selectSettings();
            }
            showToast(t("toastDeletedUndo", { name: target.name }), "info", {
              label: t("toastUndoAction"),
              onClick: () => useSceneStore.temporal.getState().undo(),
            });
          }
        }
        return;
      }

      if (e.key === "[") {
        e.preventDefault();
        toggleDrawerCollapsed();
      } else if (e.key === "1") {
        setStageView("canvas");
      } else if (e.key === "2") {
        setStageView("video");
      } else if (e.key === "3") {
        toggleCodeDrawer(false);
      } else if (e.key === "4") {
        toggleCodeDrawer(true);
      } else if (keyLower === "f") {
        toggleFocusMode();
      } else if (e.key === "?") {
        e.preventDefault();
        setShortcutsModalOpen(!shortcutsModalOpen);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    onTriggerRender,
    onSaveNow,
    selection,
    duplicateObject,
    deleteObject,
    selectObject,
    selectSettings,
    setActiveStep,
    setStageView,
    toggleDrawerCollapsed,
    toggleCodeDrawer,
    toggleFocusMode,
    shortcutsModalOpen,
    templateGalleryOpen,
    projectsModalOpen,
    envModalOpen,
    playgroundModalOpen,
    sceneSettingsOpen,
    allBlocksOpen,
    codeDrawerOpen,
    showLogDrawer,
    focusMode,
    setShortcutsModalOpen,
    setTemplateGalleryOpen,
    setProjectsModalOpen,
    setEnvModalOpen,
    setPlaygroundModalOpen,
    setSceneSettingsOpen,
    setAllBlocksOpen,
    setCodeDrawerOpen,
    setShowLogDrawer,
    setFocusMode,
    showToast,
    lang,
    t,
  ]);
}
