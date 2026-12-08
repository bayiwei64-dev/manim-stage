import { useEffect, useState } from "react";

export type ViewportTier = "wide" | "reference" | "compact" | "narrow";

export interface BreakpointState {
  width: number;
  height: number;
  /** >= 1680px width (e.g. 1920x1080) */
  isWide: boolean;
  /** <= 1280px width OR < 900px height (vertical/horizontal compression) */
  isCompact: boolean;
  /** < 1180px width (drawer auto-collapses into rail overlay) */
  isNarrow: boolean;
  /** < 900px height (vertical compression independent of width) */
  isShortHeight: boolean;
  tier: ViewportTier;
  /** Computed layout metrics matching DESIGN_SPEC.md §3.1-§3.2 */
  metrics: {
    topBarHeight: number;
    stepBarHeight: number;
    drawerWidth: number;
    objectCardWidth: number;
    actionCardWidth: number;
    storyboardCompactHeight: number;
    storyboardExpandedHeight: number;
    blockArtHeight: number;
    /** At <= 1280w or < 900h, floating cards overlay the stage edge instead of reserving a lane */
    cardOverlaysStage: boolean;
  };
}

function readViewport(): { width: number; height: number } {
  if (typeof window === "undefined") {
    return { width: 1440, height: 900 };
  }
  return {
    width: window.innerWidth,
    height: window.innerHeight,
  };
}

export function computeBreakpointState(
  width: number,
  height: number
): BreakpointState {
  const isNarrow = width < 1180;
  const isShortHeight = height < 900;
  const isCompact = width <= 1280 || isShortHeight;
  const isWide = width >= 1680 && !isShortHeight;

  const tier: ViewportTier = isNarrow
    ? "narrow"
    : isCompact
    ? "compact"
    : isWide
    ? "wide"
    : "reference";

  const metrics = isWide
    ? {
        topBarHeight: 56,
        stepBarHeight: 76,
        drawerWidth: 300,
        objectCardWidth: 280,
        actionCardWidth: 336,
        storyboardCompactHeight: 200,
        storyboardExpandedHeight: 348,
        blockArtHeight: 88,
        cardOverlaysStage: false,
      }
    : isCompact
    ? {
        topBarHeight: 52,
        stepBarHeight: 60,
        drawerWidth: 248,
        objectCardWidth: 254,
        actionCardWidth: 320,
        storyboardCompactHeight: 140,
        storyboardExpandedHeight: 260,
        blockArtHeight: 56,
        cardOverlaysStage: width <= 1280,
      }
    : {
        topBarHeight: 56,
        stepBarHeight: 76,
        drawerWidth: 276,
        objectCardWidth: 254,
        actionCardWidth: 336,
        storyboardCompactHeight: 184,
        storyboardExpandedHeight: 338,
        blockArtHeight: 78,
        cardOverlaysStage: false,
      };

  return {
    width,
    height,
    isWide,
    isCompact,
    isNarrow,
    isShortHeight,
    tier,
    metrics,
  };
}

/**
 * Tracks viewport dimensions and exposes Concept A responsive breakpoint flags
 * and region sizes (§3.2). Throttled via requestAnimationFrame.
 */
export function useBreakpoint(): BreakpointState {
  const [state, setState] = useState<BreakpointState>(() => {
    const vp = readViewport();
    return computeBreakpointState(vp.width, vp.height);
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    let rafId = 0;

    const onResize = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const vp = readViewport();
        setState((prev) =>
          prev.width === vp.width && prev.height === vp.height
            ? prev
            : computeBreakpointState(vp.width, vp.height)
        );
      });
    };

    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      window.removeEventListener("resize", onResize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return state;
}
