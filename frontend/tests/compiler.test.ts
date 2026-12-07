import { describe, expect, it } from "vitest";
import {
  compileScene,
  createDefaultAction,
  createDefaultObject,
  findLinesByNodeId,
  findSourceNodeByLine,
  pyRawOrEscapedString,
  pyString,
  sanitizeIdentifier,
  sanitizeSceneClassName,
} from "../src/core";
import type { SceneDocument } from "../src/core";

function createBaseDoc(overrides?: Partial<SceneDocument>): SceneDocument {
  return {
    schemaVersion: "1.0",
    meta: { id: "test-doc", title: "测试场景" },
    settings: {
      sceneClassName: "TestScene",
      backgroundColor: "#0F172A",
      aspectRatio: "16:9",
      defaultFont: "",
    },
    objects: [],
    timeline: [],
    ...overrides,
  };
}

describe("Python formatting utilities", () => {
  it("handles tricky raw vs escaped strings safely (trailing backslashes, quotes, Chinese)", () => {
    expect(pyRawOrEscapedString(String.raw`\frac{a}{b}`)).toBe(String.raw`r"\frac{a}{b}"`);
    // Odd trailing backslash must fall back to escaped string to avoid Python SyntaxError
    expect(pyRawOrEscapedString("a\\")).toBe('"a\\\\"');
    expect(pyRawOrEscapedString("a\\\\\\")).toBe('"a\\\\\\\\\\\\"');
    // Even trailing backslashes are valid in raw strings
    expect(pyRawOrEscapedString("a\\\\")).toBe('r"a\\\\"');
    // Double quotes and newlines must fall back to escaped strings
    expect(pyRawOrEscapedString('say "hi"')).toBe('"say \\"hi\\""');
    expect(pyRawOrEscapedString("line1\nline2")).toBe('"line1\\nline2"');
    // Chinese text via pyString
    expect(pyString('勾股定理："a² + b² = c²"')).toBe('"勾股定理：\\"a² + b² = c²\\""');
  });

  it("sanitizes Python identifiers avoiding keywords, Manim globals, and collisions", () => {
    const used = new Set<string>();
    expect(sanitizeIdentifier("class", "obj", used)).toBe("class_obj");
    expect(sanitizeIdentifier("Circle", "obj", used)).toBe("Circle_obj");
    expect(sanitizeIdentifier("UP", "obj", used)).toBe("UP_obj");
    expect(sanitizeIdentifier("123abc", "formula", used)).toBe("formula_123abc");
    expect(sanitizeIdentifier("中文标题", "text", used)).toBe("text");
    expect(sanitizeIdentifier("中文标题", "text", used)).toBe("text_2");

    expect(sanitizeSceneClassName("Scene")).toBe("GeneratedScene");
    expect(sanitizeSceneClassName("def")).toBe("defScene");
    expect(sanitizeSceneClassName("123Bad")).toBe("GeneratedScene");
    expect(sanitizeSceneClassName("MyMathScene")).toBe("MyMathScene");
  });
});

