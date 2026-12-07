import { pyDirectionShift } from "../../codegen/pyFormat";
import type { Direction2D } from "../../ir/types";
import type { AnimationDescriptor } from "../types";

export const fadeOutDescriptor: AnimationDescriptor<"fade_out"> = {
  type: "fade_out",
  displayName: "淡出离场",
  displayNameEn: "Fade Out",
  description: "让对象柔和淡出画面并从当前舞台移除",
  descriptionEn: "Fade an object out and remove it from the active stage",
  category: "exit",
  icon: "EyeOff",
  lifecycleEffect: "exit",
  defaultRunTime: 0.8,
  defaultEasing: "smooth",
  defaultParams: {
    shift: "NONE",
    shiftDistance: 0.5,
  },
  inspectorFields: [
    {
      key: "shift",
      type: "select",
      label: "淡出方向",
      labelEn: "Shift Direction",
      options: [
        { value: "NONE", label: "原地淡出", labelEn: "In Place (None)" },
        { value: "UP", label: "向上淡出 (UP)", labelEn: "Up" },
        { value: "DOWN", label: "向下淡出 (DOWN)", labelEn: "Down" },
        { value: "LEFT", label: "向左淡出 (LEFT)", labelEn: "Left" },
        { value: "RIGHT", label: "向右淡出 (RIGHT)", labelEn: "Right" },
      ],
    },
    {
      key: "shiftDistance",
      type: "slider",
      label: "滑出距离",
      labelEn: "Shift Distance",
      min: 0.1,
      max: 3,
      step: 0.1,
    },
  ],
  emitAnimation: (action, ctx) => {
    const shiftDir =
      typeof action.params.shift === "string"
        ? (action.params.shift as Direction2D | "NONE")
        : "NONE";
    const shiftDistance =
      typeof action.params.shiftDistance === "number"
        ? action.params.shiftDistance
        : 0.5;

    const args: string[] = [ctx.targetVarName];
    const shiftExpr = pyDirectionShift(shiftDir, shiftDistance);
    if (shiftExpr) {
      args.push(`shift=${shiftExpr}`);
    }
    args.push(...ctx.extraKwargs);
    return `FadeOut(${args.join(", ")})`;
  },
};
