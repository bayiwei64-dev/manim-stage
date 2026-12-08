import type { ObjectType, SceneObject } from "../../core";

export interface ObjectVisualBadge {
  iconName: string;
  tileBgClass: string;
  tileTextClass: string;
}

/**
 * Concept A (§2.2 & §5.14) pastel icon tile styling for each of the 14 ObjectTypes.
 */
export const OBJECT_VISUAL_BADGES: Record<ObjectType, ObjectVisualBadge> = {
  math_tex: {
    iconName: "Sigma",
    tileBgClass: "bg-primary-50",
    tileTextClass: "text-primary-600",
  },
  text: {
    iconName: "Type",
    tileBgClass: "bg-peach-50",
    tileTextClass: "text-peach-700",
  },
  axes: {
    iconName: "Axis3d",
    tileBgClass: "bg-mint-50",
    tileTextClass: "text-mint-700",
  },
  function_plot: {
    iconName: "TrendingUp",
    tileBgClass: "bg-sky2-50",
    tileTextClass: "text-sky2-700",
  },
  area: {
    iconName: "AreaChart",
    tileBgClass: "bg-sky2-50",
    tileTextClass: "text-sky2-700",
  },
  value_tracker: {
    iconName: "SlidersHorizontal",
    tileBgClass: "bg-sun-50",
    tileTextClass: "text-sun-800",
  },
  number_line: {
    iconName: "Ruler",
    tileBgClass: "bg-mint-50",
    tileTextClass: "text-mint-700",
  },
  circle: {
    iconName: "Circle",
    tileBgClass: "bg-sky2-50",
    tileTextClass: "text-sky2-700",
  },
  rectangle: {
    iconName: "Square",
    tileBgClass: "bg-primary-50",
    tileTextClass: "text-primary-600",
  },
  arrow: {
    iconName: "ArrowUpRight",
    tileBgClass: "bg-peach-50",
    tileTextClass: "text-peach-700",
  },
  line: {
    iconName: "Minus",
    tileBgClass: "bg-sun-50",
    tileTextClass: "text-sun-800",
  },
  dot: {
    iconName: "CircleDot",
    tileBgClass: "bg-rose2-50",
    tileTextClass: "text-rose2-700",
  },
  brace: {
    iconName: "Braces",
    tileBgClass: "bg-primary-50",
    tileTextClass: "text-primary-600",
  },
  surrounding_rectangle: {
    iconName: "Frame",
    tileBgClass: "bg-sun-50",
    tileTextClass: "text-sun-800",
  },
};

/**
 * Curated 3-5 basic prop keys displayed directly inside ObjectCard per ObjectType (§5.14).
 * Note: `area` uses a dedicated bespoke layout matching `step1.png`, and `style.color` is
 * shown at top for all visual objects (all types except `value_tracker`).
 */
export function getBasicPropKeys(obj: SceneObject): string[] {
  switch (obj.type) {
    case "math_tex":
      return ["latex", "fontSize"];
    case "text":
      return ["content", "fontSize", "weight"];
    case "axes":
      return ["xRange", "yRange", "includeNumbers"];
    case "function_plot":
      return ["expression", "strokeWidth"];
    case "area":
      return ["opacity", "xMin", "xMax", "trackerId"];
    case "value_tracker":
      return ["initialValue", "min", "max", "step"];
    case "circle":
      return ["radius", "fillOpacity", "strokeWidth"];
    case "rectangle":
      return ["width", "height", "cornerRadius", "fillOpacity"];
    case "arrow":
      return ["start", "end", "strokeWidth"];
    case "line":
      return obj.props.mode === "tangent"
        ? ["mode", "functionPlotId", "trackerId", "tangentLength", "dashed"]
        : ["mode", "start", "end", "dashed", "strokeWidth"];
    case "dot":
      return obj.props.axesId
        ? ["radius", "axesId", "dataCoords", "functionPlotId", "trackerId"]
        : ["radius", "axesId"];
    case "brace":
      return ["targetId", "direction", "label"];
    case "number_line":
      return ["xRange", "length", "includeNumbers"];
    case "surrounding_rectangle":
      return ["targetId", "buff", "cornerRadius"];
    default:
      return [];
  }
}
