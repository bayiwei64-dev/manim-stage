import type { AnimationDescriptor } from "../types";

export const growFromCenterDescriptor: AnimationDescriptor<"grow_from_center"> = {
  type: "grow_from_center",
  displayName: "中心弹出",
  displayNameEn: "Grow From Center",
  description: "从对象中心弹性放大显现，非常适合标记点、徽章与大括号出场",
  descriptionEn: "Scale smoothly from center — ideal for dots, cards, and braces",
  category: "entrance",
  icon: "Maximize2",
  lifecycleEffect: "enter",
  defaultRunTime: 0.9,
  defaultEasing: "smooth",
  defaultParams: {},
  inspectorFields: [],
  emitAnimation: (_action, ctx) => {
    const args = [ctx.targetVarName, ...ctx.extraKwargs];
    return `GrowFromCenter(${args.join(", ")})`;
  },
};
