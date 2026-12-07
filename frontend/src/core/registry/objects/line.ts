import { pyBool, pyNumber, pyString, pyVec3 } from "../../codegen/pyFormat";
import { linePropsSchema } from "../../ir/schema";
import type { LineProps } from "../../ir/types";
import type { ObjectDescriptor } from "../types";

export const lineDescriptor: ObjectDescriptor<"line", LineProps> = {
  type: "line",
  displayName: "线段 / 动态切线",
  displayNameEn: "Line / Tangent",
  description:
    "连接任意两点的实线或虚线，也可切换为「动态切线模式」随 ValueTracker 在函数曲线上精准滑动",
  descriptionEn:
    "Solid or dashed segment between two points, or a live screen-space tangent line driven by a ValueTracker",
  category: "geometry",
  icon: "Minus",
  requiresLatex: false,
  supportsPlacement: false,
  emitTiming: "top",
  defaultNamePrefix: "线段",
  defaultNamePrefixEn: "Line",
  defaultVarPrefix: "line",
  defaultColor: "#38BDF8",
  defaultEntranceAnimation: "create",
  propsSchema: linePropsSchema,
  defaultProps: {
    start: [-2, 0],
    end: [2, 0],
    dashed: false,
    dashLength: 0.15,
    strokeWidth: 4,
    mode: "points",
    axesId: "",
    functionPlotId: "",
    trackerId: "",
    tangentLength: 2.6,
  },
  inspectorFields: [
    {
      key: "mode",
      type: "select",
      label: "线条模式",
      labelEn: "Line Mode",
      options: [
        { value: "points", label: "两点连线", labelEn: "Two Points" },
        { value: "tangent", label: "曲线动态切线 (always_redraw)", labelEn: "Dynamic Curve Tangent" },
      ],
    },
    {
      key: "start",
      type: "vec2",
      label: "起点坐标 (x, y)",
      labelEn: "Start (x, y)",
      labels: ["X", "Y"],
      labelsEn: ["X", "Y"],
      min: -7,
      max: 7,
      step: 0.1,
    },
    {
      key: "end",
      type: "vec2",
      label: "终点坐标 (x, y)",
      labelEn: "End (x, y)",
      labels: ["X", "Y"],
      labelsEn: ["X", "Y"],
      min: -7,
      max: 7,
      step: 0.1,
    },
    {
      key: "axesId",
      type: "objectRef",
      label: "切线所属坐标系",
      labelEn: "Tangent Axes",
      description: "仅在「曲线动态切线」模式下生效",
      descriptionEn: "Used in Dynamic Curve Tangent mode",
      allowedTypes: ["axes"],
      allowEmpty: true,
    },
    {
      key: "functionPlotId",
      type: "objectRef",
      label: "切线目标曲线",
      labelEn: "Tangent Curve",
      description: "选择需要计算屏幕空间切线的函数曲线",
      descriptionEn: "Select the curve for screen-space central-difference tangent",
      allowedTypes: ["function_plot"],
      allowEmpty: true,
    },
    {
      key: "trackerId",
      type: "objectRef",
      label: "切点联动追踪器",
      labelEn: "Tangent ValueTracker",
      description: "驱动切点横坐标 x = t.get_value() 实时移动",
      descriptionEn: "Drives the tangent point x = t.get_value() smoothly",
      allowedTypes: ["value_tracker"],
      allowEmpty: true,
    },
    {
      key: "tangentLength",
      type: "slider",
      label: "切线显示长度",
      labelEn: "Tangent Length",
      min: 0.8,
      max: 8,
      step: 0.2,
    },
    {
      key: "dashed",
      type: "boolean",
      label: "虚线样式 (DashedLine)",
      labelEn: "Dashed Style",
      description: "开启后用于绘制切线、对称轴、垂线等辅助虚线",
      descriptionEn: "Use DashedLine for tangents, asymptotes, and guidelines",
    },
    {
      key: "dashLength",
      type: "slider",
      label: "虚线段长",
      labelEn: "Dash Length",
      min: 0.04,
      max: 0.6,
      step: 0.02,
    },
    {
      key: "strokeWidth",
      type: "slider",
      label: "线条粗细",
      labelEn: "Stroke Width",
      min: 1,
      max: 14,
      step: 0.5,
    },
  ],
  getDependencies: (obj) => {
    if (obj.props.mode !== "tangent") {
      return [];
    }
    const deps: string[] = [];
    if (obj.props.axesId?.trim()) deps.push(obj.props.axesId.trim());
    if (obj.props.functionPlotId?.trim()) deps.push(obj.props.functionPlotId.trim());
    if (obj.props.trackerId?.trim()) deps.push(obj.props.trackerId.trim());
    return Array.from(new Set(deps));
  },
  emitConstruction: (obj, ctx) => {
    if (obj.props.mode === "tangent") {
      const axesId = obj.props.axesId?.trim();
      const plotId = obj.props.functionPlotId?.trim();
      const trackerId = obj.props.trackerId?.trim();

      const axesObj = axesId ? ctx.resolveObject(axesId) : undefined;
      const axesVar = axesId ? ctx.resolveVarName(axesId) : undefined;
      const plotObj = plotId ? ctx.resolveObject(plotId) : undefined;
      const plotVar = plotId ? ctx.resolveVarName(plotId) : undefined;
      const trackerObj = trackerId ? ctx.resolveObject(trackerId) : undefined;
      const trackerVar = trackerId ? ctx.resolveVarName(trackerId) : undefined;

      if (
        !axesVar ||
        !axesObj ||
        axesObj.type !== "axes" ||
        !plotVar ||
        !plotObj ||
        plotObj.type !== "function_plot" ||
        !trackerVar ||
        !trackerObj ||
        trackerObj.type !== "value_tracker"
      ) {
        return [
          `${ctx.varName} = VMobject()  # Tangent mode requires valid Axes, Function Plot, and ValueTracker`,
        ];
      }

      ctx.markUsesNumpy();
      ctx.markNeedsTangentHelper();

      const tangentLen =
        typeof obj.props.tangentLength === "number" &&
        Number.isFinite(obj.props.tangentLength) &&
        obj.props.tangentLength > 0
          ? obj.props.tangentLength
          : 2.6;

      const helperArgs: string[] = [
        axesVar,
        plotVar,
        `${trackerVar}.get_value()`,
        `length=${pyNumber(tangentLen)}`,
        `dashed=${pyBool(obj.props.dashed)}`,
      ];

      if (obj.props.dashed) {
        helperArgs.push(`dash_length=${pyNumber(obj.props.dashLength)}`);
      }

      helperArgs.push(
        `color=${pyString(obj.style.color)}`,
        `stroke_width=${pyNumber(obj.props.strokeWidth)}`,
      );

      if (obj.style.opacity < 1) {
        helperArgs.push(`stroke_opacity=${pyNumber(obj.style.opacity)}`);
      }

      return [
        `${ctx.varName} = always_redraw(lambda: _build_tangent_line(${helperArgs.join(", ")}))`,
      ];
    }

    const [sx, sy] = obj.props.start;
    const [ex, ey] = obj.props.end;

    const ctor = obj.props.dashed ? "DashedLine" : "Line";
    const args: string[] = [
      `start=${pyVec3(sx, sy)}`,
      `end=${pyVec3(ex, ey)}`,
    ];

    if (obj.props.dashed) {
      args.push(`dash_length=${pyNumber(obj.props.dashLength)}`);
    }

    args.push(
      `color=${pyString(obj.style.color)}`,
      `stroke_width=${pyNumber(obj.props.strokeWidth)}`,
    );

    const lines: string[] = [`${ctx.varName} = ${ctor}(${args.join(", ")})`];

    if (obj.style.opacity < 1) {
      lines.push(`${ctx.varName}.set_opacity(${pyNumber(obj.style.opacity)})`);
    }

    return lines;
  },
};
