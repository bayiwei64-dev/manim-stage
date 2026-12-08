import {
  ANIMATION_LIST,
  objectRegistry,
  type AnimationDescriptor,
  type AnimationType,
  type SceneObject,
} from "../../core";

/**
 * Legacy dark-theme badge color map retained for backward compatibility with
 * TimelinePanel until Phase 10 cleanup (§5.24).
 */
export const ANIM_BADGE_CLASSES: Record<AnimationType, string> = {
  write: "text-sky-300 bg-sky-500/15 border-sky-400/25",
  create: "text-sky-300 bg-sky-500/15 border-sky-400/25",
  fade_in: "text-emerald-300 bg-emerald-500/15 border-emerald-400/25",
  grow_from_center: "text-emerald-300 bg-emerald-500/15 border-emerald-400/25",
  transform_matching_tex:
    "text-violet-300 bg-violet-500/15 border-violet-400/30",
  indicate: "text-amber-300 bg-amber-500/15 border-amber-400/30",
  circumscribe: "text-amber-300 bg-amber-500/15 border-amber-400/30",
  move_to: "text-cyan-300 bg-cyan-500/15 border-cyan-400/25",
  shift: "text-cyan-300 bg-cyan-500/15 border-cyan-400/25",
  scale: "text-indigo-300 bg-indigo-500/15 border-indigo-400/30",
  set_color: "text-fuchsia-300 bg-fuchsia-500/15 border-fuchsia-400/30",
  set_value: "text-purple-200 bg-purple-500/20 border-purple-400/40",
  fade_out: "text-rose-300 bg-rose-500/15 border-rose-400/30",
};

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

/** Convenience lookup by objectId against a list or Map of objects. */
export function getCompatibleAnimsById(
  objects: ReadonlyArray<SceneObject> | ReadonlyMap<string, SceneObject>,
  objectId: string
): AnimationDescriptor[] {
  const target =
    objects instanceof Map
      ? objects.get(objectId)
      : (objects as ReadonlyArray<SceneObject>).find((o) => o.id === objectId);
  return getCompatibleAnimsForObject(target);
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
