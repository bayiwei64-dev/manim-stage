import { emitPlacementSuffix, pyNumber, pyString } from "../../codegen/pyFormat";
import { dotPropsSchema } from "../../ir/schema";
import type { DotProps } from "../../ir/types";
import type { ObjectDescriptor } from "../types";

export const dotDescriptor: ObjectDescriptor<"dot", DotProps> = {
  type: "dot",
  displayName: "标记点",
  displayNameEn: "Dot",
  description:
    "标注关键坐标点、函数切点或区间端点；支持自由坐标、坐标系数据坐标 axes.c2p(x, y) 以及曲线+ValueTracker 实时联动动点",
  descriptionEn:
    "Highlight a point in world space, at axes.c2p(x, y), or dynamically sliding along a curve via ValueTracker",
  category: "geometry",
  icon: "CircleDot",
  requiresLatex: false,
  supportsPlacement: true,
  emitTiming: "top",
  defaultNamePrefix: "标记点",
  defaultNamePrefixEn: "Dot",
  defaultVarPrefix: "dot",
  defaultColor: "#FACC15",
  defaultPlacement: { mode: "coordinates", x: 0, y: 0 },
  defaultEntranceAnimation: "grow_from_center",
  propsSchema: dotPropsSchema,
  defaultProps: {
    radius: 0.12,
    fillOpacity: 1,
    axesId: "",
    dataCoords: [0, 0],
    functionPlotId: "",
    trackerId: "",
  },
  inspectorFields: [
    {
      key: "radius",
      type: "slider",
      label: "点半径",
      labelEn: "Radius",
      min: 0.04,
      max: 0.5,
      step: 0.02,
    },
    {
      key: "fillOpacity",
      type: "slider",
      label: "填充透明度",
      labelEn: "Fill Opacity",
      min: 0,
      max: 1,
      step: 0.05,
    },
    {
      key: "axesId",
      type: "objectRef",
      label: "绑定坐标系（可选）",
      labelEn: "Linked Axes (Optional)",
      description:
        "绑定坐标系后将按数据坐标精确定位，留空则使用自由世界坐标",
      descriptionEn:
        "Bind to an Axes to position in data coordinates via axes.c2p or axes.i2gp",
      allowedTypes: ["axes"],
      allowEmpty: true,
    },
    {
      key: "dataCoords",
      type: "vec2",
      label: "静态数据坐标 (x, y)",
      labelEn: "Static Data Coords (x, y)",
      description: "绑定坐标系且未启用曲线联动时生效",
      descriptionEn: "Used when bound to Axes without curve+tracker linkage",
      labels: ["数据 X", "数据 Y"],
      labelsEn: ["Data X", "Data Y"],
      min: -20,
      max: 20,
      step: 0.1,
    },
    {
      key: "functionPlotId",
      type: "objectRef",
      label: "联动曲线（可选）",
      labelEn: "Linked Curve (Optional)",
      description: "与下方参数追踪器配合，让标记点沿曲线实时滑动",
      descriptionEn: "Pair with a ValueTracker to slide along this Function Plot",
      allowedTypes: ["function_plot"],
      allowEmpty: true,
    },
    {
      key: "trackerId",
      type: "objectRef",
      label: "联动追踪器（可选）",
      labelEn: "Linked ValueTracker (Optional)",
      description: "实时控制动点在曲线上的横坐标 x = t.get_value()",
      descriptionEn: "Drives the live x-coordinate along the curve via always_redraw",
      allowedTypes: ["value_tracker"],
      allowEmpty: true,
    },
  ],
  getDependencies: (obj) => {
    const deps: string[] = [];
    const axesId = obj.props.axesId?.trim();
    const plotId = obj.props.functionPlotId?.trim();
    const trackerId = obj.props.trackerId?.trim();
    if (axesId) deps.push(axesId);
    if (plotId) deps.push(plotId);
    if (trackerId) deps.push(trackerId);
    if (deps.length > 0) {
      return Array.from(new Set(deps));
    }
    return obj.placement?.mode === "next_to" && obj.placement.targetId
      ? [obj.placement.targetId]
      : [];
  },
  emitConstruction: (obj, ctx) => {
    const effectiveFill = obj.props.fillOpacity * obj.style.opacity;
    const axesId = obj.props.axesId?.trim();
    const plotId = obj.props.functionPlotId?.trim();
    const trackerId = obj.props.trackerId?.trim();

    const axesObj = axesId ? ctx.resolveObject(axesId) : undefined;
    const axesVar = axesId ? ctx.resolveVarName(axesId) : undefined;
    const plotObj = plotId ? ctx.resolveObject(plotId) : undefined;
    const plotVar = plotId ? ctx.resolveVarName(plotId) : undefined;
    const trackerObj = trackerId ? ctx.resolveObject(trackerId) : undefined;
    const trackerVar = trackerId ? ctx.resolveVarName(trackerId) : undefined;

    const boundToAxes = Boolean(axesVar && axesObj && axesObj.type === "axes");
    const boundDynamicCurve = Boolean(
      boundToAxes &&
        plotVar &&
        plotObj &&
        plotObj.type === "function_plot" &&
        trackerVar &&
        trackerObj &&
        trackerObj.type === "value_tracker",
    );

    if (boundDynamicCurve && axesVar && plotVar && trackerVar) {
      ctx.markUsesNumpy();
      return [
        `${ctx.varName} = always_redraw(lambda: Dot(point=${axesVar}.i2gp(float(np.clip(${trackerVar}.get_value(), ${plotVar}.t_min, ${plotVar}.t_max)), ${plotVar}), radius=${pyNumber(obj.props.radius)}, color=${pyString(obj.style.color)}, fill_opacity=${pyNumber(effectiveFill)}))`,
      ];
    }

    const args: string[] = [];
    if (boundToAxes && axesVar) {
      const [dx, dy] = obj.props.dataCoords ?? [0, 0];
      args.push(`point=${axesVar}.c2p(${pyNumber(dx)}, ${pyNumber(dy)})`);
    }

    args.push(
      `radius=${pyNumber(obj.props.radius)}`,
      `color=${pyString(obj.style.color)}`,
      `fill_opacity=${pyNumber(effectiveFill)}`,
    );

    const lines: string[] = [`${ctx.varName} = Dot(${args.join(", ")})`];

    if (!boundToAxes) {
      const placement = emitPlacementSuffix(obj.placement, ctx.resolveVarName);
      if (placement) {
        lines.push(`${ctx.varName}${placement}`);
      }
    }

    return lines;
  },
};
