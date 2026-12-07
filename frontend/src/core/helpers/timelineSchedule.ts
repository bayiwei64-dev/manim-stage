import type {
  TimelineSchedule,
  TimelineStep,
  TimelineStepSchedule,
} from "../ir/types";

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
