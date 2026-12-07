import { emitPlacementSuffix, pyNumber, pyString } from "../../codegen/pyFormat";
import { circlePropsSchema } from "../../ir/schema";
import type { CircleProps } from "../../ir/types";
import type { ObjectDescriptor } from "../types";

export const circleDescriptor: ObjectDescriptor<"circle", CircleProps> = {
  type: "circle",
  displayName: "圆形",
  displayNameEn: "Circle",
  description: "基础矢量圆形，支持自定义半径、描边与填充透明度",
  descriptionEn: "Vector circle with configurable radius, stroke, and fill opacity",
  category: "geometry",
  icon: "Circle",
  requiresLatex: false,
  supportsPlacement: true,
  emitTiming: "top",
  defaultNamePrefix: "圆形",
  defaultNamePrefixEn: "Circle",
  defaultVarPrefix: "circle",
  defaultColor: "#38BDF8",
  defaultPlacement: { mode: "coordinates", x: -2, y: 0 },
  defaultEntranceAnimation: "create",
  propsSchema: circlePropsSchema,
  defaultProps: {
    radius: 1.2,
    fillOpacity: 0.2,
    strokeWidth: 4,
  },
  inspectorFields: [
    {
      key: "radius",
      type: "slider",
      label: "半径",
      labelEn: "Radius",
      min: 0.2,
      max: 4,
      step: 0.1,
    },
    {
      key: "fillOpacity",
      type: "slider",
      label: "填充透明度",
      labelEn: "Fill Opacity",
      min: 0,
      max: 1,
      step: 0.05,
    },
    {
      key: "strokeWidth",
      type: "slider",
      label: "描边宽度",
      labelEn: "Stroke Width",
      min: 0,
      max: 12,
      step: 0.5,
    },
  ],
  getDependencies: (obj) =>
    obj.placement?.mode === "next_to" && obj.placement.targetId
      ? [obj.placement.targetId]
      : [],
  emitConstruction: (obj, ctx) => {
    const effectiveFill =
      obj.props.fillOpacity > 0 ? obj.props.fillOpacity * obj.style.opacity : 0;

    const args: string[] = [
      `radius=${pyNumber(obj.props.radius)}`,
      `color=${pyString(obj.style.color)}`,
      `fill_opacity=${pyNumber(effectiveFill)}`,
      `stroke_width=${pyNumber(obj.props.strokeWidth)}`,
    ];

    if (obj.style.opacity < 1) {
      args.push(`stroke_opacity=${pyNumber(obj.style.opacity)}`);
    }

    const lines: string[] = [`${ctx.varName} = Circle(${args.join(", ")})`];

    const placement = emitPlacementSuffix(obj.placement, ctx.resolveVarName);
    if (placement) {
      lines.push(`${ctx.varName}${placement}`);
    }

    return lines;
  },
};
