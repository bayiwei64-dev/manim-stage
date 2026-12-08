import type { ObjectType } from "../../core";
import type { MessageKey } from "../../i18n/messages";

/** Top 6 most-used blocks displayed in BlockDrawer (§5.7). */
export const MOST_USED_BLOCKS: readonly ObjectType[] = [
  "math_tex",
  "text",
  "axes",
  "function_plot",
  "area",
  "value_tracker",
] as const;

/** 3 mini preview blocks shown in the "More blocks" row. */
export const MORE_BLOCKS_PREVIEW: readonly ObjectType[] = [
  "dot",
  "line",
  "circle",
] as const;

export interface BlockGroupDef {
  id: "text" | "graph" | "shape" | "callout";
  labelKey: MessageKey;
  types: readonly ObjectType[];
}

/**
 * UI-only block grouping for AllBlocksPanel (§5.7).
 * Does not modify core/registry categories or template filters.
 */
export const ALL_BLOCK_GROUPS: readonly BlockGroupDef[] = [
  {
    id: "text",
    labelKey: "blockGroupText",
    types: ["math_tex", "text"],
  },
  {
    id: "graph",
    labelKey: "blockGroupGraph",
    types: ["axes", "number_line", "function_plot", "area", "value_tracker"],
  },
  {
    id: "shape",
    labelKey: "blockGroupShape",
    types: ["circle", "rectangle", "arrow", "line"],
  },
  {
    id: "callout",
    labelKey: "blockGroupCallout",
    types: ["dot", "brace", "surrounding_rectangle"],
  },
] as const;

/** Pastel art backdrop colors matching design-a/index.html `BG`. */
export const BLOCK_ART_BG: Record<ObjectType, string> = {
  math_tex: "var(--ms-primary-50)",
  text: "var(--ms-peach-50)",
  axes: "var(--ms-mint-50)",
  function_plot: "var(--ms-sky-50)",
  area: "#E8F1FF",
  value_tracker: "var(--ms-sun-50)",
  dot: "var(--ms-rose-50)",
  line: "var(--ms-sun-50)",
  circle: "var(--ms-mint-50)",
  rectangle: "var(--ms-primary-50)",
  arrow: "var(--ms-peach-50)",
  brace: "var(--ms-sky-50)",
  number_line: "var(--ms-mint-50)",
  surrounding_rectangle: "var(--ms-sun-50)",
};

/** Optional mono technical subtitle displayed only where helpful (§5.7). */
export const BLOCK_MONO_HINT: Partial<Record<ObjectType, string>> = {
  value_tracker: "ValueTracker",
};
