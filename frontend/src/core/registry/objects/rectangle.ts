import { emitPlacementSuffix, pyNumber, pyString } from "../../codegen/pyFormat";
import { rectanglePropsSchema } from "../../ir/schema";
import type { RectangleProps } from "../../ir/types";
import type { ObjectDescriptor } from "../types";

export const rectangleDescriptor: ObjectDescriptor<"rectangle", RectangleProps> = {
  type: "rectangle",
  displayName: "矩形",
  displayNameEn: "Rectangle",
  description: "矩形或圆角卡片，可用于示意图、流程图与几何讲解",
  descriptionEn: "Rectangle or rounded card for diagrams, callouts, and geometry",
  category: "geometry",
  icon: "Square",
  requiresLatex: false,
  supportsPlacement: true,
  emitTiming: "top",
  defaultNamePrefix: "矩形",
  defaultNamePrefixEn: "Rectangle",
  defaultVarPrefix: "rect",
  defaultColor: "#83C167",
  defaultPlacement: { mode: "coordinates", x: 2, y: 0 },
  defaultEntranceAnimation: "create",
  propsSchema: rectanglePropsSchema,
  defaultProps: {
    width: 2.8,
    height: 1.8,
    cornerRadius: 0.15,
    fillOpacity: 0.2,
    strokeWidth: 4,
  },
  inspectorFields: [
    {
      key: "width",
      type: "slider",
      label: "宽度",
      labelEn: "Width",
      min: 0.5,
      max: 12,
      step: 0.1,
    },
    {
      key: "height",
      type: "slider",
      label: "高度",
      labelEn: "Height",
      min: 0.5,
      max: 7,
      step: 0.1,
    },
    {
      key: "cornerRadius",
      type: "slider",
      label: "圆角半径",
      labelEn: "Corner Radius",
      description: "大于 0 时自动使用 RoundedRectangle",
      descriptionEn: "Emits RoundedRectangle automatically when > 0",
      min: 0,
      max: 1.5,
      step: 0.05,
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

    const useRounded = obj.props.cornerRadius > 0;
    const ctor = useRounded ? "RoundedRectangle" : "Rectangle";
    const args: string[] = [];

    if (useRounded) {
      args.push(`corner_radius=${pyNumber(obj.props.cornerRadius)}`);
    }

    args.push(
      `width=${pyNumber(obj.props.width)}`,
      `height=${pyNumber(obj.props.height)}`,
      `color=${pyString(obj.style.color)}`,
      `fill_opacity=${pyNumber(effectiveFill)}`,
      `stroke_width=${pyNumber(obj.props.strokeWidth)}`,
    );

    if (obj.style.opacity < 1) {
      args.push(`stroke_opacity=${pyNumber(obj.style.opacity)}`);
    }

    const lines: string[] = [`${ctx.varName} = ${ctor}(${args.join(", ")})`];

    const placement = emitPlacementSuffix(obj.placement, ctx.resolveVarName);
    if (placement) {
      lines.push(`${ctx.varName}${placement}`);
    }

    return lines;
  },
};
