import {
  ANIMATION_LIST,
  objectRegistry,
  type AnimationDescriptor,
  type AnimationType,
  type SceneObject,
} from "../../core";

/**
 * Concept A light-theme pastel badge styling (WCAG AA contrast per §8.1).
 */
export const ANIM_LIGHT_BADGE_CLASSES: Record<AnimationType, string> = {
  write: "text-sky2-700 bg-sky2-50 border-sky2/40",
  create: "text-sky2-700 bg-sky2-50 border-sky2/40",
  fade_in: "text-mint-700 bg-mint-50 border-mint/35",
  grow_from_center: "text-mint-700 bg-mint-50 border-mint/35",
  transform_matching_tex: "text-primary-700 bg-primary-50 border-primary-ring",
  indicate: "text-sun-800 bg-sun-50 border-sun/45",
  circumscribe: "text-sun-800 bg-sun-50 border-sun/45",
  move_to: "text-sky2-700 bg-sky2-50 border-sky2/40",
  shift: "text-sky2-700 bg-sky2-50 border-sky2/40",
  scale: "text-primary-700 bg-primary-50 border-primary-ring",
  set_color: "text-primary-700 bg-primary-50 border-primary-ring",
  set_value: "text-sun-800 bg-sun-50 border-sun/45",
  fade_out: "text-rose2-700 bg-rose2-50 border-rose2/35",
};

/**
 * Filters `ANIMATION_LIST` to animations compatible with `target`.
 * Non-visual objects (e.g. ValueTracker) only allow `set_value`; visual objects
 * never allow `set_value` and respect `allowedObjectTypes`.
 * Extracted verbatim from TimelinePanel.tsx L233-246 (§5.24).
 */
export function getCompatibleAnimsForObject(
  target: SceneObject | null | undefined
): AnimationDescriptor[] {
  if (!target) return ANIMATION_LIST;
  const isNonVisual = Boolean(objectRegistry[target.type]?.isNonVisual);
  return ANIMATION_LIST.filter((a) => {
    if (isNonVisual) return a.type === "set_value";
    if (a.type === "set_value") return false;
    if (!a.allowedObjectTypes) return true;
    return a.allowedObjectTypes.includes(target.type);
  });
}

/** Returns the default animation type to pre-select for a given object. */
export function getDefaultAnimForObject(
  target: SceneObject | null | undefined
): AnimationType {
  const compatible = getCompatibleAnimsForObject(target);
  if (compatible.length === 0) return "fade_in";
  if (target && objectRegistry[target.type]?.isNonVisual) {
    return "set_value";
  }
  const hasFadeIn = compatible.some((a) => a.type === "fade_in");
  return hasFadeIn ? "fade_in" : compatible[0].type;
}
