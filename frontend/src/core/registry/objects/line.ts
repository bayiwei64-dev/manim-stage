import { pyNumber, pyString, pyVec3 } from "../../codegen/pyFormat";
import { linePropsSchema } from "../../ir/schema";
import type { LineProps } from "../../ir/types";
import type { ObjectDescriptor } from "../types";

export const lineDescriptor: ObjectDescriptor<"line", LineProps> = {
  type: "line",
  displayName: "线段 / 辅助线",
  description: "连接任意两点的实线或虚线，适合切线、几何辅助线与区间线段高亮",
  category: "geometry",
  icon: "Minus",
  requiresLatex: false,
  supportsPlacement: false,
  emitTiming: "top",
  defaultNamePrefix: "线段",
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
  },
  inspectorFields: [
    {
      key: "start",
      type: "vec2",
      label: "起点坐标 (x, y)",
      labels: ["X", "Y"],
      min: -7,
      max: 7,
      step: 0.1,
    },
    {
      key: "end",
      type: "vec2",
      label: "终点坐标 (x, y)",
      labels: ["X", "Y"],
      min: -7,
      max: 7,
      step: 0.1,
    },
    {
      key: "dashed",
      type: "boolean",
      label: "虚线样式 (DashedLine)",
      description: "开启后用于绘制切线、对称轴、垂线等辅助虚线",
    },
    {
      key: "dashLength",
      type: "slider",
      label: "虚线段长",
      min: 0.04,
      max: 0.6,
      step: 0.02,
    },
    {
      key: "strokeWidth",
      type: "slider",
      label: "线条粗细",
      min: 1,
      max: 14,
      step: 0.5,
    },
  ],
  getDependencies: () => [],
  emitConstruction: (obj, ctx) => {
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
