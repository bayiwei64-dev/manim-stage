import { describe, expect, it } from "vitest";
import {
  compileScene,
  findUnsafeIsolatedSubstrings,
  parseSceneDocument,
  validateScene,
} from "../src/core";
import type { SceneDocument } from "../src/core";

function makeDoc(overrides?: Partial<SceneDocument>): SceneDocument {
  return {
    schemaVersion: "1.0",
    meta: { id: "val-test", title: "校验测试" },
    settings: {
      sceneClassName: "ValidScene",
      backgroundColor: "#0F172A",
      aspectRatio: "16:9",
    },
    objects: [],
    timeline: [],
    ...overrides,
  };
}

describe("validateScene & lifecycle state machine", () => {
  it("flags USE_AFTER_REPLACE when animating a MathTex replaced by TransformMatchingTex", () => {
    const doc = makeDoc({
      objects: [
        {
          id: "eq_1",
          name: "公式 1",
          varName: "eq_1",
          type: "math_tex",
          style: { color: "#FFFFFF", opacity: 1 },
          props: { latex: "x + 1", fontSize: 48, substringsToIsolate: [] },
        },
        {
          id: "eq_2",
          name: "公式 2",
          varName: "eq_2",
          type: "math_tex",
          style: { color: "#FACC15", opacity: 1 },
          props: { latex: "x + 2", fontSize: 48, substringsToIsolate: [] },
        },
      ],
      timeline: [
        {
          id: "s1",
          kind: "play",
          actions: [
            { id: "a1", objectId: "eq_1", type: "write", runTime: 1, easing: "smooth", params: {} },
          ],
        },
        {
          id: "s2",
          kind: "play",
          actions: [
            {
              id: "a2",
              objectId: "eq_1",
              type: "transform_matching_tex",
              runTime: 1.2,
              easing: "smooth",
              params: { toObjectId: "eq_2" },
            },
          ],
        },
        {
          id: "s3",
          kind: "play",
          actions: [
            // Invalid: eq_1 has already been replaced!
            {
              id: "a3",
              objectId: "eq_1",
              type: "indicate",
              runTime: 1,
              easing: "smooth",
              params: { color: "#FACC15", scaleFactor: 1.2 },
            },
          ],
        },
      ],
    });

    const res = compileScene(doc);
    expect(res.hasErrors).toBe(true);
    expect(
      res.diagnostics.some(
        (d) =>
          d.severity === "error" &&
          d.code === "USE_AFTER_REPLACE" &&
          d.nodeId === "eq_1" &&
          d.stepId === "s3" &&
          d.actionId === "a3",
      ),
    ).toBe(true);
  });

  it("flags duplicate animation on the same object inside one PlayStep", () => {
    const doc = makeDoc({
      objects: [
        {
          id: "c1",
          name: "圆形",
          varName: "circle_1",
          type: "circle",
          style: { color: "#38BDF8", opacity: 1 },
          props: { radius: 1, fillOpacity: 0.2, strokeWidth: 4 },
        },
      ],
      timeline: [
        {
          id: "s1",
          kind: "play",
          actions: [
            { id: "a1", objectId: "c1", type: "create", runTime: 1, easing: "smooth", params: {} },
            {
              id: "a2",
              objectId: "c1",
              type: "shift",
              runTime: 1,
              easing: "smooth",
              params: { dx: 1, dy: 0 },
            },
          ],
        },
      ],
    });

    const result = validateScene(doc);
    expect(
      result.diagnostics.some(
        (d) => d.severity === "error" && d.code === "DUPLICATE_OBJECT_IN_STEP",
      ),
    ).toBe(true);
  });

  it("validates TransformMatchingTex target errors (missing, non-math_tex, self)", () => {
    const doc = makeDoc({
      objects: [
        {
          id: "eq_1",
          name: "公式 1",
          varName: "eq_1",
          type: "math_tex",
          style: { color: "#FFFFFF", opacity: 1 },
          props: { latex: "a=b", fontSize: 48, substringsToIsolate: [] },
        },
        {
          id: "txt_1",
          name: "文本 1",
          varName: "txt_1",
          type: "text",
          style: { color: "#FFFFFF", opacity: 1 },
          props: { content: "hello", fontSize: 36, weight: "NORMAL" },
        },
      ],
      timeline: [
        {
          id: "s1",
          kind: "play",
          actions: [
            { id: "a1", objectId: "eq_1", type: "write", runTime: 1, easing: "smooth", params: {} },
          ],
        },
        {
          id: "s2",
          kind: "play",
          actions: [
            {
              id: "a2",
              objectId: "eq_1",
              type: "transform_matching_tex",
              runTime: 1,
              easing: "smooth",
              params: { toObjectId: "txt_1" },
            },
          ],
        },
      ],
    });

    const res = validateScene(doc);
    expect(
      res.diagnostics.some(
        (d) => d.severity === "error" && d.code === "INVALID_TRANSFORM_TARGET_TYPE",
      ),
    ).toBe(true);

    // Non-math_tex source
    const badSourceDoc = makeDoc({
      objects: doc.objects,
      timeline: [
        {
          id: "s1",
          kind: "play",
          actions: [
            {
              id: "a1",
              objectId: "txt_1",
              type: "transform_matching_tex",
              runTime: 1,
              easing: "smooth",
              params: { toObjectId: "eq_1" },
            },
          ],
        },
      ],
    });
    expect(
      validateScene(badSourceDoc).diagnostics.some(
        (d) => d.severity === "error" && d.code === "INCOMPATIBLE_ANIMATION_OBJECT",
      ),
    ).toBe(true);
  });

  it("detects dangling references and dependency cycles", () => {
    const doc = makeDoc({
      objects: [
        {
          id: "plot_bad",
          name: "悬空曲线",
          varName: "plot_bad",
          type: "function_plot",
          style: { color: "#38BDF8", opacity: 1 },
          props: { axesId: "missing_axes", expression: "sin(x)", strokeWidth: 4 },
        },
        {
          id: "hl_bad",
          name: "悬空高亮框",
          varName: "hl_bad",
          type: "surrounding_rectangle",
          style: { color: "#FACC15", opacity: 1 },
          props: {
            targetId: "missing_target",
            buff: 0.1,
            cornerRadius: 0.1,
            strokeWidth: 3,
            fillOpacity: 0,
          },
        },
        {
          id: "cycle_a",
          name: "循环 A",
          varName: "cycle_a",
          type: "text",
          placement: { mode: "next_to", targetId: "cycle_b", direction: "RIGHT", buff: 0.3 },
          style: { color: "#FFFFFF", opacity: 1 },
          props: { content: "A", fontSize: 32, weight: "NORMAL" },
        },
        {
          id: "cycle_b",
          name: "循环 B",
          varName: "cycle_b",
          type: "text",
          placement: { mode: "next_to", targetId: "cycle_a", direction: "LEFT", buff: 0.3 },
          style: { color: "#FFFFFF", opacity: 1 },
          props: { content: "B", fontSize: 32, weight: "NORMAL" },
        },
      ],
    });

    const result = validateScene(doc);
    expect(result.hasCycle).toBe(true);
    const codes = new Set(result.diagnostics.map((d) => d.code));
    expect(codes.has("DANGLING_AXES_REF")).toBe(true);
    expect(codes.has("DANGLING_TARGET_REF")).toBe(true);
    expect(codes.has("DEPENDENCY_CYCLE")).toBe(true);
  });

  it("validates SceneDocument JSON string and object payloads via parseSceneDocument", () => {
    const valid = makeDoc();
    expect(parseSceneDocument(valid).ok).toBe(true);
    expect(parseSceneDocument(JSON.stringify(valid)).ok).toBe(true);

    expect(parseSceneDocument("{bad json").ok).toBe(false);
    expect(
      parseSceneDocument({
        ...valid,
        schemaVersion: "2.0",
      }).ok,
    ).toBe(false);
    expect(
      parseSceneDocument({
        ...valid,
        settings: { ...valid.settings, backgroundColor: "not-a-hex" },
      }).ok,
    ).toBe(false);
  });

  it("validates v2 objects (dot, line, brace, number_line) and scale animation", () => {
    const doc = makeDoc({
      objects: [
        {
          id: "dot_bad",
          name: "坏标记点",
          varName: "dot_bad",
          type: "dot",
          style: { color: "#FACC15", opacity: 1 },
          props: { radius: 0.1, fillOpacity: 1, axesId: "missing_axes", dataCoords: [1, 2] },
        },
        {
          id: "line_zero",
          name: "零长度线",
          varName: "line_zero",
          type: "line",
          style: { color: "#38BDF8", opacity: 1 },
          props: { start: [1, 1], end: [1, 1], dashed: false, dashLength: 0.1, strokeWidth: 3 },
        },
        {
          id: "brace_bad",
          name: "坏大括号",
          varName: "brace_bad",
          type: "brace",
          style: { color: "#FACC15", opacity: 1 },
          props: {
            targetId: "brace_bad",
            direction: "DOWN",
            label: "\\frac{1}{",
            labelIsLatex: true,
            buff: 0.15,
          },
        },
        {
          id: "nl_bad",
          name: "坏数轴",
          varName: "nl_bad",
          type: "number_line",
          style: { color: "#94A3B8", opacity: 1 },
          props: {
            xRange: [5, -5, 1],
            length: 8,
            includeNumbers: false,
            includeTip: true,
            rotation: 0,
          },
        },
      ],
      timeline: [
        {
          id: "s1",
          kind: "play",
          actions: [
            {
              id: "a1",
              objectId: "line_zero",
              type: "scale",
              runTime: 1,
              easing: "smooth",
              params: { factor: -2 },
            },
          ],
        },
      ],
    });

    const codes = new Set(validateScene(doc).diagnostics.map((d) => d.code));
    expect(codes.has("DANGLING_AXES_REF")).toBe(true);
    expect(codes.has("ZERO_LENGTH_LINE")).toBe(true);
    expect(codes.has("SELF_REFERENCE")).toBe(true);
    expect(codes.has("UNBALANCED_LATEX_BRACES")).toBe(true);
    expect(codes.has("INVALID_NUMBER_LINE_RANGE")).toBe(true);
    expect(codes.has("INVALID_SCALE_FACTOR")).toBe(true);
  });

  it("detects ALWAYS_REDRAW_TRACKER_CONFLICT and blocks visual animations on ValueTracker", () => {
    const doc = makeDoc({
      objects: [
        {
          id: "axes_1",
          name: "Axes",
          varName: "axes_1",
          type: "axes",
          style: { color: "#94A3B8", opacity: 1 },
          props: {
            xRange: [-3, 3, 1],
            yRange: [-2, 4, 1],
            xLength: 8,
            yLength: 4.5,
            tips: true,
            includeNumbers: false,
          },
        },
        {
          id: "plot_1",
          name: "Curve",
          varName: "graph_1",
          type: "function_plot",
          style: { color: "#38BDF8", opacity: 1 },
          props: { axesId: "axes_1", expression: "x**2", strokeWidth: 4 },
        },
        {
          id: "tracker_1",
          name: "Tracker t",
          varName: "t",
          type: "value_tracker",
          style: { color: "#A78BFA", opacity: 1 },
          props: { initialValue: 0, min: -3, max: 3, step: 0.1 },
        },
        {
          id: "area_1",
          name: "Dynamic Area",
          varName: "area_1",
          type: "area",
          style: { color: "#38BDF8", opacity: 1 },
          props: {
            axesId: "axes_1",
            functionPlotId: "plot_1",
            xMin: -2,
            xMax: 2,
            trackerId: "tracker_1",
            opacity: 0.35,
          },
        },
      ],
      timeline: [
        {
          id: "s1",
          kind: "play",
          actions: [
            // Invalid: FadeIn on non-visual ValueTracker
            { id: "a_bad_vt", objectId: "tracker_1", type: "fade_in", runTime: 1, easing: "smooth", params: {} },
            // Invalid: set_value on non-ValueTracker
            { id: "a_bad_sv", objectId: "axes_1", type: "set_value", runTime: 1, easing: "smooth", params: { targetValue: 2 } },
          ],
        },
        {
          id: "s2",
          kind: "play",
          actions: [
            // Conflict: FadeIn on always_redraw area + set_value on its tracker in the same step
            { id: "a_area", objectId: "area_1", type: "fade_in", runTime: 1, easing: "smooth", params: {} },
            { id: "a_t", objectId: "tracker_1", type: "set_value", runTime: 1, easing: "smooth", params: { targetValue: 2 } },
          ],
        },
      ],
    });

    const result = validateScene(doc);
    const codes = new Set(result.diagnostics.map((d) => d.code));
    expect(codes.has("NON_VISUAL_ANIMATION_ERROR")).toBe(true);
    expect(codes.has("INCOMPATIBLE_ANIMATION_OBJECT")).toBe(true);
    expect(codes.has("ALWAYS_REDRAW_TRACKER_CONFLICT")).toBe(true);

    // Every emitted diagnostic must carry English messageEn
    for (const diag of result.diagnostics) {
      expect(diag.messageEn && diag.messageEn.length > 0).toBe(true);
    }
  });

  it("warns on CJK/non-ASCII in MathTex, unsafe substringsToIsolate, and empty TransformMatchingTex overlap", () => {
    const unsafe = findUnsafeIsolatedSubstrings("\\sin(x) + \\frac{1}{2}", [
      "i",
      "\\frac",
      "{x",
      "x",
    ]);
    expect(unsafe).toEqual([
      { token: "i", reason: "command_collision" },
      { token: "\\frac", reason: "argument_command" },
      { token: "{x", reason: "unbalanced" },
    ]);

    // Safe tokens (like pythagoreanProof) produce 0 issues
    expect(
      findUnsafeIsolatedSubstrings("a^{2} + b^{2} = c^{2}", ["a", "b", "c", "="]),
    ).toEqual([]);

    const doc = makeDoc({
      objects: [
        {
          id: "eq_cjk",
          name: "CJK Formula",
          varName: "eq_cjk",
          type: "math_tex",
          style: { color: "#FFFFFF", opacity: 1 },
          props: {
            latex: "\\text{面积} = a^2",
            fontSize: 48,
            substringsToIsolate: [],
          },
        },
        {
          id: "eq_unsafe",
          name: "Unsafe Isolate",
          varName: "eq_unsafe",
          type: "math_tex",
          style: { color: "#FFFFFF", opacity: 1 },
          props: {
            latex: "\\sin(x) + \\frac{1}{2}",
            fontSize: 48,
            substringsToIsolate: ["i", "\\frac", "{x"],
          },
        },
        {
          id: "eq_clean_a",
          name: "Clean A",
          varName: "eq_clean_a",
          type: "math_tex",
          style: { color: "#FFFFFF", opacity: 1 },
          props: {
            latex: "a^{2} + b^{2} = c^{2}",
            fontSize: 48,
            substringsToIsolate: [],
          },
        },
        {
          id: "eq_clean_b",
          name: "Clean B",
          varName: "eq_clean_b",
          type: "math_tex",
          style: { color: "#FFFFFF", opacity: 1 },
          props: {
            latex: "c^{2} = a^{2} + b^{2}",
            fontSize: 48,
            substringsToIsolate: [],
          },
        },
      ],
      timeline: [
        {
          id: "s1",
          kind: "play",
          actions: [
            { id: "a1", objectId: "eq_clean_a", type: "write", runTime: 1, easing: "smooth", params: {} },
          ],
        },
        {
          id: "s2",
          kind: "play",
          actions: [
            {
              id: "a2",
              objectId: "eq_clean_a",
              type: "transform_matching_tex",
              runTime: 1,
              easing: "smooth",
              params: { toObjectId: "eq_clean_b" },
            },
          ],
        },
      ],
    });

    const result = validateScene(doc);
    const cjkDiags = result.diagnostics.filter((d) => d.code === "NON_ASCII_IN_MATHTEX");
    expect(cjkDiags).toHaveLength(1);
    expect(cjkDiags[0].nodeId).toBe("eq_cjk");
    expect(cjkDiags[0].severity).toBe("warning");
    expect(cjkDiags[0].messageEn).toContain("pdflatex");

    const unsafeDiags = result.diagnostics.filter(
      (d) => d.code === "UNSAFE_ISOLATE_SUBSTRING",
    );
    expect(unsafeDiags).toHaveLength(1);
    expect(unsafeDiags[0].nodeId).toBe("eq_unsafe");
    expect(unsafeDiags[0].severity).toBe("warning");

    const emptyIsoDiags = result.diagnostics.filter(
      (d) => d.code === "EMPTY_TRANSFORM_MATCH_ISOLATION",
    );
    expect(emptyIsoDiags).toHaveLength(1);
    expect(emptyIsoDiags[0].severity).toBe("warning");
  });

  it("warns OBJECT_OUT_OF_FRAME when coordinates, axes lengths, or static segments exceed active aspectRatio bounds", () => {
    const circleAt45 = {
      id: "c1",
      name: "Circle",
      varName: "circle_1",
      type: "circle" as const,
      placement: { mode: "coordinates" as const, x: 4.5, y: 0 },
      style: { color: "#38BDF8", opacity: 1 },
      props: { radius: 0.8, fillOpacity: 0.2, strokeWidth: 4 },
    };

    const portraitDoc = makeDoc({
      settings: {
        sceneClassName: "PortraitTest",
        backgroundColor: "#0F172A",
        aspectRatio: "9:16",
      },
      objects: [
        circleAt45,
        {
          id: "ax_wide",
          name: "Wide Axes",
          varName: "axes_1",
          type: "axes",
          style: { color: "#94A3B8", opacity: 1 },
          props: {
            xRange: [-3, 3, 1],
            yRange: [-2, 2, 1],
            xLength: 8,
            yLength: 4,
            tips: true,
            includeNumbers: false,
          },
        },
        {
          id: "arr_off",
          name: "Offscreen Arrow",
          varName: "arrow_1",
          type: "arrow",
          style: { color: "#FACC15", opacity: 1 },
          props: { start: [3.2, 0], end: [4.2, 1], buff: 0, strokeWidth: 4 },
        },
      ],
    });

    const portraitOutOfFrame = validateScene(portraitDoc).diagnostics.filter(
      (d) => d.code === "OBJECT_OUT_OF_FRAME",
    );
    expect(portraitOutOfFrame.map((d) => d.nodeId).sort()).toEqual([
      "arr_off",
      "ax_wide",
      "c1",
    ]);
    for (const d of portraitOutOfFrame) {
      expect(d.severity).toBe("warning");
      expect(d.messageEn && d.messageEn.length > 0).toBe(true);
    }

    const landscapeDoc = makeDoc({
      settings: {
        sceneClassName: "LandscapeTest",
        backgroundColor: "#0F172A",
        aspectRatio: "16:9",
      },
      objects: [circleAt45],
    });
    const landscapeOutOfFrame = validateScene(landscapeDoc).diagnostics.filter(
      (d) => d.code === "OBJECT_OUT_OF_FRAME",
    );
    expect(landscapeOutOfFrame).toHaveLength(0);
  });
});
