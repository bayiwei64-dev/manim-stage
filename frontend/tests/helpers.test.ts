import { describe, expect, it } from "vitest";
import {
  autoIsolateLatexTokens,
  computeTimelineSchedule,
  getFrameBounds,
} from "../src/core";
import type { TimelineStep } from "../src/core";

describe("autoIsolateLatexTokens", () => {
  it("extracts shared base+script terms for Pythagorean derivation cleanly", () => {
    const step1 = autoIsolateLatexTokens("a^{2} + b^{2} = c^{2}", "c^{2} = a^{2} + b^{2}");
    expect(step1).toEqual(expect.arrayContaining(["a^{2}", "b^{2}", "c^{2}", "+", "="]));
    // Should not also include redundant sub-tokens like "a" or "2"
    expect(step1).not.toContain("a");
    expect(step1).not.toContain("2");

    const step2 = autoIsolateLatexTokens("a^{2} + b^{2} = c^{2}", "c = \\sqrt{a^{2} + b^{2}}");
    expect(step2).toEqual(expect.arrayContaining(["a^{2}", "b^{2}", "+", "="]));
    // Must not isolate bare "c" because it is attached to ^{2} in fromLatex
    expect(step2).not.toContain("c");
    // Must never isolate argument-taking commands
    expect(step2).not.toContain("\\sqrt");
  });

  it("never slices inside LaTeX command names like \\sin, \\cos, \\pi, \\theta", () => {
    const euler = autoIsolateLatexTokens(
      "e^{i\\theta} = \\cos\\theta + i\\sin\\theta",
      "e^{i\\pi} + 1 = 0",
    );
    expect(euler).toEqual(expect.arrayContaining(["+", "="]));
    // Isolating "i" would split \sin into \s + i + n and crash pdflatex!
    expect(euler).not.toContain("i");
    expect(euler).not.toContain("e");
  });

  it("extracts shared functions, groups, and algebra tokens cleanly", () => {
    const trig = autoIsolateLatexTokens(
      "\\sin(x) + \\cos(x) = 1",
      "\\sin(x) = 1 - \\cos(x)",
    );
    expect(trig).toEqual(expect.arrayContaining(["\\sin", "\\cos", "(x)", "=", "1"]));

    const deriv = autoIsolateLatexTokens("f(x) = \\sin(x)", "f'(x) = \\cos(x)");
    expect(deriv).toEqual(expect.arrayContaining(["(x)", "f", "="]));

    const alg = autoIsolateLatexTokens("2x + 4 = 10", "2x = 6");
    expect(alg).toEqual(expect.arrayContaining(["2", "x", "="]));

    expect(autoIsolateLatexTokens("", "x = 1")).toEqual([]);
    expect(autoIsolateLatexTokens("x = 1", "   ")).toEqual([]);
  });
});

describe("computeTimelineSchedule", () => {
  it("computes accurate cumulative start/end times for play, parallel, wait, and disabled steps", () => {
    const timeline: TimelineStep[] = [
      {
        id: "s1",
        kind: "play",
        actions: [
          { id: "a1", objectId: "o1", type: "fade_in", runTime: 0.8, easing: "smooth", params: {} },
          { id: "a2", objectId: "o2", type: "create", runTime: 1.5, easing: "smooth", params: {} },
        ],
      },
      {
        id: "s2",
        kind: "wait",
        duration: 0.5,
      },
      {
        id: "s_disabled",
        kind: "wait",
        disabled: true,
        duration: 10,
      },
      {
        id: "s_empty",
        kind: "play",
        actions: [],
      },
      {
        id: "s3",
        kind: "play",
        actions: [
          { id: "a3", objectId: "o1", type: "scale", runTime: 1.2, easing: "smooth", params: { factor: 1.5 } },
        ],
      },
    ];

    const schedule = computeTimelineSchedule(timeline);
    expect(schedule.totalDuration).toBe(3.2);
    expect(schedule.steps).toEqual([
      { stepId: "s1", startTime: 0, endTime: 1.5, duration: 1.5, disabled: false },
      { stepId: "s2", startTime: 1.5, endTime: 2, duration: 0.5, disabled: false },
      { stepId: "s_disabled", startTime: 2, endTime: 2, duration: 0, disabled: true },
      { stepId: "s_empty", startTime: 2, endTime: 2, duration: 0, disabled: false },
      { stepId: "s3", startTime: 2, endTime: 3.2, duration: 1.2, disabled: false },
    ]);
  });
});

describe("getFrameBounds", () => {
  it("returns exact square-pixel Manim CE v0.22.1 bounds for 16:9, 9:16, and 1:1", () => {
    const wide = getFrameBounds("16:9");
    expect(wide.height).toBe(8);
    expect(wide.width).toBeCloseTo(14.222222, 5);
    expect(wide.halfW).toBeCloseTo(7.111111, 5);
    expect(wide.halfH).toBe(4);

    const vertical = getFrameBounds("9:16");
    expect(vertical).toEqual({ width: 4.5, height: 8, halfW: 2.25, halfH: 4 });

    const square = getFrameBounds("1:1");
    expect(square).toEqual({ width: 8, height: 8, halfW: 4, halfH: 4 });
  });
});
