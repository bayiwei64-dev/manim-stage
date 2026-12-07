import { pyString } from "../../codegen/pyFormat";
import type { AnimationDescriptor } from "../types";

export const setColorDescriptor: AnimationDescriptor<"set_color"> = {
  type: "set_color",
  displayName: "动态变色",
  displayNameEn: "Set Color",
  description: "将对象平滑过渡到新的高亮主题色",
  descriptionEn: "Smoothly transition an object's color to a new accent",
  category: "emphasis",
  icon: "Palette",
  lifecycleEffect: "keep",
  defaultRunTime: 0.8,
  defaultEasing: "smooth",
  defaultParams: {
    color: "#FACC15",
  },
  inspectorFields: [
    {
      key: "color",
      type: "color",
      label: "目标颜色",
      labelEn: "Target Color",
    },
  ],
  emitAnimation: (action, ctx) => {
    const color =
      typeof action.params.color === "string" && action.params.color.trim()
        ? action.params.color.trim()
        : "#FACC15";

    const animatePrefix =
      ctx.extraKwargs.length > 0
        ? `${ctx.targetVarName}.animate(${ctx.extraKwargs.join(", ")})`
        : `${ctx.targetVarName}.animate`;

    return `${animatePrefix}.set_color(${pyString(color)})`;
  },
};
