import { emitPlacementSuffix, pyNumber, pyString } from "../../codegen/pyFormat";
import { dotPropsSchema } from "../../ir/schema";
import type { DotProps } from "../../ir/types";
import type { ObjectDescriptor } from "../types";

export const dotDescriptor: ObjectDescriptor<"dot", DotProps> = {
  type: "dot",
  displayName: "标记点",
  description: "标注关键坐标点、函数切点或区间端点，可绑定坐标系数据坐标 axes.c2p(x, y)",
  category: "geometry",
  icon: "CircleDot",
  requiresLatex: false,
  supportsPlacement: true,
  emitTiming: "top",
  defaultNamePrefix: "标记点",
  defaultVarPrefix: "dot",
  defaultColor: "#FACC15",
  defaultPlacement: { mode: "coordinates", x: 0, y: 0 },
  defaultEntranceAnimation: "grow_from_center",
  propsSchema: dotPropsSchema,
  defaultProps: {
    radius: 0.12,
    fillOpacity: 1,
    axesId: "",
    dataCoords: [0, 0],
  },
  inspectorFields: [
    {
      key: "radius",
      type: "slider",
      label: "点半径",
      min: 0.04,
      max: 0.5,
      step: 0.02,
    },
    {
      key: "fillOpacity",
      type: "slider",
      label: "填充透明度",
      min: 0,
      max: 1,
      step: 0.05,
    },
    {
      key: "axesId",
      type: "objectRef",
      label: "绑定坐标系（可选）",
      description: "绑定坐标系后将通过 axes.c2p(x, y) 按数据坐标精确定位，留空则使用自由世界坐标",
      allowedTypes: ["axes"],
      allowEmpty: true,
    },
    {
      key: "dataCoords",
      type: "vec2",
      label: "数据坐标 (x, y)",
      description: "仅在绑定坐标系时生效，对应函数坐标系中的数据点位置",
      labels: ["数据 X", "数据 Y"],
      min: -20,
      max: 20,
      step: 0.1,
    },
  ],
  getDependencies: (obj) => {
    const axesId = obj.props.axesId?.trim();
    if (axesId) {
      return [axesId];
    }
    return obj.placement?.mode === "next_to" && obj.placement.targetId
      ? [obj.placement.targetId]
      : [];
  },
  emitConstruction: (obj, ctx) => {
    const effectiveFill = obj.props.fillOpacity * obj.style.opacity;
    const axesId = obj.props.axesId?.trim();
    const axesObj = axesId ? ctx.resolveObject(axesId) : undefined;
    const axesVar = axesId ? ctx.resolveVarName(axesId) : undefined;

    const args: string[] = [];
    const boundToAxes = Boolean(axesVar && axesObj && axesObj.type === "axes");

    if (boundToAxes && axesVar) {
      const [dx, dy] = obj.props.dataCoords ?? [0, 0];
      args.push(`point=${axesVar}.c2p(${pyNumber(dx)}, ${pyNumber(dy)})`);
    }

    args.push(
      `radius=${pyNumber(obj.props.radius)}`,
      `color=${pyString(obj.style.color)}`,
      `fill_opacity=${pyNumber(effectiveFill)}`,
    );

    const lines: string[] = [`${ctx.varName} = Dot(${args.join(", ")})`];

    if (!boundToAxes) {
      const placement = emitPlacementSuffix(obj.placement, ctx.resolveVarName);
      if (placement) {
        lines.push(`${ctx.varName}${placement}`);
      }
    }

    return lines;
  },
};
