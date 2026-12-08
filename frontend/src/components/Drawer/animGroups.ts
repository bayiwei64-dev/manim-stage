import type { AnimationType } from "../../core";
import type { MessageKey } from "../../i18n/messages";

export type AnimTabId = "enter" | "emphasis" | "motion" | "exit";

export interface AnimTabDef {
  id: AnimTabId;
  labelKey: MessageKey;
  types: readonly AnimationType[];
}

/**
 * UI-only tab grouping for AnimationDrawer (§5.8).
 * Compatibility filtering is always applied on top via `getCompatibleAnimsForObject`.
 */
export const ANIM_TABS: readonly AnimTabDef[] = [
  {
    id: "enter",
    labelKey: "animTabEnter",
    types: ["fade_in", "create", "write", "grow_from_center"],
  },
  {
    id: "emphasis",
    labelKey: "animTabEmphasis",
    types: ["indicate", "circumscribe", "set_color", "scale"],
  },
  {
    id: "motion",
    labelKey: "animTabMotion",
    types: ["move_to", "shift", "set_value", "transform_matching_tex"],
  },
  {
    id: "exit",
    labelKey: "animTabExit",
    types: ["fade_out"],
  },
] as const;

/** Short Manim class/method hint shown in mono beneath each animation card. */
export const ANIM_MONO_HINT: Record<AnimationType, string> = {
  fade_in: "FadeIn",
  create: "Create",
  write: "Write",
  grow_from_center: "GrowFromCenter",
  indicate: "Indicate",
  circumscribe: "Circumscribe",
  set_color: "set_color",
  scale: "scale",
  move_to: "move_to",
  shift: "shift",
  set_value: "set_value",
  transform_matching_tex: "TransformMatchingTex",
  fade_out: "FadeOut",
};
