import type {
  RenderQuality,
  SceneDocument,
  TimelineSchedule,
  TimelineStep,
  TimelineStepSchedule,
} from "../ir/types";
import { animationRegistry } from "../registry";

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * Computes exact cumulative start/end timestamps (in seconds) for every step in a timeline.
 * - Enabled `play` step duration = `max(action.runTime)` of its actions (0 if empty).
 * - Enabled `wait` step duration = `step.duration`.
 * - Disabled steps contribute `0` seconds.
 */
export function computeTimelineSchedule(
  timeline: TimelineStep[],
): TimelineSchedule {
  const steps: TimelineStepSchedule[] = [];
  let cursor = 0;

  for (const step of timeline) {
    if (step.disabled) {
      steps.push({
        stepId: step.id,
        startTime: round3(cursor),
        endTime: round3(cursor),
        duration: 0,
        disabled: true,
      });
      continue;
    }

    let duration = 0;
    if (step.kind === "wait") {
      duration =
        Number.isFinite(step.duration) && step.duration > 0 ? step.duration : 0;
    } else if (step.actions.length > 0) {
      duration = step.actions.reduce((max, action) => {
        const rt =
          Number.isFinite(action.runTime) && action.runTime > 0
            ? action.runTime
            : 0;
        return Math.max(max, rt);
      }, 0);
    }

    const startTime = round3(cursor);
    cursor += duration;
    const endTime = round3(cursor);

    steps.push({
      stepId: step.id,
      startTime,
      endTime,
      duration: round3(duration),
      disabled: false,
    });
  }

  return {
    totalDuration: round3(cursor),
    steps,
  };
}

/**
 * Returns the ordered list of step IDs that emit a `self.play(...)` or `self.wait(...)`
 * call in compiled Manim code.
 * Mirrors `stepHasEmittableContent` without importing codegen internals:
 * - Disabled steps are skipped.
 * - Enabled `wait` steps always emit a `self.wait(...)`.
 * - Enabled `play` steps emit if at least one action references an existing object
 *   and a registered animation type.
 */
export function getEmittedStepIds(doc: SceneDocument): string[] {
  const objectIds = new Set(doc.objects.map((o) => o.id));
  const emitted: string[] = [];

  for (const step of doc.timeline) {
    if (step.disabled) {
      continue;
    }
    if (step.kind === "wait") {
      emitted.push(step.id);
      continue;
    }
    const hasResolvableAction = step.actions.some(
      (action) =>
        objectIds.has(action.objectId) && Boolean(animationRegistry[action.type]),
    );
    if (hasResolvableAction) {
      emitted.push(step.id);
    }
  }

  return emitted;
}

export interface RenderingStepProgress {
  /** 1-based count of animations Manim has finished writing (from `completed/total`). */
  completed: number;
  /** 1-based index of the shot currently rendering (`Math.min(completed + 1, total)`). */
  current: number;
  /** Total emitted animations reported by the backend. */
  total: number;
  /** Storyboard step ID currently rendering (when `emittedStepIds` matches `total`). */
  currentStepId: string | null;
  /** Storyboard step IDs already completed (when `emittedStepIds` matches `total`). */
  completedStepIds: string[];
  /** Storyboard step IDs queued after the current shot (when `emittedStepIds` matches `total`). */
  queuedStepIds: string[];
}

export interface ParseRenderingStepOptions {
  /** Transient per-step previews inject `next_section(skip_animations=True)` and should hide shot indices. */
  isTransientStepRender?: boolean;
}

const RENDER_STEP_FRACTION_RE = /(\d+)\s*\/\s*(\d+)/;

/**
 * Parses backend `renderStage` strings (e.g. `"正在渲染第 2/5 段动画..."` or
 * `"Rendering animation 2/5..."`) into structured shot progress and maps it
 * onto `emittedStepIds`.
 *
 * Manim logs `Animation N` (0-based) upon finishing animation N, so the backend
 * emits `completed = N + 1` and the currently active shot is `min(completed + 1, total)`.
 * Returns `null` when no fraction is present, when rendering a transient step preview,
 * or when `emittedStepIds` length disagrees with `total` (e.g. free-edited code).
 */
export function parseRenderingStepIndex(
  renderStage: string,
  emittedStepIds?: string[],
  options?: ParseRenderingStepOptions,
): RenderingStepProgress | null {
  if (options?.isTransientStepRender || !renderStage) {
    return null;
  }

  const match = RENDER_STEP_FRACTION_RE.exec(renderStage);
  if (!match) {
    return null;
  }

  const completed = Number.parseInt(match[1], 10);
  const total = Number.parseInt(match[2], 10);
  if (
    !Number.isFinite(completed) ||
    !Number.isFinite(total) ||
    total <= 0 ||
    completed <= 0 ||
    completed > total
  ) {
    return null;
  }

  const current = Math.min(completed + 1, total);

  if (emittedStepIds !== undefined) {
    if (emittedStepIds.length !== total) {
      return null;
    }
    return {
      completed,
      current,
      total,
      currentStepId: emittedStepIds[current - 1] ?? null,
      completedStepIds: emittedStepIds.slice(0, completed),
      queuedStepIds: emittedStepIds.slice(current),
    };
  }

  return {
    completed,
    current,
    total,
    currentStepId: null,
    completedStepIds: [],
    queuedStepIds: [],
  };
}

