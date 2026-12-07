import { z } from "zod";
import type { Language, ParseSceneResult, SceneDocument } from "./types";

export const objectTypeSchema = z.enum([
  "math_tex",
  "text",
  "axes",
  "function_plot",
  "circle",
  "rectangle",
  "arrow",
  "surrounding_rectangle",
  "dot",
  "line",
  "brace",
  "number_line",
  "value_tracker",
  "area",
]);

export const animationTypeSchema = z.enum([
  "write",
  "create",
  "fade_in",
  "transform_matching_tex",
  "indicate",
  "circumscribe",
  "move_to",
  "shift",
  "fade_out",
  "grow_from_center",
  "scale",
  "set_color",
  "set_value",
]);

export const direction2DSchema = z.enum(["UP", "DOWN", "LEFT", "RIGHT"]);

export const edge2DSchema = z.enum([
  "UP",
  "DOWN",
  "LEFT",
  "RIGHT",
  "UL",
  "UR",
  "DL",
  "DR",
]);

export const easingTypeSchema = z.enum([
  "smooth",
  "linear",
  "rush_into",
  "rush_from",
  "there_and_back",
]);

export const renderQualitySchema = z.enum(["draft", "preview", "hd720", "hd1080"]);

export const aspectRatioSchema = z.enum(["16:9", "9:16", "1:1"]);

export const hexColorSchema = z
  .string()
  .regex(
    /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/,
    "颜色必须是有效的十六进制格式（例如 #38BDF8）",
  );

export const placementSpecSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("coordinates"),
    x: z.number().finite(),
    y: z.number().finite(),
  }),
  z.object({
    mode: z.literal("edge"),
    edge: edge2DSchema,
    buff: z.number().finite().min(0).max(5),
  }),
  z.object({
    mode: z.literal("next_to"),
    targetId: z.string(),
    direction: direction2DSchema,
    buff: z.number().finite().min(0).max(5),
  }),
]);

export const objectStyleSchema = z.object({
  color: hexColorSchema,
  opacity: z.number().finite().min(0).max(1),
});

export const mathTexPropsSchema = z.object({
  latex: z.string(),
  fontSize: z.number().finite().min(8).max(200),
  substringsToIsolate: z.array(z.string()),
});

export const textPropsSchema = z.object({
  content: z.string(),
  fontSize: z.number().finite().min(8).max(200),
  font: z.string().optional(),
  weight: z.enum(["NORMAL", "BOLD"]),
});

export const range3Schema = z.tuple([
  z.number().finite(),
  z.number().finite(),
  z.number().finite().positive("步长必须大于 0"),
]);

export const range2Schema = z.tuple([z.number().finite(), z.number().finite()]);

export const vec2Schema = z.tuple([z.number().finite(), z.number().finite()]);

export const axesPropsSchema = z.object({
  xRange: range3Schema,
  yRange: range3Schema,
  xLength: z.number().finite().positive("X 轴长度必须大于 0").max(20),
  yLength: z.number().finite().positive("Y 轴长度必须大于 0").max(12),
  tips: z.boolean(),
  includeNumbers: z.boolean(),
});

export const functionPlotPropsSchema = z.object({
  axesId: z.string(),
  expression: z.string(),
  xRange: range2Schema.optional(),
  strokeWidth: z.number().finite().min(0.5).max(20),
});

export const circlePropsSchema = z.object({
  radius: z.number().finite().positive("半径必须大于 0").max(10),
  fillOpacity: z.number().finite().min(0).max(1),
  strokeWidth: z.number().finite().min(0).max(20),
});

export const rectanglePropsSchema = z.object({
  width: z.number().finite().positive("宽度必须大于 0").max(20),
  height: z.number().finite().positive("高度必须大于 0").max(12),
  cornerRadius: z.number().finite().min(0).max(5),
  fillOpacity: z.number().finite().min(0).max(1),
  strokeWidth: z.number().finite().min(0).max(20),
});

export const arrowPropsSchema = z.object({
  start: vec2Schema,
  end: vec2Schema,
  buff: z.number().finite().min(0).max(5),
  strokeWidth: z.number().finite().min(0.5).max(20),
});

