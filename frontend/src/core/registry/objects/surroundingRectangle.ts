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
  description: "自动贴合目标对象实时位置的矩形强调框（延迟声明以精准跟随移动后的目标）",
  category: "annotation",
  icon: "Frame",
  requiresLatex: false,
  supportsPlacement: false,
  emitTiming: "lazy",
  defaultNamePrefix: "高亮框",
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
      description: "高亮框会在其首次出场前实时计算该对象的位置与尺寸",
      excludeSelf: true,
      required: true,
    },
    {
      key: "buff",
      type: "slider",
      label: "内边距 (buff)",
      min: 0.05,
      max: 1,
      step: 0.05,
    },
    {
      key: "cornerRadius",
      type: "slider",
      label: "圆角半径",
      min: 0,
      max: 0.8,
      step: 0.05,
    },
    {
      key: "strokeWidth",
      type: "slider",
      label: "边框粗细",
      min: 1,
      max: 10,
      step: 0.5,
    },
    {
      key: "fillOpacity",
      type: "slider",
      label: "底色透明度",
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
      return [`${ctx.varName} = VMobject()  # 需要先关联有效的框选目标对象`];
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
