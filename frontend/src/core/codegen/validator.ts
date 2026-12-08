/**
 * Static validation & dependency-ordering pass in the Scene JSON -> Python pipeline:
 *
 *   SceneDocument -> validateScene() -> compileScene() -> { code, sourceMap, diagnostics }
 *
 * Why validate before codegen instead of letting Manim fail at render time?
 * 1. Catching dangling references, dependency cycles, invalid math expressions, and
 *    impossible lifecycle transitions (e.g. animating a formula already replaced by
 *    TransformMatchingTex) gives instant, localized UI diagnostics without spawning
 *    Python/LaTeX subprocesses.
 * 2. The same pass computes topological declaration order (`topOrder` vs `lazyObjects`)
 *    so `compiler.ts` emits definitions in guaranteed dependency-safe order.
 *
 * This module (and everything under `core/`) stays 100% pure TypeScript with zero
 * React/DOM dependencies so it runs identically in browser, Vitest, and Node tooling.
 */
import type { Diagnostic, SceneDocument } from "../ir/types";
import { sortObjectDependencies } from "./validator/dependencyGraph";
import {
  buildObjectMap,
  validateObjects,
  validateSceneSettings,
} from "./validator/objectRules";
import {
  getActiveVisualObjectIdsAtEnd,
  validateTimeline,
} from "./validator/timelineRules";
import type { ValidationResult } from "./validator/types";

export type { ValidationResult } from "./validator/types";
export { getActiveVisualObjectIdsAtEnd };

/**
 * Performs comprehensive static validation on a SceneDocument:
 * - Settings & identifier validation
 * - Object props, expression safety, and reference integrity (including ValueTracker/Area/Dynamic Dot/Tangent)
 * - Topological dependency sorting & cycle detection
 * - Timeline lifecycle state machine (`UNBORN -> ACTIVE -> REPLACED | EXITED`) & always_redraw conflict checks
 */
export function validateScene(doc: SceneDocument): ValidationResult {
  const diagnostics: Diagnostic[] = [];

  // 1. Scene settings & Python class identifier checks
  validateSceneSettings(doc, diagnostics);

  // 2. Build object lookup & detect duplicate IDs
  const objectMap = buildObjectMap(doc, diagnostics);

  // 3. Per-object static checks & top/lazy emission partitioning
  const { topCandidates, lazyCandidates } = validateObjects(
    doc,
    objectMap,
    diagnostics,
  );

  // 4. Topological sort & cycle detection for top objects and lazy objects
  const { topOrder, lazyObjects, hasCycle } = sortObjectDependencies(
    topCandidates,
    lazyCandidates,
    diagnostics,
  );

  // 5. Timeline & lifecycle state machine
  validateTimeline(doc, objectMap, diagnostics);

  return {
    diagnostics,
    topOrder,
    lazyObjects,
    hasCycle,
  };
}
