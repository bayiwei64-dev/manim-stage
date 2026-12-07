import { pyDirectionShift } from "../../codegen/pyFormat";
import type { Direction2D } from "../../ir/types";
import type { AnimationDescriptor } from "../types";

export const fadeOutDescriptor: AnimationDescriptor<"fade_out"> = {
  type: "fade_out",
  displayName: "淡出离场",
  description: "让对象柔和淡出画面并从当前舞台移除",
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
      options: [
        { value: "NONE", label: "原地淡出" },
        { value: "UP", label: "向上淡出 (UP)" },
        { value: "DOWN", label: "向下淡出 (DOWN)" },
        { value: "LEFT", label: "向左淡出 (LEFT)" },
        { value: "RIGHT", label: "向右淡出 (RIGHT)" },
      ],
    },
    {
      key: "shiftDistance",
      type: "slider",
      label: "滑出距离",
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
