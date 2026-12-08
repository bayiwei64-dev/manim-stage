// IR types & Zod schemas
export * from "./ir/types";
export * from "./ir/schema";

// Constants (color swatches, LaTeX snippets, easing & bilingual category labels)
export * from "./constants";

// Registry Pattern (14 Objects & 13 Animations)
export * from "./registry/types";
export * from "./registry";

// UX Helper Utilities
export {
  autoIsolateLatexTokens,
  findUnsafeIsolatedSubstrings,
} from "./helpers/latexTokens";
export type { UnsafeIsolatedSubstring } from "./helpers/latexTokens";
export {
  checkMoveActionToPrevious,
  computeTimelineSchedule,
  estimateRenderSeconds,
  getEmittedStepIds,
  parseRenderingStepIndex,
} from "./helpers/timelineSchedule";
export type {
  EstimateRenderOptions,
  MoveActionPreviousCheck,
  ParseRenderingStepOptions,
  RenderingStepProgress,
} from "./helpers/timelineSchedule";
export { getVisibleObjectIdsAfterStep } from "./helpers/visibility";
export type { VisibilityAfterStepOptions } from "./helpers/visibility";
export { getFrameBounds } from "./helpers/frameBounds";

// Codegen, Expression Sanitizer, Validator, Lifecycle & SourceMap
export {
  ALLOWED_MATH_FUNCTIONS,
  sanitizeMathExpression,
} from "./codegen/exprSanitizer";
export {
  MANIM_RESERVED_NAMES,
  PYTHON_KEYWORDS,
  emitPlacementSuffix,
  pyBool,
  pyDirectionShift,
  pyNumber,
  pyRateFunc,
  pyRawOrEscapedString,
  pyShiftVector,
  pyString,
  pyVec3,
  sanitizeIdentifier,
  sanitizeSceneClassName,
} from "./codegen/pyFormat";
export {
  getActiveVisualObjectIdsAtEnd,
  validateScene,
} from "./codegen/validator";
export type { ValidationResult } from "./codegen/validator";
export { findLinesByNodeId, findSourceNodeByLine } from "./codegen/sourceMap";
export { compileScene } from "./codegen/compiler";
