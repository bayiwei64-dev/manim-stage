import { pyNumber, pyString } from "../../codegen/pyFormat";
import type { AnimationDescriptor } from "../types";

export const circumscribeDescriptor: AnimationDescriptor<"circumscribe"> = {
  type: "circumscribe",
  displayName: "环绕圈选",
  displayNameEn: "Circumscribe",
  description: "在对象四周动态画出一圈高亮边框再隐去，强化结论记忆",
  descriptionEn: "Trace a glowing box or circle around an object then fade away",
  category: "emphasis",
  icon: "Scan",
  lifecycleEffect: "keep",
  defaultRunTime: 1.2,
  defaultEasing: "smooth",
  defaultParams: {
    color: "#FACC15",
    shape: "rectangle",
    buff: 0.12,
  },
  inspectorFields: [
    {
      key: "color",
      type: "color",
      label: "边框颜色",
      labelEn: "Outline Color",
    },
    {
      key: "shape",
      type: "select",
      label: "圈选形状",
      labelEn: "Shape",
      options: [
        { value: "rectangle", label: "矩形框 (Rectangle)", labelEn: "Rectangle" },
        { value: "circle", label: "圆形框 (Circle)", labelEn: "Circle" },
      ],
    },
    {
      key: "buff",
      type: "slider",
      label: "留白边距 (buff)",
      labelEn: "Padding (buff)",
      min: 0.05,
      max: 0.8,
      step: 0.05,
    },
  ],
  emitAnimation: (action, ctx) => {
    const color =
      typeof action.params.color === "string" && action.params.color.trim()
        ? action.params.color.trim()
        : "#FACC15";
    const shape = action.params.shape === "circle" ? "circle" : "rectangle";
    const buff =
      typeof action.params.buff === "number" && Number.isFinite(action.params.buff)
        ? action.params.buff
        : 0.12;

    const args: string[] = [ctx.targetVarName, `color=${pyString(color)}`];
    if (shape === "circle") {
      args.push("shape=Circle");
    }
    args.push(`buff=${pyNumber(buff)}`);
    args.push(...ctx.extraKwargs);
    return `Circumscribe(${args.join(", ")})`;
  },
};
