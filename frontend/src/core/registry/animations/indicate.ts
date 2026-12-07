import { pyNumber, pyString } from "../../codegen/pyFormat";
import type { AnimationDescriptor } from "../types";

export const indicateDescriptor: AnimationDescriptor<"indicate"> = {
  type: "indicate",
  displayName: "缩放高亮",
  displayNameEn: "Indicate",
  description: "短暂放大并变色闪烁，提醒观众注意当前讲解重点",
  descriptionEn: "Briefly scale up and highlight in color to draw viewer focus",
  category: "emphasis",
  icon: "Zap",
  lifecycleEffect: "keep",
  defaultRunTime: 1.0,
  defaultEasing: "smooth",
  defaultParams: {
    color: "#FACC15",
    scaleFactor: 1.2,
  },
  inspectorFields: [
    {
      key: "color",
      type: "color",
      label: "高亮颜色",
      labelEn: "Highlight Color",
    },
    {
      key: "scaleFactor",
      type: "slider",
      label: "放大倍数",
      labelEn: "Scale Factor",
      min: 1.05,
      max: 2.0,
      step: 0.05,
    },
  ],
  emitAnimation: (action, ctx) => {
    const color =
      typeof action.params.color === "string" && action.params.color.trim()
        ? action.params.color.trim()
        : "#FACC15";
    const scaleFactor =
      typeof action.params.scaleFactor === "number" &&
      Number.isFinite(action.params.scaleFactor)
        ? action.params.scaleFactor
        : 1.2;

    const args = [
      ctx.targetVarName,
      `color=${pyString(color)}`,
      `scale_factor=${pyNumber(scaleFactor)}`,
      ...ctx.extraKwargs,
    ];
    return `Indicate(${args.join(", ")})`;
  },
};