export const surroundingRectanglePropsSchema = z.object({
  targetId: z.string(),
  buff: z.number().finite().min(0).max(3),
  cornerRadius: z.number().finite().min(0).max(3),
  strokeWidth: z.number().finite().min(0.5).max(20),
  fillOpacity: z.number().finite().min(0).max(1),
});

export const dotPropsSchema = z.object({
  radius: z.number().finite().positive("点半径必须大于 0").max(2),
  fillOpacity: z.number().finite().min(0).max(1),
  axesId: z.string().optional(),
  dataCoords: vec2Schema.optional(),
  functionPlotId: z.string().optional(),
  trackerId: z.string().optional(),
});

export const linePropsSchema = z.object({
  start: vec2Schema,
  end: vec2Schema,
  dashed: z.boolean(),
  dashLength: z.number().finite().positive("虚线长度必须大于 0").max(2),
  strokeWidth: z.number().finite().min(0.5).max(20),
  mode: z.enum(["points", "tangent"]).optional(),
  axesId: z.string().optional(),
  functionPlotId: z.string().optional(),
  trackerId: z.string().optional(),
  tangentLength: z.number().finite().positive("切线长度必须大于 0").max(16).optional(),
});

export const bracePropsSchema = z.object({
  targetId: z.string(),
  direction: direction2DSchema,
  label: z.string(),
  labelIsLatex: z.boolean(),
  buff: z.number().finite().min(0).max(3),
});

export const numberLinePropsSchema = z.object({
  xRange: range3Schema,
  length: z.number().finite().positive("数轴长度必须大于 0").max(20),
  includeNumbers: z.boolean(),
  includeTip: z.boolean(),
  rotation: z.number().finite().min(-360).max(360),
});

export const valueTrackerPropsSchema = z.object({
  initialValue: z.number().finite(),
  min: z.number().finite(),
  max: z.number().finite(),
  step: z.number().finite().positive("步长必须大于 0"),
});

export const areaPropsSchema = z.object({
  axesId: z.string(),
  functionPlotId: z.string(),
  xMin: z.number().finite(),
  xMax: z.number().finite(),
  trackerId: z.string().optional(),
  opacity: z.number().finite().min(0).max(1),
});

const baseObjectFields = {
  id: z.string().min(1, "对象 ID 不能为空"),
  name: z.string().min(1, "对象名称不能为空"),
  varName: z.string().min(1, "变量名不能为空"),
  placement: placementSpecSchema.optional(),
  style: objectStyleSchema,
};

export const mathTexObjectSchema = z.object({
  ...baseObjectFields,
  type: z.literal("math_tex"),
  props: mathTexPropsSchema,
});

export const textObjectSchema = z.object({
  ...baseObjectFields,
  type: z.literal("text"),
  props: textPropsSchema,
});

export const axesObjectSchema = z.object({
  ...baseObjectFields,
  type: z.literal("axes"),
  props: axesPropsSchema,
});

export const functionPlotObjectSchema = z.object({
  ...baseObjectFields,
  type: z.literal("function_plot"),
  props: functionPlotPropsSchema,
});

export const circleObjectSchema = z.object({
  ...baseObjectFields,
  type: z.literal("circle"),
  props: circlePropsSchema,
});

export const rectangleObjectSchema = z.object({
  ...baseObjectFields,
  type: z.literal("rectangle"),
  props: rectanglePropsSchema,
});

export const arrowObjectSchema = z.object({
  ...baseObjectFields,
  type: z.literal("arrow"),
  props: arrowPropsSchema,
});

export const surroundingRectangleObjectSchema = z.object({
  ...baseObjectFields,
  type: z.literal("surrounding_rectangle"),
  props: surroundingRectanglePropsSchema,
});

export const dotObjectSchema = z.object({
  ...baseObjectFields,
  type: z.literal("dot"),
  props: dotPropsSchema,
});

export const lineObjectSchema = z.object({
  ...baseObjectFields,
  type: z.literal("line"),
  props: linePropsSchema,
});

export const braceObjectSchema = z.object({
  ...baseObjectFields,
  type: z.literal("brace"),
  props: bracePropsSchema,
});

