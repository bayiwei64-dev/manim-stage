import type { AnimationDescriptor } from "../types";

export const createDescriptor: AnimationDescriptor<"create"> = {
  type: "create",
  displayName: "描边绘制",
  displayNameEn: "Create",
  description: "沿轮廓平滑绘制出几何图形、坐标轴、函数曲线或高亮框",
  descriptionEn: "Trace contours smoothly for shapes, axes, curves, or boxes",
  category: "entrance",
  icon: "Sparkles",
  lifecycleEffect: "enter",
  defaultRunTime: 1.2,
  defaultEasing: "smooth",
  defaultParams: {},
  inspectorFields: [],
  emitAnimation: (_action, ctx) => {
    const args = [ctx.targetVarName, ...ctx.extraKwargs];
    return `Create(${args.join(", ")})`;
  },
};
