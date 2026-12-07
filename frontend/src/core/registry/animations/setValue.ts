import { pyNumber } from "../../codegen/pyFormat";
import type { AnimationDescriptor } from "../types";

export const setValueDescriptor: AnimationDescriptor<"set_value"> = {
  type: "set_value",
  displayName: "参数变化",
  displayNameEn: "Animate Value",
  description:
    "将 ValueTracker 的数值平滑过渡到目标值，实时联动驱动所有绑定了该追踪器的面积、动点与切线",
  descriptionEn:
    "Smoothly animate a ValueTracker to a new target value, updating all linked always_redraw objects live",
  category: "motion",
  icon: "Sliders",
  lifecycleEffect: "keep",
  allowedObjectTypes: ["value_tracker"],
  defaultRunTime: 2.0,
  defaultEasing: "smooth",
  defaultParams: {
    targetValue: 2.5,
  },
  inspectorFields: [
    {
      key: "targetValue",
      type: "number",
      label: "目标数值",
      labelEn: "Target Value",
      description: "动画结束时参数追踪器达到的目标值",
      descriptionEn: "Value the tracker reaches at the end of this step",
      step: 0.1,
      required: true,
    },
  ],
  emitAnimation: (action, ctx) => {
    const targetValue =
      typeof action.params.targetValue === "number" &&
      Number.isFinite(action.params.targetValue)
        ? action.params.targetValue
        : 0;

    const animatePrefix =
      ctx.extraKwargs.length > 0
        ? `${ctx.targetVarName}.animate(${ctx.extraKwargs.join(", ")})`
        : `${ctx.targetVarName}.animate`;

    return `${animatePrefix}.set_value(${pyNumber(targetValue)})`;
  },
};
