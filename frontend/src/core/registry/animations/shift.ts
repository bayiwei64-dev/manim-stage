import { pyShiftVector } from "../../codegen/pyFormat";
import type { AnimationDescriptor } from "../types";

export const shiftDescriptor: AnimationDescriptor<"shift"> = {
  type: "shift",
  displayName: "相对平移",
  displayNameEn: "Shift",
  description: "基于对象当前位置按偏移量 (dx, dy) 平滑移动",
  descriptionEn: "Translate an object relative to its current position by (dx, dy)",
  category: "motion",
  icon: "MoveRight",
  lifecycleEffect: "keep",
  defaultRunTime: 1.0,
  defaultEasing: "smooth",
  defaultParams: {
    dx: 1.5,
    dy: 0,
  },
  inspectorFields: [
    {
      key: "dx",
      type: "slider",
      label: "水平偏移 dx",
      labelEn: "Delta X (dx)",
      min: -6,
      max: 6,
      step: 0.1,
    },
    {
      key: "dy",
      type: "slider",
      label: "垂直偏移 dy",
      labelEn: "Delta Y (dy)",
      min: -4,
      max: 4,
      step: 0.1,
    },
  ],
  emitAnimation: (action, ctx) => {
    const dx =
      typeof action.params.dx === "number" && Number.isFinite(action.params.dx)
        ? action.params.dx
        : 0;
    const dy =
      typeof action.params.dy === "number" && Number.isFinite(action.params.dy)
        ? action.params.dy
        : 0;

    const animatePrefix =
      ctx.extraKwargs.length > 0
        ? `${ctx.targetVarName}.animate(${ctx.extraKwargs.join(", ")})`
        : `${ctx.targetVarName}.animate`;

    return `${animatePrefix}.shift(${pyShiftVector(dx, dy)})`;
  },
};
