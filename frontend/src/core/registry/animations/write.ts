import type { AnimationDescriptor } from "../types";

export const writeDescriptor: AnimationDescriptor<"write"> = {
  type: "write",
  displayName: "手写出现",
  displayNameEn: "Write",
  description: "逐笔书写出公式或文字，非常适合数学推导开场",
  descriptionEn: "Draw formulas or text stroke by stroke",
  category: "entrance",
  icon: "PenTool",
  lifecycleEffect: "enter",
  defaultRunTime: 1.2,
  defaultEasing: "smooth",
  defaultParams: {},
  inspectorFields: [],
  emitAnimation: (_action, ctx) => {
    const args = [ctx.targetVarName, ...ctx.extraKwargs];
    return `Write(${args.join(", ")})`;
  },
};
