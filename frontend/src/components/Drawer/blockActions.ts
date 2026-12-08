import { useCallback } from "react";
import {
  objectRegistry,
  type ObjectDescriptor,
  type ObjectType,
} from "../../core";
import { getLocalizedObjectMeta, useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";

/**
 * Evaluates whether an ObjectDescriptor requires a LaTeX installation under
 * its default properties.
 * Extracted verbatim from LeftSidebar.tsx L35-40 (§5.24).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function descriptorNeedsLatex(desc: ObjectDescriptor<any, any>): boolean {
  if (typeof desc.requiresLatex === "function") {
    return desc.requiresLatex(desc.defaultProps as never);
  }
  return Boolean(desc.requiresLatex);
}

export interface AddBlockResult {
  objectId: string;
  isNonVisual: boolean;
}

export interface AddBlockOptions {
  /** Whether to auto-create an entrance play step (defaults to true). */
  autoAddEntrance?: boolean;
  /** Optional display name override for the confirmation toast (e.g. friendly name). */
  displayNameOverride?: string;
}

/**
 * Hook returning `handleAddBlock` that inserts a block, selects it, and
 * emits the localized status/LaTeX-warning toast.
 * Extracted from LeftSidebar.tsx L59-73 (§5.24).
 */
export function useAddBlock(): {
  latexUnavailable: boolean;
  handleAddBlock: (type: ObjectType, options?: AddBlockOptions) => AddBlockResult;
} {
  const { lang, t } = useI18n();
  const addObject = useSceneStore((s) => s.addObject);
  const selectObject = useWorkbenchStore((s) => s.selectObject);
  const envReport = useWorkbenchStore((s) => s.envReport);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const latexUnavailable = envReport !== null && !envReport.readyForLatex;

  const handleAddBlock = useCallback(
    (type: ObjectType, options?: AddBlockOptions): AddBlockResult => {
      const desc = objectRegistry[type];
      const meta = getLocalizedObjectMeta(desc, lang);
      const label = options?.displayNameOverride ?? meta.displayName;
      const autoAddEntrance = options?.autoAddEntrance ?? true;

      const res = addObject(type, autoAddEntrance, lang);
      selectObject(res.objectId);

      if (res.isNonVisual) {
        showToast(t("toastAddedNonVisual", { name: label }), "info");
      } else if (latexUnavailable && descriptorNeedsLatex(desc)) {
        showToast(t("toastAddedLatexWarn", { name: label }), "warning");
      } else {
        showToast(t("toastAddedObject", { name: label }), "success");
      }

      return { objectId: res.objectId, isNonVisual: res.isNonVisual };
    },
    [addObject, lang, latexUnavailable, selectObject, showToast, t]
  );

  return { latexUnavailable, handleAddBlock };
}
