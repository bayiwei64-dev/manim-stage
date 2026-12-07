import { pyNumber, pyString, pyVec3 } from "../../codegen/pyFormat";
import { arrowPropsSchema } from "../../ir/schema";
import type { ArrowProps } from "../../ir/types";
import type { ObjectDescriptor } from "../types";

export const arrowDescriptor: ObjectDescriptor<"arrow", ArrowProps> = {
  type: "arrow",
  displayName: "指向箭头",
  displayNameEn: "Arrow",
  description: "由起点指向终点的矢量箭头，用于指示、标注和流程连接",
  descriptionEn: "Vector arrow from start to end for pointers, vectors, and flows",
  category: "annotation",
  icon: "ArrowUpRight",
  requiresLatex: false,
  supportsPlacement: false,
  emitTiming: "top",
  defaultNamePrefix: "箭头",
  defaultNamePrefixEn: "Arrow",
  defaultVarPrefix: "arrow",
  defaultColor: "#FACC15",
  defaultEntranceAnimation: "create",
  propsSchema: arrowPropsSchema,
  defaultProps: {
    start: [-0.7, 0],
    end: [0.7, 0],
    buff: 0.1,
    strokeWidth: 4,
  },
  inspectorFields: [
    {
      key: "start",
      type: "vec2",
      label: "起点坐标 (x, y)",
      labelEn: "Start (x, y)",
      labels: ["X", "Y"],
      labelsEn: ["X", "Y"],
      min: -6.5,
      max: 6.5,
      step: 0.1,
    },
    {
      key: "end",
      type: "vec2",
      label: "终点坐标 (x, y)",
      labelEn: "End (x, y)",
      labels: ["X", "Y"],
      labelsEn: ["X", "Y"],
      min: -6.5,
      max: 6.5,
      step: 0.1,
    },
    {
      key: "buff",
      type: "slider",
      label: "两端留白 (buff)",
      labelEn: "End Padding (buff)",
      min: 0,
      max: 1,
      step: 0.05,
    },
    {
      key: "strokeWidth",
      type: "slider",
      label: "箭杆粗细",
      labelEn: "Stroke Width",
      min: 1,
      max: 12,
      step: 0.5,
    },
  ],
  getDependencies: () => [],
  emitConstruction: (obj, ctx) => {
    const [sx, sy] = obj.props.start;
    const [ex, ey] = obj.props.end;

    const args: string[] = [
      `start=${pyVec3(sx, sy)}`,
      `end=${pyVec3(ex, ey)}`,
      `buff=${pyNumber(obj.props.buff)}`,
      `color=${pyString(obj.style.color)}`,
      `stroke_width=${pyNumber(obj.props.strokeWidth)}`,
    ];

    const lines: string[] = [`${ctx.varName} = Arrow(${args.join(", ")})`];

    if (obj.style.opacity < 1) {
      lines.push(`${ctx.varName}.set_opacity(${pyNumber(obj.style.opacity)})`);
    }

    return lines;
  },
};
