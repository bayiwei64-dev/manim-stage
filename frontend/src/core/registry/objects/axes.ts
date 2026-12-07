import {
  emitPlacementSuffix,
  pyBool,
  pyNumber,
  pyString,
} from "../../codegen/pyFormat";
import { axesPropsSchema } from "../../ir/schema";
import type { AxesProps } from "../../ir/types";
import type { ObjectDescriptor } from "../types";

export const axesDescriptor: ObjectDescriptor<"axes", AxesProps> = {
  type: "axes",
  displayName: "二维坐标系",
  displayNameEn: "2D Axes",
  description: "可自定义坐标范围与刻度的 2D 笛卡尔坐标系，可挂载函数曲线、面积与动点",
  descriptionEn: "Customizable 2D Cartesian axes for plots, areas, dots, and tangents",
  category: "graph",
  icon: "Grid3x3",
  requiresLatex: (props) => Boolean(props.includeNumbers),
  supportsPlacement: true,
  emitTiming: "top",
  defaultNamePrefix: "坐标系",
  defaultNamePrefixEn: "Axes",
  defaultVarPrefix: "axes",
  defaultColor: "#94A3B8",
  defaultPlacement: { mode: "coordinates", x: 0, y: -0.3 },
  defaultEntranceAnimation: "create",
  propsSchema: axesPropsSchema,
  defaultProps: {
    xRange: [-4, 4, 1],
    yRange: [-2, 2, 1],
    xLength: 8,
    yLength: 4.5,
    tips: true,
    includeNumbers: false,
  },
  inspectorFields: [
    {
      key: "xRange",
      type: "range3",
      label: "X 轴范围 [最小, 最大, 步长]",
      labelEn: "X Range [min, max, step]",
      labels: ["最小值", "最大值", "步长"],
      labelsEn: ["Min", "Max", "Step"],
      step: 0.5,
    },
    {
      key: "yRange",
      type: "range3",
      label: "Y 轴范围 [最小, 最大, 步长]",
      labelEn: "Y Range [min, max, step]",
      labels: ["最小值", "最大值", "步长"],
      labelsEn: ["Min", "Max", "Step"],
      step: 0.5,
    },
    {
      key: "xLength",
      type: "slider",
      label: "X 轴屏幕宽度",
      labelEn: "X Axis Length",
      min: 2,
      max: 12,
      step: 0.5,
    },
    {
      key: "yLength",
      type: "slider",
      label: "Y 轴屏幕高度",
      labelEn: "Y Axis Length",
      min: 2,
      max: 7,
      step: 0.5,
    },
    {
      key: "tips",
      type: "boolean",
      label: "显示坐标轴箭头",
      labelEn: "Show Axis Tips",
    },
    {
      key: "includeNumbers",
      type: "boolean",
      label: "显示刻度数字（需 LaTeX）",
      labelEn: "Include Tick Numbers (LaTeX)",
      description: "无 LaTeX 环境下编译时会自动安全降级为关闭刻度数字",
      descriptionEn: "Automatically falls back to False when LaTeX is unavailable",
    },
  ],
  getDependencies: (obj) =>
    obj.placement?.mode === "next_to" && obj.placement.targetId
      ? [obj.placement.targetId]
      : [],
  emitConstruction: (obj, ctx) => {
    const [xMin, xMax, xStep] = obj.props.xRange;
    const [yMin, yMax, yStep] = obj.props.yRange;

    let effectiveIncludeNumbers = obj.props.includeNumbers;
    if (obj.props.includeNumbers && !ctx.latexAvailable) {
      effectiveIncludeNumbers = false;
      ctx.addDiagnostic({
        severity: "warning",
        code: "LATEX_FALLBACK_AXES_NUMBERS",
        nodeId: obj.id,
        message: `坐标系「${obj.name}」开启了刻度数字，但当前环境未检测到 LaTeX，已自动降级关闭刻度数字以确保基础模式正常渲染。`,
        messageEn: `Axes "${obj.name}" enabled tick numbers, but LaTeX is unavailable — automatically downgraded include_numbers to False for basic mode.`,
      });
    }

    const axisConfigEntries: string[] = [
      `"color": ${pyString(obj.style.color)}`,
      `"include_numbers": ${pyBool(effectiveIncludeNumbers)}`,
    ];

    const lines: string[] = [
      `${ctx.varName} = Axes(`,
      `    x_range=[${pyNumber(xMin)}, ${pyNumber(xMax)}, ${pyNumber(xStep)}],`,
      `    y_range=[${pyNumber(yMin)}, ${pyNumber(yMax)}, ${pyNumber(yStep)}],`,
      `    x_length=${pyNumber(obj.props.xLength)},`,
      `    y_length=${pyNumber(obj.props.yLength)},`,
      `    tips=${pyBool(obj.props.tips)},`,
      `    axis_config={${axisConfigEntries.join(", ")}},`,
      `)`,
    ];

    if (obj.style.opacity < 1) {
      lines.push(`${ctx.varName}.set_opacity(${pyNumber(obj.style.opacity)})`);
    }

    const placement = emitPlacementSuffix(obj.placement, ctx.resolveVarName);
    if (placement) {
      lines.push(`${ctx.varName}${placement}`);
    }

    return lines;
  },
};
