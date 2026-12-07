import { pyNumber } from "../../codegen/pyFormat";
import type { AnimationDescriptor } from "../types";

export const scaleDescriptor: AnimationDescriptor<"scale"> = {
  type: "scale",
  displayName: "缩放变换",
  displayNameEn: "Scale",
  description: "按指定比例平滑放大或缩小对象尺寸",
  descriptionEn: "Smoothly scale an object by a multiplier factor",
  category: "motion",
  icon: "Scaling",
  lifecycleEffect: "keep",
  defaultRunTime: 0.9,
  defaultEasing: "smooth",
  defaultParams: {
    factor: 1.35,
  },
  inspectorFields: [
    {
      key: "factor",
      type: "slider",
      label: "缩放倍数",
      labelEn: "Scale Factor",
      description: "大于 1 为放大，小于 1 为缩小",
      descriptionEn: "Values > 1 enlarge; values < 1 shrink",
      min: 0.2,
      max: 3.0,
      step: 0.05,
    },
  ],
  emitAnimation: (action, ctx) => {
    const factor =
      typeof action.params.factor === "number" &&
      Number.isFinite(action.params.factor) &&
      action.params.factor > 0
        ? action.params.factor
        : 1.35;

    const animatePrefix =
      ctx.extraKwargs.length > 0
        ? `${ctx.targetVarName}.animate(${ctx.extraKwargs.join(", ")})`
        : `${ctx.targetVarName}.animate`;

    return `${animatePrefix}.scale(${pyNumber(factor)})`;
  },
};
