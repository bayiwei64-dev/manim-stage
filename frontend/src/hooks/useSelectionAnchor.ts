import { useCallback, useEffect, useRef, useState } from "react";
import type React from "react";

export type FloatingCardMode = "object" | "action" | "wait" | "error" | "none";

export interface UseSelectionAnchorOptions {
  mode: FloatingCardMode;
  stageRowRef: React.RefObject<HTMLElement | null>;
  stageFrameRef: React.RefObject<HTMLElement | null>;
  /** Viewport DOMRect of selected canvas object (or faulty object), or null if non-visual/unknown. */
  selectionRect: DOMRect | null;
  /** Selected action ID for bottom-tail column tracking in Step 2. */
  selectedActionId?: string | null;
  /** Selected step ID for WaitCard bottom-tail tracking. */
  selectedStepId?: string | null;
  /** Card width in pixels (from useBreakpoint metrics). */
  cardWidth: number;
  /** When true (<=1280px), card overlays stage edge instead of reserving a right-side lane. */
  cardOverlaysStage: boolean;
  /** While dragging an object on canvas, freezes card position & hides directional tail. */
  isDragging: boolean;
}

export interface SelectionAnchorResult {
  /** True when card renders inside the adjacent right-side lane beside the dark stage frame. */
  inLane: boolean;
  /** Horizontal offset (px relative to stageRowRef) when inLane === false. */
  left?: number;
  /** Vertical offset (px relative to lane top or stageRowRef top). */
  top: number;
  /** Bottom offset (px relative to stageRowRef bottom) when docked above Storyboard in Step 2. */
  bottom?: number;
  /** Directional tail orientation. */
  tail: "left" | "right" | "bottom" | "none";
  /** Offset (px) of tail center along that edge (from top for left/right, from left for bottom). */
  tailOffset: number;
  /** Maximum card height so it scrolls internally without ever clipping. */
  maxHeight: number;
}

const DEFAULT_ANCHOR: SelectionAnchorResult = {
  inLane: true,
  top: 0,
  tail: "none",
  tailOffset: 40,
  maxHeight: 520,
};

