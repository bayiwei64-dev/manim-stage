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
  description: "一维带刻度数轴，适合区间不等式、绝对值与实数分布教学",
  category: "graph",
  icon: "Ruler",
  requiresLatex: (props) => Boolean(props.includeNumbers),
  supportsPlacement: true,
  emitTiming: "top",
  defaultNamePrefix: "数轴",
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
      labels: ["最小值", "最大值", "步长"],
      step: 0.5,
    },
    {
      key: "length",
      type: "slider",
      label: "数轴屏幕长度",
      min: 2,
      max: 13,
      step: 0.5,
    },
    {
      key: "includeTip",
      type: "boolean",
      label: "显示正方向箭头",
    },
    {
      key: "includeNumbers",
      type: "boolean",
      label: "显示刻度数字（需 LaTeX）",
      description: "无 LaTeX 环境下编译时会自动安全降级关闭刻度数字",
    },
    {
      key: "rotation",
      type: "slider",
      label: "旋转角度",
      description: "0° 为水平数轴，90° 为竖直数轴",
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