describe("compileScene", () => {
  it("compiles all 8 object types and all 9 animation types into clean PEP8 Manim CE code", () => {
    const doc = createBaseDoc({
      settings: {
        sceneClassName: "KitchenSinkScene",
        backgroundColor: "#0F172A",
        aspectRatio: "16:9",
        defaultFont: "Microsoft YaHei",
      },
      objects: [
        {
          id: "obj_text",
          name: "中文标题",
          varName: "title",
          type: "text",
          placement: { mode: "edge", edge: "UP", buff: 0.5 },
          style: { color: "#FFFFFF", opacity: 1 },
          props: { content: "数学动画示例", fontSize: 40, weight: "BOLD" },
        },
        {
          id: "obj_axes",
          name: "坐标系",
          varName: "axes_1",
          type: "axes",
          placement: { mode: "coordinates", x: 0, y: -0.2 },
          style: { color: "#94A3B8", opacity: 1 },
          props: {
            xRange: [-3, 3, 1],
            yRange: [-2, 2, 1],
            xLength: 7,
            yLength: 4,
            tips: true,
            includeNumbers: true,
          },
        },
        {
          id: "obj_plot",
          name: "正弦曲线",
          varName: "sin_curve",
          type: "function_plot",
          style: { color: "#38BDF8", opacity: 1 },
          props: {
            axesId: "obj_axes",
            expression: "sin(x)",
            xRange: [-3, 3],
            strokeWidth: 4,
          },
        },
        {
          id: "obj_tex_1",
          name: "原公式",
          varName: "eq_1",
          type: "math_tex",
          placement: { mode: "edge", edge: "DOWN", buff: 0.5 },
          style: { color: "#FFFFFF", opacity: 1 },
          props: {
            latex: "f(x) = \\sin(x)",
            fontSize: 44,
            substringsToIsolate: ["x", "="],
          },
        },
        {
          id: "obj_tex_2",
          name: "导数公式",
          varName: "eq_2",
          type: "math_tex",
          placement: { mode: "edge", edge: "DOWN", buff: 0.5 },
          style: { color: "#FACC15", opacity: 1 },
          props: {
            latex: "f'(x) = \\cos(x)",
            fontSize: 44,
            substringsToIsolate: ["x", "="],
          },
        },
        {
          id: "obj_circle",
          name: "圆形",
          varName: "circle_1",
          type: "circle",
          placement: { mode: "coordinates", x: -4.5, y: 1.5 },
          style: { color: "#38BDF8", opacity: 0.8 },
          props: { radius: 0.8, fillOpacity: 0.25, strokeWidth: 3 },
        },
        {
          id: "obj_rect",
          name: "圆角矩形",
          varName: "rect_1",
          type: "rectangle",
          placement: { mode: "next_to", targetId: "obj_circle", direction: "DOWN", buff: 0.4 },
          style: { color: "#83C167", opacity: 1 },
          props: {
            width: 1.8,
            height: 1.0,
            cornerRadius: 0.2,
            fillOpacity: 0.2,
            strokeWidth: 3,
          },
        },
        {
          id: "obj_arrow",
          name: "箭头",
          varName: "arrow_1",
          type: "arrow",
          style: { color: "#FACC15", opacity: 1 },
          props: { start: [-3, 1.5], end: [-1.5, 0.5], buff: 0.1, strokeWidth: 3 },
        },
        {
          id: "obj_highlight",
          name: "高亮框",
          varName: "highlight_1",
          type: "surrounding_rectangle",
          style: { color: "#FACC15", opacity: 1 },
          props: {
            targetId: "obj_tex_2",
            buff: 0.15,
            cornerRadius: 0.1,
            strokeWidth: 3,
            fillOpacity: 0.1,
          },
        },
      ],
      timeline: [
        {
          id: "step_1",
          kind: "play",
          label: "标题与公式入场",
          actions: [
            {
              id: "a_fade_in",
              objectId: "obj_text",
              type: "fade_in",
              runTime: 1.0,
              easing: "smooth",
              params: { shift: "DOWN", shiftDistance: 0.5 },
            },
            {
              id: "a_write",
              objectId: "obj_tex_1",
              type: "write",
              runTime: 1.0,
              easing: "smooth",
              params: {},
            },
          ],
        },
        {
          id: "step_2",
          kind: "play",
          label: "绘制图形与曲线",
          actions: [
            {
              id: "a_axes",
              objectId: "obj_axes",
              type: "create",
              runTime: 1.2,
              easing: "smooth",
              params: {},
            },
            {
              id: "a_plot",
              objectId: "obj_plot",
              type: "create",
              runTime: 1.2,
              easing: "smooth",
              params: {},
            },
            {
              id: "a_circle",
              objectId: "obj_circle",
              type: "create",
              runTime: 1.2,
              easing: "smooth",
              params: {},
            },
            {
              id: "a_rect",
              objectId: "obj_rect",
              type: "create",
              runTime: 1.2,
              easing: "smooth",
              params: {},
            },
            {
              id: "a_arrow",
              objectId: "obj_arrow",
              type: "create",
              runTime: 1.2,
              easing: "smooth",
              params: {},
            },
          ],
        },
        {
          id: "step_3",
          kind: "play",
          label: "不同步长与缓动的并行移动",
          actions: [
            {
              id: "a_move",
              objectId: "obj_circle",
              type: "move_to",
              runTime: 1.5,
              easing: "linear",
              params: { x: -4.0, y: 2.0 },
            },
            {
              id: "a_shift",
              objectId: "obj_rect",
              type: "shift",
              runTime: 0.8,
              easing: "rush_into",
              params: { dx: 0.5, dy: 0 },
            },
          ],
        },
        {
          id: "step_4",
          kind: "play",
          label: "公式变形",
          actions: [
            {
              id: "a_morph",
              objectId: "obj_tex_1",
              type: "transform_matching_tex",
              runTime: 1.5,
              easing: "smooth",
              params: { toObjectId: "obj_tex_2" },
            },
          ],
        },
        {
          id: "step_5",
          kind: "play",
          label: "延迟高亮框与强调",
          actions: [
            {
              id: "a_hl",
              objectId: "obj_highlight",
              type: "create",
              runTime: 0.8,
              easing: "smooth",
              params: {},
            },
            {
              id: "a_ind",
              objectId: "obj_tex_2",
              type: "indicate",
              runTime: 0.8,
              easing: "smooth",
              params: { color: "#FACC15", scaleFactor: 1.2 },
            },
          ],
        },
        {
          id: "step_6",
          kind: "play",
          label: "圈选与淡出",
          actions: [
            {
              id: "a_circ",
              objectId: "obj_arrow",
              type: "circumscribe",
              runTime: 1.0,
              easing: "smooth",
              params: { color: "#38BDF8", shape: "circle", buff: 0.1 },
            },
            {
              id: "a_out",
              objectId: "obj_circle",
              type: "fade_out",
              runTime: 1.0,
              easing: "smooth",
              params: { shift: "UP", shiftDistance: 0.5 },
            },
          ],
        },
        {
          id: "step_disabled",
          kind: "wait",
          disabled: true,
          duration: 99,
        },
        {
          id: "step_7",
          kind: "wait",
          duration: 1.0,
        },
      ],
    });

    const result = compileScene(doc);

    expect(result.hasErrors).toBe(false);
    expect(result.diagnostics).toHaveLength(0);
    expect(result.requiresLatex).toBe(true);

    // Zero ugly # @node: comments polluting generated Python
    expect(result.code).not.toContain("@node:");
    expect(result.code).not.toContain("@step:");

    // Imports & class header
    expect(result.code).toContain("from manim import *\nimport numpy as np");
    expect(result.code).toContain("class KitchenSinkScene(Scene):");

    // All 8 objects present
    expect(result.code).toContain('Text("数学动画示例", font_size=40, color="#FFFFFF", font="Microsoft YaHei", weight=BOLD)');
    expect(result.code).toContain("axes_1 = Axes(");
    expect(result.code).toContain("sin_curve = axes_1.plot(lambda x: np.sin(x), x_range=[-3, 3]");
    expect(result.code).toContain('MathTex(r"f(x) = \\sin(x)", substrings_to_isolate=[r"x", r"="]');
    expect(result.code).toContain("circle_1 = Circle(radius=0.8, color=\"#38BDF8\", fill_opacity=0.2, stroke_width=3, stroke_opacity=0.8)");
    expect(result.code).toContain("rect_1 = RoundedRectangle(corner_radius=0.2, width=1.8, height=1");
    expect(result.code).toContain("rect_1.next_to(circle_1, DOWN, buff=0.4)");
    expect(result.code).toContain("arrow_1 = Arrow(start=[-3, 1.5, 0], end=[-1.5, 0.5, 0]");

    // Per-action .animate(run_time=..., rate_func=...) syntax when actions differ
    expect(result.code).toContain("circle_1.animate(run_time=1.5, rate_func=linear).move_to([-4, 2, 0])");
    expect(result.code).toContain("rect_1.animate(run_time=0.8, rate_func=rush_into).shift(RIGHT * 0.5)");

    // Uniform step run_time merged on self.play
    expect(result.code).toContain("self.play(TransformMatchingTex(eq_1, eq_2), run_time=1.5)");
    expect(result.code).toContain('Circumscribe(arrow_1, color="#38BDF8", shape=Circle, buff=0.1)');
    expect(result.code).toContain("FadeOut(circle_1, shift=UP * 0.5)");
    expect(result.code).toContain("self.wait(1)");
    expect(result.code).not.toContain("self.wait(99)");

    // Lazy emission: SurroundingRectangle must be emitted AFTER TransformMatchingTex and RIGHT BEFORE Create(highlight_1)
    const morphIdx = result.code.indexOf("TransformMatchingTex(eq_1, eq_2)");
    const lazyDeclIdx = result.code.indexOf("highlight_1 = SurroundingRectangle(eq_2");
    const lazyPlayIdx = result.code.indexOf("Create(highlight_1)");
    expect(morphIdx).toBeGreaterThan(-1);
    expect(lazyDeclIdx).toBeGreaterThan(morphIdx);
    expect(lazyPlayIdx).toBeGreaterThan(lazyDeclIdx);

    // Deterministic output check
    expect(compileScene(doc).code).toBe(result.code);
  });

  it("omits numpy import when no expression uses numpy", () => {
    const doc = createBaseDoc({
      objects: [
        {
          id: "axes_1",
          name: "坐标系",
          varName: "axes_1",
          type: "axes",
          style: { color: "#94A3B8", opacity: 1 },
          props: {
            xRange: [-3, 3, 1],
            yRange: [-2, 4, 1],
            xLength: 7,
            yLength: 4,
            tips: true,
            includeNumbers: false,
          },
        },
        {
          id: "poly",
          name: "二次曲线",
          varName: "poly",
          type: "function_plot",
          style: { color: "#38BDF8", opacity: 1 },
          props: { axesId: "axes_1", expression: "x**2 - 1", strokeWidth: 4 },
        },
      ],
    });

    const result = compileScene(doc);
    expect(result.hasErrors).toBe(false);
    expect(result.requiresLatex).toBe(false);
    expect(result.code).not.toContain("import numpy as np");
    expect(result.code).toContain("axes_1.plot(lambda x: x ** 2 - 1");
  });

  it("topologically sorts dependent objects (function_plot before axes, next_to before target)", () => {
    const doc = createBaseDoc({
      objects: [
        // Deliberately placed BEFORE its target!
        {
          id: "plot_1",
          name: "曲线",
          varName: "plot_1",
          type: "function_plot",
          style: { color: "#38BDF8", opacity: 1 },
          props: { axesId: "axes_1", expression: "sin(x)", strokeWidth: 4 },
        },
        {
          id: "label_1",
          name: "说明",
          varName: "label_1",
          type: "text",
          placement: { mode: "next_to", targetId: "axes_1", direction: "UP", buff: 0.3 },
          style: { color: "#FFFFFF", opacity: 1 },
          props: { content: "y = sin(x)", fontSize: 28, weight: "NORMAL" },
        },
        {
          id: "axes_1",
          name: "坐标系",
          varName: "axes_1",
          type: "axes",
          style: { color: "#94A3B8", opacity: 1 },
          props: {
            xRange: [-3, 3, 1],
            yRange: [-2, 2, 1],
            xLength: 7,
            yLength: 4,
            tips: true,
            includeNumbers: false,
          },
        },
      ],
    });

    const result = compileScene(doc);
    expect(result.hasErrors).toBe(false);

    const axesPos = result.code.indexOf("axes_1 = Axes(");
    const plotPos = result.code.indexOf("plot_1 = axes_1.plot(");
    const labelPos = result.code.indexOf("label_1.next_to(axes_1");
    expect(axesPos).toBeGreaterThan(-1);
    expect(plotPos).toBeGreaterThan(axesPos);
    expect(labelPos).toBeGreaterThan(axesPos);
  });

  it("safely downgrades Axes includeNumbers when latexAvailable is false", () => {
    const doc = createBaseDoc({
      objects: [
        {
          id: "axes_1",
          name: "带数字坐标系",
          varName: "axes_1",
          type: "axes",
          style: { color: "#94A3B8", opacity: 1 },
          props: {
            xRange: [-3, 3, 1],
            yRange: [-2, 2, 1],
            xLength: 7,
            yLength: 4,
            tips: true,
            includeNumbers: true,
          },
        },
      ],
    });

    const withLatex = compileScene(doc, { latexAvailable: true });
    expect(withLatex.requiresLatex).toBe(true);
    expect(withLatex.code).toContain('"include_numbers": True');
    expect(withLatex.diagnostics).toHaveLength(0);

    const withoutLatex = compileScene(doc, { latexAvailable: false });
    expect(withoutLatex.hasErrors).toBe(false);
    expect(withoutLatex.requiresLatex).toBe(false);
    expect(withoutLatex.code).toContain('"include_numbers": False');
    expect(
      withoutLatex.diagnostics.some(
        (d) => d.severity === "warning" && d.code === "LATEX_FALLBACK_AXES_NUMBERS",
      ),
    ).toBe(true);
  });

  it("produces exact 1-based SourceMap entries and supports bidirectional line lookup", () => {
    const doc = createBaseDoc({
      objects: [
        {
          id: "c1",
          name: "圆 1",
          varName: "circle_1",
          type: "circle",
          placement: { mode: "coordinates", x: -2, y: 0 },
          style: { color: "#38BDF8", opacity: 1 },
          props: { radius: 1, fillOpacity: 0.2, strokeWidth: 4 },
        },
        {
          id: "r1",
          name: "矩形 1",
          varName: "rect_1",
          type: "rectangle",
          placement: { mode: "coordinates", x: 2, y: 0 },
          style: { color: "#83C167", opacity: 1 },
          props: { width: 2, height: 1.5, cornerRadius: 0, fillOpacity: 0.2, strokeWidth: 4 },
        },
      ],
      timeline: [
        {
          id: "step_parallel",
          kind: "play",
          actions: [
            {
              id: "act_c1",
              objectId: "c1",
              type: "create",
              runTime: 1.0,
              easing: "smooth",
              params: {},
            },
            {
              id: "act_r1",
              objectId: "r1",
              type: "create",
              runTime: 1.0,
              easing: "smooth",
              params: {},
            },
          ],
        },
        {
          id: "step_wait",
          kind: "wait",
          duration: 0.5,
        },
      ],
    });

    const result = compileScene(doc);
    const lines = result.code.split("\n");

    const settingsEntry = findLinesByNodeId(result.sourceMap, "settings", "settings");
    expect(settingsEntry).toBeDefined();
    expect(lines[settingsEntry!.startLine - 1]).toContain("self.camera.background_color");

    const c1Entry = findLinesByNodeId(result.sourceMap, "c1", "object");
    expect(c1Entry).toBeDefined();
    expect(lines[c1Entry!.startLine - 1]).toContain("circle_1 = Circle(");
    expect(lines[c1Entry!.endLine - 1]).toContain("circle_1.move_to([-2, 0, 0])");
    expect(findSourceNodeByLine(result.sourceMap, c1Entry!.startLine)?.id).toBe("c1");

    const r1Entry = findLinesByNodeId(result.sourceMap, "r1", "object");
    expect(r1Entry).toBeDefined();
    expect(lines[r1Entry!.startLine - 1]).toContain("rect_1 = Rectangle(");

    const stepEntry = findLinesByNodeId(result.sourceMap, "step_parallel", "step");
    const act1Entry = findLinesByNodeId(result.sourceMap, "act_c1", "action");
    const act2Entry = findLinesByNodeId(result.sourceMap, "act_r1", "action");
    expect(stepEntry).toBeDefined();
    expect(act1Entry).toBeDefined();
    expect(act2Entry).toBeDefined();
    expect(lines[act1Entry!.startLine - 1]).toContain("Create(circle_1)");
    expect(lines[act2Entry!.startLine - 1]).toContain("Create(rect_1)");

    // Action lookup is more specific than its enclosing step
    const hitAction = findSourceNodeByLine(result.sourceMap, act2Entry!.startLine);
    expect(hitAction?.kind).toBe("action");
    expect(hitAction?.id).toBe("act_r1");
    expect(hitAction?.stepId).toBe("step_parallel");

    // Step opening line maps back to the step
    const hitStep = findSourceNodeByLine(result.sourceMap, stepEntry!.startLine);
    expect(hitStep?.kind).toBe("step");
    expect(hitStep?.id).toBe("step_parallel");

    // Wait step maps accurately
    const waitEntry = findLinesByNodeId(result.sourceMap, "step_wait", "step");
    expect(waitEntry).toBeDefined();
    expect(lines[waitEntry!.startLine - 1]).toContain("self.wait(0.5)");
  });

  it("auto-links default references in createDefaultObject and createDefaultAction", () => {
    const axes = createDefaultObject("axes", []);
    const plot = createDefaultObject("function_plot", [axes]);
    expect(plot.type).toBe("function_plot");
    if (plot.type === "function_plot") {
      expect(plot.props.axesId).toBe(axes.id);
    }

    const tex1 = createDefaultObject("math_tex", [axes, plot]);
    const tex2 = createDefaultObject("math_tex", [axes, plot, tex1]);
    const hl = createDefaultObject("surrounding_rectangle", [axes, plot, tex1, tex2]);
    expect(hl.type).toBe("surrounding_rectangle");
    if (hl.type === "surrounding_rectangle") {
      expect(hl.props.targetId).toBe(tex2.id);
    }

    const morph = createDefaultAction("transform_matching_tex", tex1.id, [
      axes,
      plot,
      tex1,
      tex2,
    ]);
    expect(morph.params.toObjectId).toBe(tex2.id);
  });
});
