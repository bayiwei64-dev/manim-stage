import type { SceneDocument, SceneObject } from "../ir/types";
import { animationRegistry, isObjectNonVisual } from "../registry";

type LifecycleState = "UNBORN" | "ACTIVE" | "REPLACED" | "EXITED";

export interface VisibilityAfterStepOptions {
  /**
   * Whether to include non-visual controllers (e.g. ValueTracker) in the returned IDs.
   * Defaults to `false` so visual thumbnail rendering and parity with
   * `getActiveVisualObjectIdsAtEnd` match strictly.
   */
  includeNonVisual?: boolean;
}

/**
 * Reimplements the timeline lifecycle state machine (`UNBORN -> ACTIVE -> REPLACED | EXITED`)
 * up to and including the requested step (by 0-based timeline index or step ID),
 * without importing codegen internals.
 *
 * Rules mirrored from the compiler/validator lifecycle:
 * - Non-visual objects (`ValueTracker`) start and remain `ACTIVE`.
 * - Disabled steps and `wait` steps are skipped.
 * - `enter` transitions to `ACTIVE`; `morph_replace` replaces source (`REPLACED`)
 *   and activates a valid `math_tex` target (`ACTIVE`); `exit` transitions to `EXITED`.
 * - A `keep` action on an `UNBORN` visual object activates it (`ACTIVE`).
 * - Actions within a single `play` step evaluate against the step-entry state and commit together.
 */
export function getVisibleObjectIdsAfterStep(
  doc: SceneDocument,
  stepOrIndex: string | number,
  options?: VisibilityAfterStepOptions,
): string[] {
  const includeNonVisual = options?.includeNonVisual ?? false;

  let stopIndex: number;
  if (typeof stepOrIndex === "number") {
    if (!Number.isFinite(stepOrIndex) || stepOrIndex < 0) {
      stopIndex = -1;
    } else {
      stopIndex = Math.min(Math.floor(stepOrIndex), doc.timeline.length - 1);
    }
  } else {
    const foundIdx = doc.timeline.findIndex((s) => s.id === stepOrIndex);
    if (foundIdx === -1) {
      return [];
    }
    stopIndex = foundIdx;
  }

  const objectMap = new Map<string, SceneObject>();
  const lifecycle = new Map<string, LifecycleState>();

  for (const obj of doc.objects) {
    if (!objectMap.has(obj.id)) {
      objectMap.set(obj.id, obj);
    }
    lifecycle.set(obj.id, isObjectNonVisual(obj) ? "ACTIVE" : "UNBORN");
  }

  for (let i = 0; i <= stopIndex; i += 1) {
    const step = doc.timeline[i];
    if (!step || step.disabled || step.kind !== "play") {
      continue;
    }

    const pendingTransitions: Array<{ id: string; next: LifecycleState }> = [];

    for (const action of step.actions) {
      const obj = objectMap.get(action.objectId);
      const animDesc = animationRegistry[action.type];
      if (!obj || !animDesc) {
        continue;
      }

      if (action.type === "transform_matching_tex") {
        const toObjectId =
          typeof action.params.toObjectId === "string"
            ? action.params.toObjectId
            : "";
        const toObj = toObjectId ? objectMap.get(toObjectId) : undefined;
        if (toObj && toObj.type === "math_tex" && toObj.id !== obj.id) {
          pendingTransitions.push({ id: toObj.id, next: "ACTIVE" });
        }
      }

      const curState = lifecycle.get(obj.id) ?? "UNBORN";
      if (curState !== "REPLACED") {
        if (animDesc.lifecycleEffect === "enter") {
          pendingTransitions.push({ id: obj.id, next: "ACTIVE" });
        } else if (animDesc.lifecycleEffect === "morph_replace") {
          pendingTransitions.push({ id: obj.id, next: "REPLACED" });
        } else if (animDesc.lifecycleEffect === "exit") {
          pendingTransitions.push({ id: obj.id, next: "EXITED" });
        } else if (curState === "UNBORN" && !isObjectNonVisual(obj)) {
          pendingTransitions.push({ id: obj.id, next: "ACTIVE" });
        }
      }
    }

    for (const transition of pendingTransitions) {
      lifecycle.set(transition.id, transition.next);
    }
  }

  const result: string[] = [];
  const seen = new Set<string>();
  for (const obj of doc.objects) {
    if (seen.has(obj.id)) {
      continue;
    }
    seen.add(obj.id);
    if (!includeNonVisual && isObjectNonVisual(obj)) {
      continue;
    }
    if (lifecycle.get(obj.id) === "ACTIVE") {
      result.push(obj.id);
    }
  }

  return result;
}
