import type { Diagnostic, SceneObject } from "../../ir/types";

export interface ValidationResult {
  diagnostics: Diagnostic[];
  topOrder: SceneObject[];
  lazyObjects: SceneObject[];
  hasCycle: boolean;
}

/**
 * Per-object visual lifecycle tracked across enabled timeline steps.
 * Non-visual controllers (e.g. ValueTracker) start ACTIVE immediately.
 */
export type LifecycleState = "UNBORN" | "ACTIVE" | "REPLACED" | "EXITED";
