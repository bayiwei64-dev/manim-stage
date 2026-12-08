import { clamp, type WorldBounds } from "../stageGeometry";
import type { DragHudState, FittedStageMetrics } from "./types";

export function computeFittedStage(
  outerW: number,
  outerH: number,
  frameW: number,
  frameH: number
): FittedStageMetrics {
  const targetRatio = frameW / frameH;
  if (outerW <= 0 || outerH <= 0) {
    return { w: 0, h: 0, pxPerUnit: 56 };
  }
  const containerRatio = outerW / outerH;
  const w = containerRatio > targetRatio ? outerH * targetRatio : outerW;
  const h = containerRatio > targetRatio ? outerH : outerW / targetRatio;
  return { w, h, pxPerUnit: h / frameH };
}

export function computeSelectionDomRect(
  svgRect: DOMRect,
  bounds: WorldBounds,
  halfW: number,
  halfH: number,
  frameW: number,
  frameH: number
): DOMRect | null {
  if (svgRect.width <= 0 || svgRect.height <= 0) return null;
  const leftFrac = (bounds.x - bounds.w / 2 + halfW) / frameW;
  const rightFrac = (bounds.x + bounds.w / 2 + halfW) / frameW;
  const topFrac = (halfH - (bounds.y + bounds.h / 2)) / frameH;
  const botFrac = (halfH - (bounds.y - bounds.h / 2)) / frameH;
  const x = svgRect.left + leftFrac * svgRect.width;
  const y = svgRect.top + topFrac * svgRect.height;
  const w = Math.max(8, (rightFrac - leftFrac) * svgRect.width);
  const h = Math.max(8, (botFrac - topFrac) * svgRect.height);
  return new DOMRect(x, y, w, h);
}

/**
 * Computes the quick-action toolbar anchor in outer wrapper pixels (outside
 * the fitted stage `overflow-hidden` so narrow 9:16 stages never clip it).
 */
export function computeToolbarPos(params: {
  selectedBounds: WorldBounds;
  outerW: number;
  outerH: number;
  fittedW: number;
  fittedH: number;
  offsetLeft: number;
  offsetTop: number;
  halfW: number;
  halfH: number;
  frameW: number;
  frameH: number;
}): { left: string; top: string; placeBelow: boolean } | null {
  const {
    selectedBounds,
    outerW,
    outerH,
    fittedW,
    fittedH,
    offsetLeft,
    offsetTop,
    halfW,
    halfH,
    frameW,
    frameH,
  } = params;
  if (outerW <= 0 || outerH <= 0 || fittedW <= 0 || fittedH <= 0) {
    return null;
  }
  const anchorXRaw =
    offsetLeft + ((selectedBounds.x + halfW) / frameW) * fittedW;
  const topEdgePx =
    offsetTop +
    ((halfH - (selectedBounds.y + selectedBounds.h / 2)) / frameH) * fittedH;
  const botEdgePx =
    offsetTop +
    ((halfH - (selectedBounds.y - selectedBounds.h / 2)) / frameH) * fittedH;

  const placeBelow = topEdgePx < 50;
  const anchorY = placeBelow
    ? Math.min(outerH - 42, botEdgePx + 10)
    : Math.max(42, topEdgePx - 10);

  const guardX = Math.min(196, Math.max(24, outerW / 2 - 8));
  const anchorX = clamp(anchorXRaw, guardX, outerW - guardX);

  return {
    left: `${anchorX.toFixed(1)}px`,
    top: `${anchorY.toFixed(1)}px`,
    placeBelow,
  };
}

export function computeDragHudPos(params: {
  dragHud: DragHudState;
  outerW: number;
  outerH: number;
  fittedW: number;
  fittedH: number;
  offsetLeft: number;
  offsetTop: number;
  halfW: number;
  halfH: number;
  frameW: number;
  frameH: number;
}): { left: string; top: string } | null {
  const {
    dragHud,
    outerW,
    outerH,
    fittedW,
    fittedH,
    offsetLeft,
    offsetTop,
    halfW,
    halfH,
    frameW,
    frameH,
  } = params;
  if (outerW <= 0 || outerH <= 0 || fittedW <= 0 || fittedH <= 0) {
    return null;
  }
  const rawX = offsetLeft + ((dragHud.worldX + halfW) / frameW) * fittedW;
  const rawY = offsetTop + ((halfH - dragHud.worldY) / frameH) * fittedH;
  const guardX = Math.min(120, Math.max(24, outerW / 2 - 8));
  return {
    left: `${clamp(rawX, guardX, outerW - guardX).toFixed(1)}px`,
    top: `${clamp(rawY - 14, 52, outerH - 24).toFixed(1)}px`,
  };
}
