import { pyNumber } from "../../codegen/pyFormat";
import { valueTrackerPropsSchema } from "../../ir/schema";
import type { ValueTrackerProps } from "../../ir/types";
import type { ObjectDescriptor } from "../types";

export const valueTrackerDescriptor: ObjectDescriptor<
  "value_tracker",
  ValueTrackerProps
> = {
  type: "value_tracker",
  displayName: "参数追踪器",
  displayNameEn: "Value Tracker",
  description:
    "非可视化数值控制器（ValueTracker），用于驱动面积阴影、曲线动点与动态切线的连续联动动画",
  descriptionEn:
    "Non-visual numeric parameter controller (ValueTracker) driving always_redraw areas, dots, and tangent lines",
  category: "graph",
  icon: "Sliders",
  isNonVisual: true,
  requiresLatex: false,
  supportsPlacement: false,
  emitTiming: "top",
  defaultNamePrefix: "参数追踪器",
  defaultNamePrefixEn: "Tracker",
  defaultVarPrefix: "t",
  defaultColor: "#A78BFA",
  defaultEntranceAnimation: "set_value",
  propsSchema: valueTrackerPropsSchema,
  defaultProps: {
    initialValue: 1,
    min: -5,
    max: 5,
    step: 0.1,
  },
  inspectorFields: [
    {
      key: "initialValue",
      type: "number",
      label: "初始值",
      labelEn: "Initial Value",
      description: "场景开始时参数追踪器的数值",
      descriptionEn: "Starting value of the tracker at t = 0",
      step: 0.1,
      required: true,
    },
    {
      key: "min",
      type: "number",
      label: "最小值",
      labelEn: "Min Value",
      step: 0.5,
    },
    {
      key: "max",
      type: "number",
      label: "最大值",
      labelEn: "Max Value",
      step: 0.5,
    },
    {
      key: "step",
      type: "number",
      label: "微调步长",
      labelEn: "Step Size",
      min: 0.01,
      max: 5,
      step: 0.05,
    },
  ],
  getDependencies: () => [],
  emitConstruction: (obj, ctx) => [
    `${ctx.varName} = ValueTracker(${pyNumber(obj.props.initialValue)})`,
  ],
};
