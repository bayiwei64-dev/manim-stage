import { pyNumber, pyString } from "../../codegen/pyFormat";
import { areaPropsSchema } from "../../ir/schema";
import type { AreaProps } from "../../ir/types";
import type { ObjectDescriptor } from "../types";

export const areaDescriptor: ObjectDescriptor<"area", AreaProps> = {
  type: "area",
  displayName: "面积阴影",
  displayNameEn: "Area Under Curve",
  description:
    "在坐标系曲线下方绘制定积分面积区域，可选绑定 ValueTracker 实现 3Blue1Brown 风格的动态扫过面积",
  descriptionEn:
    "Shaded definite-integral area under a curve; optionally bind a ValueTracker for live always_redraw sweeping",
  category: "graph",
  icon: "AreaChart",
  requiresLatex: false,
  supportsPlacement: false,
  emitTiming: "top",
  defaultNamePrefix: "面积阴影",
  defaultNamePrefixEn: "Area",
  defaultVarPrefix: "area",
  defaultColor: "#38BDF8",
  defaultEntranceAnimation: "fade_in",
  propsSchema: areaPropsSchema,
  defaultProps: {
    axesId: "",
    functionPlotId: "",
    xMin: -2,
    xMax: 2,
    trackerId: "",
    opacity: 0.35,
  },
  inspectorFields: [
    {
      key: "axesId",
      type: "objectRef",
      label: "所属坐标系",
      labelEn: "Target Axes",
      description: "选择要绘制面积阴影的二维坐标系",
      descriptionEn: "Select the 2D Axes containing the curve",
      allowedTypes: ["axes"],
      required: true,
    },
    {
      key: "functionPlotId",
      type: "objectRef",
      label: "目标函数曲线",
      labelEn: "Target Curve",
      description: "选择作为面积上边界的函数曲线",
      descriptionEn: "Select the Function Plot bounding this area",
      allowedTypes: ["function_plot"],
      required: true,
    },
    {
      key: "xMin",
      type: "number",
      label: "积分起点 xMin",
      labelEn: "Start xMin",
      step: 0.1,
    },
    {
      key: "xMax",
      type: "number",
      label: "静态终点 xMax",
      labelEn: "Static End xMax",
      description: "未绑定参数追踪器时使用此固定右端点",
      descriptionEn: "Used as the upper bound when no ValueTracker is linked",
      step: 0.1,
    },
    {
      key: "trackerId",
      type: "objectRef",
      label: "联动追踪器（可选）",
      labelEn: "Linked ValueTracker (Optional)",
      description:
        "绑定后右端点将随 ValueTracker 实时动态变化（always_redraw）",
      descriptionEn:
        "Bind a ValueTracker to sweep the area boundary live via always_redraw",
      allowedTypes: ["value_tracker"],
      allowEmpty: true,
    },
    {
      key: "opacity",
      type: "slider",
      label: "阴影透明度",
      labelEn: "Fill Opacity",
      min: 0.05,
      max: 0.9,
      step: 0.05,
    },
  ],
  getDependencies: (obj) => {
    const deps: string[] = [];
    if (obj.props.axesId?.trim()) deps.push(obj.props.axesId.trim());
    if (obj.props.functionPlotId?.trim()) deps.push(obj.props.functionPlotId.trim());
    if (obj.props.trackerId?.trim()) deps.push(obj.props.trackerId.trim());
    return Array.from(new Set(deps));
  },
  emitConstruction: (obj, ctx) => {
    const axesId = obj.props.axesId?.trim();
    const plotId = obj.props.functionPlotId?.trim();
    const trackerId = obj.props.trackerId?.trim();

    const axesObj = axesId ? ctx.resolveObject(axesId) : undefined;
    const axesVar = axesId ? ctx.resolveVarName(axesId) : undefined;
    const plotObj = plotId ? ctx.resolveObject(plotId) : undefined;
    const plotVar = plotId ? ctx.resolveVarName(plotId) : undefined;

    if (
      !axesVar ||
      !axesObj ||
      axesObj.type !== "axes" ||
      !plotVar ||
      !plotObj ||
      plotObj.type !== "function_plot"
    ) {
      return [`${ctx.varName} = VMobject()  # Requires valid Axes and Function Plot`];
    }

    const effectiveOpacity = obj.props.opacity * obj.style.opacity;
    const colorPy = pyString(obj.style.color);
    const opacityPy = pyNumber(effectiveOpacity);
    const xMinPy = pyNumber(obj.props.xMin);

    const trackerObj = trackerId ? ctx.resolveObject(trackerId) : undefined;
    const trackerVar = trackerId ? ctx.resolveVarName(trackerId) : undefined;

    if (trackerVar && trackerObj && trackerObj.type === "value_tracker") {
      // Directly emit always_redraw without `if t == a else VMobject()` so Manim keeps a valid Polygon
      return [
        `${ctx.varName} = always_redraw(lambda: ${axesVar}.get_area(${plotVar}, x_range=[min(${xMinPy}, ${trackerVar}.get_value()), max(${xMinPy}, ${trackerVar}.get_value())], color=${colorPy}, opacity=${opacityPy}, stroke_width=0))`,
      ];
    }

    const xLo = Math.min(obj.props.xMin, obj.props.xMax);
    const xHi = Math.max(obj.props.xMin, obj.props.xMax);
    return [
      `${ctx.varName} = ${axesVar}.get_area(${plotVar}, x_range=[${pyNumber(xLo)}, ${pyNumber(xHi)}], color=${colorPy}, opacity=${opacityPy}, stroke_width=0)`,
    ];
  },
};
