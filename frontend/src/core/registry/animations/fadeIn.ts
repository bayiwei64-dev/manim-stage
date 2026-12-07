import { pyDirectionShift } from "../../codegen/pyFormat";
import type { Direction2D } from "../../ir/types";
import type { AnimationDescriptor } from "../types";

export const fadeInDescriptor: AnimationDescriptor<"fade_in"> = {
  type: "fade_in",
  displayName: "淡入显示",
  displayNameEn: "Fade In",
  description: "对象柔和淡入画面，可选搭配方向位移效果",
  descriptionEn: "Softly fade an object into view, optionally with directional shift",
  category: "entrance",
  icon: "Eye",
  lifecycleEffect: "enter",
  defaultRunTime: 0.9,
  defaultEasing: "smooth",
  defaultParams: {
    shift: "NONE",
    shiftDistance: 0.5,
  },
  inspectorFields: [
    {
      key: "shift",
      type: "select",
      label: "淡入方向",
      labelEn: "Shift Direction",
      options: [
        { value: "NONE", label: "原地淡入", labelEn: "In Place (None)" },
        { value: "UP", label: "向上滑入 (UP)", labelEn: "Up" },
        { value: "DOWN", label: "向下滑入 (DOWN)", labelEn: "Down" },
        { value: "LEFT", label: "向左滑入 (LEFT)", labelEn: "Left" },
        { value: "RIGHT", label: "向右滑入 (RIGHT)", labelEn: "Right" },
      ],
    },
    {
      key: "shiftDistance",
      type: "slider",
      label: "滑入距离",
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
    return `FadeIn(${args.join(", ")})`;
  },
};
