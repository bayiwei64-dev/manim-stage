import type { AspectRatio, FrameBounds } from "../ir/types";

const FRAME_BOUNDS_MAP: Record<AspectRatio, FrameBounds> = {
  "16:9": {
    width: 128 / 9,
    height: 8,
    halfW: 64 / 9,
    halfH: 4,
  },
  "9:16": {
    width: 4.5,
    height: 8,
    halfW: 2.25,
    halfH: 4,
  },
  "1:1": {
    width: 8,
    height: 8,
    halfW: 4,
    halfH: 4,
  },
};

/**
 * Returns exact Manim world-coordinate frame bounds matching Manim CE v0.22.1
 * with 1:1 square pixels (`frame_height = 8.0`).
 */
export function getFrameBounds(aspectRatio: AspectRatio = "16:9"): FrameBounds {
  return FRAME_BOUNDS_MAP[aspectRatio] ?? FRAME_BOUNDS_MAP["16:9"];
}