const QUALITY_TIME_MULTIPLIER: Record<RenderQuality, number> = {
  draft: 1,
  preview: 2,
  hd720: 4,
  hd1080: 6,
};

export interface EstimateRenderOptions {
  format?: string;
  lastRenderDurationMs?: number | null;
  lastRenderQuality?: RenderQuality | null;
}

/**
 * Estimates wall-clock render duration in seconds for UI display ("约 N 秒").
 * Supports both:
 * - `estimateRenderSeconds(totalDuration, quality, lastRenderDurationMs?, lastRenderQuality?)` (§5.9)
 * - `estimateRenderSeconds(doc, quality, formatOrOptions?)`
 *
 * Returns `null` when total timeline duration is 0 so empty timelines hide the estimate.
 */
export function estimateRenderSeconds(
  totalDuration: number,
  quality: RenderQuality,
  lastRenderDurationMs?: number | null,
  lastRenderQuality?: RenderQuality | null,
): number | null;
export function estimateRenderSeconds(
  doc: SceneDocument,
  quality: RenderQuality,
  formatOrOptions?: string | EstimateRenderOptions,
): number | null;
export function estimateRenderSeconds(
  docOrDuration: SceneDocument | number,
  quality: RenderQuality,
  third?: number | string | null | EstimateRenderOptions,
  fourth?: RenderQuality | null,
): number | null {
  const totalDuration =
    typeof docOrDuration === "number"
      ? docOrDuration
      : computeTimelineSchedule(docOrDuration.timeline).totalDuration;

  if (!Number.isFinite(totalDuration) || totalDuration <= 0) {
    return null;
  }

  let lastRenderDurationMs: number | null | undefined;
  let lastRenderQuality: RenderQuality | null | undefined;
  let format: string | undefined;

  if (typeof third === "number") {
    lastRenderDurationMs = third;
    lastRenderQuality = fourth;
  } else if (typeof third === "string") {
    format = third;
  } else if (third && typeof third === "object") {
    format = third.format;
    lastRenderDurationMs = third.lastRenderDurationMs;
    lastRenderQuality = third.lastRenderQuality;
  } else {
    lastRenderDurationMs = null;
    lastRenderQuality = fourth;
  }

  // Respect backend quality caps for GIF (max 720p) and PNG (min 480p)
  const effectiveQuality: RenderQuality =
    (format === "gif" || format === "gif_t") && quality === "hd1080"
      ? "hd720"
      : (format === "png" || format === "png_t") && quality === "draft"
        ? "preview"
        : quality;

  if (
    lastRenderQuality &&
    lastRenderQuality === effectiveQuality &&
    typeof lastRenderDurationMs === "number" &&
    Number.isFinite(lastRenderDurationMs) &&
    lastRenderDurationMs > 0
  ) {
    return Math.max(1, Math.round(lastRenderDurationMs / 1000));
  }

  const mult = QUALITY_TIME_MULTIPLIER[effectiveQuality] ?? 2;
  const formatFactor =
    format === "png" || format === "png_t"
      ? 0.45
      : format === "gif" || format === "gif_t"
        ? 1.15
        : format === "webm" || format === "webm_t"
          ? 1.2
          : 1;

  return Math.max(1, Math.round(totalDuration * mult * formatFactor + 5));
}

export interface MoveActionPreviousCheck {
  canMove: boolean;
  reason?: "not_found" | "no_earlier_play_step" | "duplicate_object";
  targetStepId: string | null;
}

/**
 * Pure guard helper for ActionCard's "Play with the previous one" toggle (§5.15):
 * checks whether an action can legally move into the nearest earlier `play` step
 * (skipping any intermediate `wait` steps) without triggering a duplicate-object conflict.
 */
export function checkMoveActionToPrevious(
  doc: SceneDocument,
  fromStepId: string,
  actionId: string,
): MoveActionPreviousCheck {
  const fromIdx = doc.timeline.findIndex((s) => s.id === fromStepId);
  if (fromIdx === -1) {
    return { canMove: false, reason: "not_found", targetStepId: null };
  }
  const fromStep = doc.timeline[fromIdx];
  if (fromStep.kind !== "play") {
    return { canMove: false, reason: "not_found", targetStepId: null };
  }
  const action = fromStep.actions.find((a) => a.id === actionId);
  if (!action) {
    return { canMove: false, reason: "not_found", targetStepId: null };
  }

  for (let i = fromIdx - 1; i >= 0; i -= 1) {
    const candidate = doc.timeline[i];
    if (candidate.kind !== "play") {
      continue;
    }
    const hasDuplicate = candidate.actions.some(
      (a) => a.objectId === action.objectId,
    );
    if (hasDuplicate) {
      return {
        canMove: false,
        reason: "duplicate_object",
        targetStepId: candidate.id,
      };
    }
    return {
      canMove: true,
      targetStepId: candidate.id,
    };
  }

  return { canMove: false, reason: "no_earlier_play_step", targetStepId: null };
}