export const numberLineObjectSchema = z.object({
  ...baseObjectFields,
  type: z.literal("number_line"),
  props: numberLinePropsSchema,
});

export const valueTrackerObjectSchema = z.object({
  ...baseObjectFields,
  type: z.literal("value_tracker"),
  props: valueTrackerPropsSchema,
});

export const areaObjectSchema = z.object({
  ...baseObjectFields,
  type: z.literal("area"),
  props: areaPropsSchema,
});

export const sceneObjectSchema = z.discriminatedUnion("type", [
  mathTexObjectSchema,
  textObjectSchema,
  axesObjectSchema,
  functionPlotObjectSchema,
  circleObjectSchema,
  rectangleObjectSchema,
  arrowObjectSchema,
  surroundingRectangleObjectSchema,
  dotObjectSchema,
  lineObjectSchema,
  braceObjectSchema,
  numberLineObjectSchema,
  valueTrackerObjectSchema,
  areaObjectSchema,
]);

export const timelineActionSchema = z.object({
  id: z.string().min(1, "动画 ID 不能为空"),
  objectId: z.string().min(1, "目标对象 ID 不能为空"),
  type: animationTypeSchema,
  runTime: z.number().finite().positive("动画时长必须大于 0").max(30),
  easing: easingTypeSchema,
  params: z.record(z.string(), z.unknown()),
});

export const playStepSchema = z.object({
  id: z.string().min(1, "步骤 ID 不能为空"),
  kind: z.literal("play"),
  label: z.string().optional(),
  disabled: z.boolean().optional(),
  actions: z.array(timelineActionSchema),
});

export const waitStepSchema = z.object({
  id: z.string().min(1, "步骤 ID 不能为空"),
  kind: z.literal("wait"),
  label: z.string().optional(),
  disabled: z.boolean().optional(),
  duration: z.number().finite().positive("停顿时长必须大于 0").max(60),
});

export const timelineStepSchema = z.discriminatedUnion("kind", [
  playStepSchema,
  waitStepSchema,
]);

export const sceneMetaSchema = z.object({
  id: z.string().min(1, "场景 ID 不能为空"),
  title: z.string().min(1, "场景标题不能为空"),
  description: z.string().optional(),
});

export const sceneSettingsSchema = z.object({
  sceneClassName: z
    .string()
    .min(1, "场景类名不能为空")
    .regex(
      /^[A-Za-z_][A-Za-z0-9_]*$/,
      "场景类名必须是合法的 Python 标识符（如 MyScene）",
    ),
  backgroundColor: hexColorSchema,
  aspectRatio: aspectRatioSchema,
  defaultFont: z.string().optional(),
});

export const sceneDocumentSchema = z.object({
  schemaVersion: z.literal("1.0"),
  meta: sceneMetaSchema,
  settings: sceneSettingsSchema,
  objects: z.array(sceneObjectSchema),
  timeline: z.array(timelineStepSchema),
});

export function parseSceneDocument(
  input: unknown,
  lang: Language = "zh",
): ParseSceneResult {
  let raw: unknown = input;
  if (typeof input === "string") {
    try {
      raw = JSON.parse(input);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const zhErr = `JSON 解析失败：${msg}`;
      const enErr = `Failed to parse JSON: ${msg}`;
      return {
        ok: false,
        error: lang === "en" ? enErr : zhErr,
        errorEn: enErr,
        issues: [{ path: "$", message: msg }],
      };
    }
  }

  const parsed = sceneDocumentSchema.safeParse(raw);
  if (parsed.success) {
    return {
      ok: true,
      data: parsed.data as SceneDocument,
    };
  }

  const issues = parsed.error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.map(String).join(".") : "$",
    message: issue.message,
  }));

  const first = issues[0];
  const zhSummary = first
    ? `场景数据校验失败（${first.path}）：${first.message}`
    : "场景数据校验失败";
  const enSummary = first
    ? `Scene validation failed at "${first.path}": ${first.message}`
    : "Scene validation failed";

  return {
    ok: false,
    error: lang === "en" ? enSummary : zhSummary,
    errorEn: enSummary,
    issues,
  };
}
