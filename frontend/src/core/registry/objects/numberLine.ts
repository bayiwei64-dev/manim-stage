import {
  emitPlacementSuffix,
  pyBool,
  pyNumber,
  pyString,
} from "../../codegen/pyFormat";
import { numberLinePropsSchema } from "../../ir/schema";
import type { NumberLineProps } from "../../ir/types";
import type { ObjectDescriptor } from "../types";

export const numberLineDescriptor: ObjectDescriptor<
  "number_line",
  NumberLineProps
> = {
  type: "number_line",
  displayName: "数轴",
  displayNameEn: "Number Line",
  description: "一维带刻度数轴，适合区间不等式、绝对值与实数分布教学",
  descriptionEn: "1D tick-marked number line for intervals, inequalities, and real lines",
  category: "graph",
  icon: "Ruler",
  requiresLatex: (props) => Boolean(props.includeNumbers),
  supportsPlacement: true,
  emitTiming: "top",
  defaultNamePrefix: "数轴",
  defaultNamePrefixEn: "Number Line",
  defaultVarPrefix: "number_line",
  defaultColor: "#94A3B8",
  defaultPlacement: { mode: "coordinates", x: 0, y: 0 },
  defaultEntranceAnimation: "create",
  propsSchema: numberLinePropsSchema,
  defaultProps: {
    xRange: [-5, 5, 1],
    length: 10,
    includeNumbers: false,
    includeTip: true,
    rotation: 0,
  },
  inspectorFields: [
    {
      key: "xRange",
      type: "range3",
      label: "数值范围 [最小, 最大, 步长]",
      labelEn: "Range [min, max, step]",
      labels: ["最小值", "最大值", "步长"],
      labelsEn: ["Min", "Max", "Step"],
      step: 0.5,
    },
    {
      key: "length",
      type: "slider",
      label: "数轴屏幕长度",
      labelEn: "Length",
      min: 2,
      max: 13,
      step: 0.5,
    },
    {
      key: "includeTip",
      type: "boolean",
      label: "显示正方向箭头",
      labelEn: "Show Arrow Tip",
    },
    {
      key: "includeNumbers",
      type: "boolean",
      label: "显示刻度数字（需 LaTeX）",
      labelEn: "Include Tick Numbers (LaTeX)",
      description: "无 LaTeX 环境下编译时会自动安全降级关闭刻度数字",
      descriptionEn: "Automatically falls back to False when LaTeX is unavailable",
    },
    {
      key: "rotation",
      type: "slider",
      label: "旋转角度",
      labelEn: "Rotation Angle",
      description: "0° 为水平数轴，90° 为竖直数轴",
      descriptionEn: "0° is horizontal, 90° is vertical",
      min: -180,
      max: 180,
      step: 15,
      unit: "°",
    },
  ],
  getDependencies: (obj) =>
    obj.placement?.mode === "next_to" && obj.placement.targetId
      ? [obj.placement.targetId]
      : [],
  emitConstruction: (obj, ctx) => {
    const [xMin, xMax, xStep] = obj.props.xRange;

    let effectiveIncludeNumbers = obj.props.includeNumbers;
    if (obj.props.includeNumbers && !ctx.latexAvailable) {
      effectiveIncludeNumbers = false;
      ctx.addDiagnostic({
        severity: "warning",
        code: "LATEX_FALLBACK_NUMBER_LINE_NUMBERS",
        nodeId: obj.id,
        message: `数轴「${obj.name}」开启了刻度数字，但当前环境未检测到 LaTeX，已自动降级关闭刻度数字。`,
        messageEn: `NumberLine "${obj.name}" enabled tick numbers, but LaTeX is unavailable — automatically downgraded include_numbers to False.`,
      });
    }

    const args: string[] = [
      `x_range=[${pyNumber(xMin)}, ${pyNumber(xMax)}, ${pyNumber(xStep)}]`,
      `length=${pyNumber(obj.props.length)}`,
      `include_numbers=${pyBool(effectiveIncludeNumbers)}`,
      `include_tip=${pyBool(obj.props.includeTip)}`,
      `color=${pyString(obj.style.color)}`,
    ];

    if (obj.props.rotation !== 0) {
      args.push(`rotation=${pyNumber(obj.props.rotation)} * DEGREES`);
    }

    const lines: string[] = [`${ctx.varName} = NumberLine(${args.join(", ")})`];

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
