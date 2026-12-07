import { pyNumber, pyString } from "../../codegen/pyFormat";
import { surroundingRectanglePropsSchema } from "../../ir/schema";
import type { SurroundingRectangleProps } from "../../ir/types";
import type { ObjectDescriptor } from "../types";

export const surroundingRectangleDescriptor: ObjectDescriptor<
  "surrounding_rectangle",
  SurroundingRectangleProps
> = {
  type: "surrounding_rectangle",
  displayName: "重点高亮框",
  displayNameEn: "Highlight Box",
  description: "自动贴合目标对象实时位置的矩形强调框（延迟声明以精准跟随移动后的目标）",
  descriptionEn: "SurroundingRectangle emitted lazily before first use to hug live target bounds",
  category: "annotation",
  icon: "Frame",
  requiresLatex: false,
  supportsPlacement: false,
  emitTiming: "lazy",
  defaultNamePrefix: "高亮框",
  defaultNamePrefixEn: "Highlight",
  defaultVarPrefix: "highlight",
  defaultColor: "#FACC15",
  defaultEntranceAnimation: "create",
  propsSchema: surroundingRectanglePropsSchema,
  defaultProps: {
    targetId: "",
    buff: 0.18,
    cornerRadius: 0.12,
    strokeWidth: 3.5,
    fillOpacity: 0.08,
  },
  inspectorFields: [
    {
      key: "targetId",
      type: "objectRef",
      label: "框选目标对象",
      labelEn: "Target Object",
      description: "高亮框会在其首次出场前实时计算该对象的位置与尺寸",
      descriptionEn: "Bounds are computed right before this box first animates",
      excludeSelf: true,
      required: true,
    },
    {
      key: "buff",
      type: "slider",
      label: "内边距 (buff)",
      labelEn: "Padding (buff)",
      min: 0.05,
      max: 1,
      step: 0.05,
    },
    {
      key: "cornerRadius",
      type: "slider",
      label: "圆角半径",
      labelEn: "Corner Radius",
      min: 0,
      max: 0.8,
      step: 0.05,
    },
    {
      key: "strokeWidth",
      type: "slider",
      label: "边框粗细",
      labelEn: "Stroke Width",
      min: 1,
      max: 10,
      step: 0.5,
    },
    {
      key: "fillOpacity",
      type: "slider",
      label: "底色透明度",
      labelEn: "Fill Opacity",
      min: 0,
      max: 0.6,
      step: 0.02,
    },
  ],
  getDependencies: (obj) => (obj.props.targetId ? [obj.props.targetId] : []),
  emitConstruction: (obj, ctx) => {
    const targetVar = obj.props.targetId
      ? ctx.resolveVarName(obj.props.targetId)
      : undefined;

    if (!targetVar) {
      return [`${ctx.varName} = VMobject()  # Requires a valid target object`];
    }

    const effectiveFill =
      obj.props.fillOpacity > 0 ? obj.props.fillOpacity * obj.style.opacity : 0;

    const args: string[] = [
      targetVar,
      `color=${pyString(obj.style.color)}`,
      `buff=${pyNumber(obj.props.buff)}`,
      `corner_radius=${pyNumber(obj.props.cornerRadius)}`,
      `stroke_width=${pyNumber(obj.props.strokeWidth)}`,
    ];

    if (effectiveFill > 0) {
      args.push(`fill_opacity=${pyNumber(effectiveFill)}`);
    }

    if (obj.style.opacity < 1) {
      args.push(`stroke_opacity=${pyNumber(obj.style.opacity)}`);
    }

    return [`${ctx.varName} = SurroundingRectangle(${args.join(", ")})`];
  },
};
