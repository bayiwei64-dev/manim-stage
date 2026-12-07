import { pyVec3 } from "../../codegen/pyFormat";
import type { AnimationDescriptor } from "../types";

export const moveToDescriptor: AnimationDescriptor<"move_to"> = {
  type: "move_to",
  displayName: "移动到坐标",
  displayNameEn: "Move To",
  description: "将对象平滑移动到指定的绝对坐标 (x, y)",
  descriptionEn: "Smoothly glide an object to target world coordinates (x, y)",
  category: "motion",
  icon: "Move",
  lifecycleEffect: "keep",
  defaultRunTime: 1.0,
  defaultEasing: "smooth",
  defaultParams: {
    x: 0,
    y: 0,
  },
  inspectorFields: [
    {
      key: "x",
      type: "slider",
      label: "目标 X 坐标",
      labelEn: "Target X",
      min: -6.5,
      max: 6.5,
      step: 0.1,
    },
    {
      key: "y",
      type: "slider",
      label: "目标 Y 坐标",
      labelEn: "Target Y",
      min: -3.5,
      max: 3.5,
      step: 0.1,
    },
  ],
  emitAnimation: (action, ctx) => {
    const x =
      typeof action.params.x === "number" && Number.isFinite(action.params.x)
        ? action.params.x
        : 0;
    const y =
      typeof action.params.y === "number" && Number.isFinite(action.params.y)
        ? action.params.y
        : 0;

    const animatePrefix =
      ctx.extraKwargs.length > 0
        ? `${ctx.targetVarName}.animate(${ctx.extraKwargs.join(", ")})`
        : `${ctx.targetVarName}.animate`;

    return `${animatePrefix}.move_to(${pyVec3(x, y)})`;
  },
};
