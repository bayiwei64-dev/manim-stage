import { useCallback } from "react";
import {
  autoIsolateLatexTokens,
  type EasingType,
  type InspectorFieldSpec,
  type MathTexObject,
  type SceneDocument,
  type SceneObject,
} from "../../core";
import { useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";

/** Canonical easing order exposed in ActionCard & RightInspector. */
export const EASING_LIST: EasingType[] = [
  "smooth",
  "linear",
  "rush_into",
  "rush_from",
  "there_and_back",
];

/**
 * Determines whether a registry inspector field should be rendered for the
 * given object based on conditional bindings (tangent mode, dot axes/curve
 * binding, area tracker binding, dashed line toggle).
 * Extracted verbatim from RightInspector.tsx L54-109 (§5.24).
 */
export function shouldShowObjectField(
  obj: SceneObject,
  field: InspectorFieldSpec
): boolean {
  const props = obj.props as unknown as Record<string, unknown>;

  if (obj.type === "line") {
    const isTangent = props.mode === "tangent";
    if (isTangent && (field.key === "start" || field.key === "end")) {
      return false;
    }
    if (
      !isTangent &&
      (field.key === "axesId" ||
        field.key === "functionPlotId" ||
        field.key === "trackerId" ||
        field.key === "tangentLength")
    ) {
      return false;
    }
    if (field.key === "dashLength" && !props.dashed) {
      return false;
    }
  }

  if (obj.type === "dot") {
    const hasAxes =
      typeof props.axesId === "string" && props.axesId.trim().length > 0;
    const hasCurveTracker =
      hasAxes &&
      typeof props.functionPlotId === "string" &&
      props.functionPlotId.trim().length > 0 &&
      typeof props.trackerId === "string" &&
      props.trackerId.trim().length > 0;

    if (
      !hasAxes &&
      (field.key === "dataCoords" ||
        field.key === "functionPlotId" ||
        field.key === "trackerId")
    ) {
      return false;
    }
    if (hasCurveTracker && field.key === "dataCoords") {
      return false;
    }
  }

  if (obj.type === "area") {
    const hasTracker =
      typeof props.trackerId === "string" && props.trackerId.trim().length > 0;
    if (hasTracker && field.key === "xMax") {
      return false;
    }
  }

  return true;
}

/**
 * Finds the partner MathTexObject linked to `selectedObject` via any
 * `transform_matching_tex` animation in the timeline.
 * Extracted verbatim from RightInspector.tsx L158-183 (§5.24).
 */
export function findLinkedMorphPartner(
  selectedObject: SceneObject | null | undefined,
  document: Pick<SceneDocument, "objects" | "timeline">
): MathTexObject | null {
  if (!selectedObject || selectedObject.type !== "math_tex") return null;

  for (const step of document.timeline) {
    if (step.kind !== "play") continue;
    for (const act of step.actions) {
      if (act.type !== "transform_matching_tex") continue;
      const toId =
        typeof act.params?.toObjectId === "string"
          ? act.params.toObjectId
          : "";
      if (act.objectId === selectedObject.id && toId) {
        const partner = document.objects.find(
          (o) => o.id === toId && o.type === "math_tex"
        );
        if (partner) return partner as MathTexObject;
      }
      if (toId === selectedObject.id && act.objectId) {
        const partner = document.objects.find(
          (o) => o.id === act.objectId && o.type === "math_tex"
        );
        if (partner) return partner as MathTexObject;
      }
    }
  }
  return null;
}

/** Spec-named alias for `findLinkedMorphPartner` (§5.24). */
export const linkedMorphPartner = findLinkedMorphPartner;

/**
 * Hook returning `handleConfirmDerive` for FormulaDeriveWizard inside
 * ObjectCard or RightInspector (§5.24).
 */
export function useDeriveConfirm(): (
  sourceObj: MathTexObject,
  newLatex: string
) => string | null {
  const { lang, t } = useI18n();
  const deriveNextFormulaStep = useSceneStore((s) => s.deriveNextFormulaStep);
  const openDeriveWizard = useWorkbenchStore((s) => s.openDeriveWizard);
  const selectObject = useWorkbenchStore((s) => s.selectObject);
  const showToast = useWorkbenchStore((s) => s.showToast);

  return useCallback(
    (sourceObj: MathTexObject, newLatex: string): string | null => {
      const res = deriveNextFormulaStep(sourceObj.id, newLatex, lang);
      if (!res) {
        showToast(t("toastDeriveFailed"), "error");
        return null;
      }
      openDeriveWizard(null);
      selectObject(res.newObjectId);
      showToast(
        t("toastDerivedFormula", { count: res.isolatedTokens.length }),
        "success"
      );
      return res.newObjectId;
    },
    [deriveNextFormulaStep, lang, openDeriveWizard, selectObject, showToast, t]
  );
}

/**
 * Hook returning `handleSmartMatchIsolate` to sync `substringsToIsolate`
 * between two linked MathTex formulas (§5.24).
 */
export function useSmartMatch(): (
  obj: MathTexObject,
  partner: MathTexObject
) => string[] {
  const { t } = useI18n();
  const updateObjectProp = useSceneStore((s) => s.updateObjectProp);
  const showToast = useWorkbenchStore((s) => s.showToast);

  return useCallback(
    (obj: MathTexObject, partner: MathTexObject): string[] => {
      const tokens = autoIsolateLatexTokens(
        obj.props.latex,
        partner.props.latex
      );
      if (tokens.length === 0) {
        showToast(t("toastSmartMatchEmpty"), "info");
        return [];
      }
      updateObjectProp(obj.id, "substringsToIsolate", tokens);
      updateObjectProp(partner.id, "substringsToIsolate", tokens);
      showToast(
        t("toastSmartMatched", {
          count: tokens.length,
          a: obj.name,
          b: partner.name,
        }),
        "success"
      );
      return tokens;
    },
    [updateObjectProp, showToast, t]
  );
}
