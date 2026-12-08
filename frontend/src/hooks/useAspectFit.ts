import { useEffect, useMemo, useRef, useState } from "react";
import type React from "react";
import type { AspectRatio } from "../core";

export interface AspectFitOptions {
  /** Target aspect ratio (width / height), e.g. 16 / 9, 9 / 16, or 1. */
  aspectRatio: number;
  /** Optional width to subtract from the measured container (e.g., card lane + gap). */
  reserveWidth?: number;
  /** Optional height to subtract from the measured container (e.g., player bar). */
  reserveHeight?: number;
  /** Optional external container ref to observe instead of the hook's internal ref. */
  externalRef?: React.RefObject<HTMLElement | null>;
}

export interface AspectFitResult {
  containerRef: React.RefObject<HTMLDivElement>;
  containerSize: { w: number; h: number };
  fittedSize: { w: number; h: number };
  fittedStyle: React.CSSProperties;
}

export function aspectRatioToNumber(ratio: AspectRatio): number {
  switch (ratio) {
    case "9:16":
      return 9 / 16;
    case "1:1":
      return 1;
    case "16:9":
    default:
      return 16 / 9;
  }
}

/**
 * Observes a container via ResizeObserver and computes the largest width/height
 * matching `aspectRatio` that fits inside the available space.
 * Extracted from VideoPlayer.tsx L128-161 for shared use by Stage and VideoPlayer.
 */
export function useAspectFit({
  aspectRatio,
  reserveWidth = 0,
  reserveHeight = 0,
  externalRef,
}: AspectFitOptions): AspectFitResult {
  const internalRef = useRef<HTMLDivElement>(null);
  const targetRef = externalRef ?? internalRef;

  const [containerSize, setContainerSize] = useState<{ w: number; h: number }>({
    w: 0,
    h: 0,
  });

  useEffect(() => {
    const el = targetRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      setContainerSize((prev) =>
        Math.abs(prev.w - rect.width) > 0.5 ||
        Math.abs(prev.h - rect.height) > 0.5
          ? { w: rect.width, h: rect.height }
          : prev
      );
    };

    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [targetRef]);

  const { fittedSize, fittedStyle } = useMemo<{
    fittedSize: { w: number; h: number };
    fittedStyle: React.CSSProperties;
  }>(() => {
    const safeRatio =
      Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 16 / 9;
    const availW = Math.max(0, containerSize.w - reserveWidth);
    const availH = Math.max(0, containerSize.h - reserveHeight);

    if (availW <= 0 || availH <= 0) {
      return {
        fittedSize: { w: 0, h: 0 },
        fittedStyle: { width: "100%", height: "100%" },
      };
    }

    const containerRatio = availW / availH;
    const w =
      containerRatio > safeRatio ? availH * safeRatio : availW;
    const h =
      containerRatio > safeRatio ? availH : availW / safeRatio;

    return {
      fittedSize: { w, h },
      fittedStyle: { width: `${w}px`, height: `${h}px` },
    };
  }, [containerSize.w, containerSize.h, aspectRatio, reserveWidth, reserveHeight]);

  return {
    containerRef: internalRef,
    containerSize,
    fittedSize,
    fittedStyle,
  };
}