function clampVal(v: number, lo: number, hi: number): number {
  if (hi < lo) return lo;
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Computes rAF-throttled floating card placement & directional tail alignment (§5.13):
 * - Object / Error card at >1280px: sits in the adjacent right-side lane right beside the
 *   fitted stage frame (works identically for 16:9, 9:16, and 1:1) with a left-pointing tail
 *   aligned to the selected object's vertical center.
 * - Object / Error card at <=1280px: overlays the stage edge opposite the object's center.
 * - Action / Wait card (Step 2): floats cleanly near the bottom of the stage area with a
 *   bottom-pointing tail aligned horizontally over the selected Storyboard chip/column.
 * - Freezes card position and hides tail while `isDragging` is true so 60fps drag never jitters.
 */
export function useSelectionAnchor({
  mode,
  stageRowRef,
  stageFrameRef,
  selectionRect,
  selectedActionId,
  selectedStepId,
  cardWidth,
  cardOverlaysStage,
  isDragging,
}: UseSelectionAnchorOptions): SelectionAnchorResult {
  const [anchor, setAnchor] = useState<SelectionAnchorResult>(DEFAULT_ANCHOR);
  const frozenRef = useRef<SelectionAnchorResult>(DEFAULT_ANCHOR);

  const compute = useCallback((): SelectionAnchorResult => {
    const rowEl = stageRowRef.current;
    if (!rowEl || mode === "none") {
      return DEFAULT_ANCHOR;
    }

    const rowRect = rowEl.getBoundingClientRect();
    const rowW = Math.max(200, rowRect.width);
    const rowH = Math.max(180, rowRect.height);
    const maxHeight = Math.max(220, rowH - 8);

    // Wide / Reference (>1280): render ALL floating cards (Object, Error, Action, Wait)
    // in the dedicated adjacent right-side lane so 100% of the dark stage stays unobstructed!
    const estimatedCardH = Math.min(
      maxHeight,
      mode === "error" ? 280 : mode === "wait" ? 240 : mode === "action" ? 360 : 420
    );

    if (!cardOverlaysStage) {
      if (!selectionRect || selectionRect.height <= 0 || mode === "wait") {
        return {
          inLane: true,
          top: 4,
          tail: "none",
          tailOffset: 44,
          maxHeight,
        };
      }

      const selCenterY =
        selectionRect.top + selectionRect.height / 2 - rowRect.top;
      const desiredTop = clampVal(
        selCenterY - Math.min(120, estimatedCardH * 0.35),
        4,
        Math.max(4, rowH - estimatedCardH)
      );
      const tailOffset = clampVal(
        selCenterY - desiredTop,
        30,
        Math.max(30, estimatedCardH - 36)
      );

      return {
        inLane: true,
        top: desiredTop,
        tail: "left",
        tailOffset,
        maxHeight,
      };
    }

    // Compact (<=1280px): Step 2 ActionCard/WaitCard float near bottom aligned to Storyboard chip
    if (mode === "action" || mode === "wait") {
      let targetRect: DOMRect | null = null;
      if (mode === "action" && selectedActionId && typeof document !== "undefined") {
        const chipEl = document.querySelector(
          `[data-action-id="${CSS.escape(selectedActionId)}"]`
        );
        if (chipEl) targetRect = chipEl.getBoundingClientRect();
      } else if (mode === "wait" && selectedStepId && typeof document !== "undefined") {
        const colEl = document.querySelector(
          `[data-step-id="${CSS.escape(selectedStepId)}"]`
        );
        if (colEl) targetRect = colEl.getBoundingClientRect();
      }

      const effectiveW = Math.min(cardWidth, Math.max(220, rowW - 16));
      if (targetRect && targetRect.width > 0) {
        const targetCenterX = targetRect.left + targetRect.width / 2 - rowRect.left;
        const left = clampVal(
          targetCenterX - effectiveW / 2,
          8,
          Math.max(8, rowW - effectiveW - 8)
        );
        const tailOffset = clampVal(targetCenterX - left, 28, effectiveW - 28);
        const targetVisible =
          targetRect.right >= rowRect.left && targetRect.left <= rowRect.right;
        return {
          inLane: false,
          left,
          top: 0,
          bottom: 4,
          tail: targetVisible ? "bottom" : "none",
          tailOffset,
          maxHeight: Math.min(maxHeight, 340),
        };
      }

      return {
        inLane: false,
        left: Math.max(8, rowW - effectiveW - 8),
        top: 0,
        bottom: 4,
        tail: "none",
        tailOffset: effectiveW / 2,
        maxHeight: Math.min(maxHeight, 340),
      };
    }

    // Compact (<=1280px): Object/Error card overlays stage edge opposite the selected object's center
    const effectiveW = Math.min(cardWidth, Math.max(220, rowW - 16));
    const frameRect = stageFrameRef.current?.getBoundingClientRect() ?? rowRect;

    if (!selectionRect || selectionRect.width <= 0) {
      return {
        inLane: false,
        left: Math.max(8, rowW - effectiveW - 8),
        top: 8,
        tail: "none",
        tailOffset: 44,
        maxHeight: maxHeight - 8,
      };
    }

    const selCenterX = selectionRect.left + selectionRect.width / 2;
    const frameCenterX = frameRect.left + frameRect.width / 2;
    const placeOnLeft = selCenterX > frameCenterX + 40;

    const left = placeOnLeft
      ? 8
      : Math.max(8, rowW - effectiveW - 8);
    const selCenterY =
      selectionRect.top + selectionRect.height / 2 - rowRect.top;
    const top = clampVal(
      selCenterY - Math.min(110, estimatedCardH * 0.35),
      8,
      Math.max(8, rowH - estimatedCardH - 8)
    );
    const tailOffset = clampVal(
      selCenterY - top,
      28,
      Math.max(28, estimatedCardH - 36)
    );

    return {
      inLane: false,
      left,
      top,
      tail: placeOnLeft ? "right" : "left",
      tailOffset,
      maxHeight: maxHeight - 8,
    };
  }, [
    mode,
    stageRowRef,
    stageFrameRef,
    selectionRect,
    selectedActionId,
    selectedStepId,
    cardWidth,
    cardOverlaysStage,
  ]);

  useEffect(() => {
    if (isDragging) return;
    let rafId = window.requestAnimationFrame(() => {
      const next = compute();
      frozenRef.current = next;
      setAnchor(next);
    });

    const handleRelayout = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        const next = compute();
        frozenRef.current = next;
        setAnchor(next);
      });
    };

    window.addEventListener("resize", handleRelayout, { passive: true });
    // Listen to capture-phase scroll events so storyboard horizontal scrolling updates ActionCard tail
    window.addEventListener("scroll", handleRelayout, {
      passive: true,
      capture: true,
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleRelayout);
      window.removeEventListener("scroll", handleRelayout, { capture: true });
    };
  }, [compute, isDragging]);

  if (isDragging) {
    return {
      ...frozenRef.current,
      tail: "none",
    };
  }

  return anchor;
}
