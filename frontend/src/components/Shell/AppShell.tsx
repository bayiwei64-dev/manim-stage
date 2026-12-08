import React, { useEffect } from "react";
import { useBreakpoint } from "../../hooks/useBreakpoint";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";

export interface AppShellProps {
  topBar: React.ReactNode;
  stepBar: React.ReactNode;
  rail: React.ReactNode;
  drawer: React.ReactNode;
  stage: React.ReactNode;
  storyboard: React.ReactNode;
  /** Non-blocking overlays inside the main column (CodeDrawer, LogDrawer). */
  mainOverlays?: React.ReactNode;
  /** Expanded AllBlocksPanel overlay (476w) shown with a light scrim when allBlocksOpen. */
  expandedDrawer?: React.ReactNode;
  /** Current storyboard panel height in pixels (clamped 132-360). */
  storyboardHeight: number;
  onStoryboardResizeStart: (e: React.PointerEvent) => void;
  onStoryboardHeightReset: () => void;
  isResizingStoryboard?: boolean;
}

/**
 * Concept A responsive application grid shell (§3.1-§3.5).
 * Manages 1440 reference, >=1680 wide, <=1280/<900h compact, <1180 narrow overlay drawer,
 * expanded AllBlocksPanel scrim, focus mode, and storyboard vertical resizer.
 */
export const AppShell: React.FC<AppShellProps> = ({
  topBar,
  stepBar,
  rail,
  drawer,
  stage,
  storyboard,
  mainOverlays,
  expandedDrawer,
  storyboardHeight,
  onStoryboardResizeStart,
  onStoryboardHeightReset,
  isResizingStoryboard = false,
}) => {
  const bp = useBreakpoint();
  const focusMode = useWorkbenchStore((s) => s.focusMode);
  const drawerCollapsed = useWorkbenchStore((s) => s.drawerCollapsed);
  const setDrawerCollapsed = useWorkbenchStore((s) => s.setDrawerCollapsed);
  const allBlocksOpen = useWorkbenchStore((s) => s.allBlocksOpen);
  const setAllBlocksOpen = useWorkbenchStore((s) => s.setAllBlocksOpen);

  // §3.2: Auto-collapse drawer when entering narrow (<1180w) viewport
  useEffect(() => {
    if (bp.isNarrow && !drawerCollapsed) {
      setDrawerCollapsed(true);
    }
    // Only react when crossing into narrow mode
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bp.isNarrow]);

  const showOverlayDrawer = bp.isNarrow && !drawerCollapsed;
  const showInlineDrawer = !bp.isNarrow && !drawerCollapsed;
  const showScrim = allBlocksOpen || showOverlayDrawer;

  if (focusMode) {
    return (
      <div className="h-screen w-screen overflow-hidden flex flex-col bg-ms-bg text-ms-ink">
        <div className="shrink-0">{topBar}</div>
        <main className="flex-1 min-h-0 flex flex-col p-6 relative overflow-hidden">
          {stage}
          {mainOverlays}
        </main>
      </div>
    );
  }

  return (
    <div
      className={`h-screen w-screen overflow-hidden flex flex-col bg-ms-bg text-ms-ink ${
        isResizingStoryboard ? "cursor-row-resize select-none" : ""
      }`}
    >
      {/* TopBar */}
      <div className="shrink-0">{topBar}</div>

      {/* Main Content Container: StepBar + Workspace Grid */}
      <div
        className={`flex-1 min-h-0 flex flex-col ${
          bp.isCompact ? "px-3.5 pb-3 gap-2.5" : "px-5 pb-4 gap-3"
        }`}
      >
        {/* StepBar */}
        <div className="shrink-0">{stepBar}</div>

        {/* Workspace Row: Rail | Drawer | Main (Stage + Storyboard) */}
        <div className="flex-1 min-h-0 flex gap-3 relative">
          {/* Left IconRail */}
          <div className="w-[68px] shrink-0 h-full z-rail">{rail}</div>

          {/* Inline Drawer (regular / compact / wide viewports) */}
          {showInlineDrawer && !allBlocksOpen ? (
            <div
              id="drawer-panel"
              role="tabpanel"
              style={{ width: `${bp.metrics.drawerWidth}px` }}
              className="shrink-0 h-full z-panel min-h-0 transition-[width] duration-slow ease-ms"
            >
              {drawer}
            </div>
          ) : null}

          {/* Overlay Scrim for AllBlocksPanel (#more) or Narrow (<1180w) Overlay Drawer */}
          {showScrim ? (
            <div
              aria-hidden="true"
              onClick={() => {
                if (allBlocksOpen) setAllBlocksOpen(false);
                if (showOverlayDrawer) setDrawerCollapsed(true);
              }}
              className="fixed inset-0 bg-[rgba(43,37,64,0.14)] z-[14] transition-opacity duration-fast"
            />
          ) : null}

          {/* Narrow Overlay Drawer (<1180w) */}
          {showOverlayDrawer && !allBlocksOpen ? (
            <div
              id="drawer-panel"
              role="tabpanel"
              style={{ width: `${bp.metrics.drawerWidth}px` }}
              className="absolute left-[80px] top-0 bottom-0 z-drawer-x shadow-ms-3 rounded-ms-xl animate-ms-pop"
            >
              {drawer}
            </div>
          ) : null}

          {/* Expanded AllBlocksPanel (476w overlay over main area) */}
          {allBlocksOpen && expandedDrawer ? (
            <div
              id="drawer-panel"
              role="dialog"
              aria-modal="false"
              className="absolute left-[80px] top-0 bottom-0 w-[476px] max-w-[calc(100%-84px)] z-drawer-x animate-ms-pop"
            >
              {expandedDrawer}
            </div>
          ) : null}

          {/* Main Area: Stage + Resizer + Storyboard + Non-modal Overlays (CodeDrawer / LogDrawer) */}
          <main className="flex-1 min-w-0 min-h-0 flex flex-col relative">
            <div className="flex-1 min-h-0 flex flex-col relative">{stage}</div>

            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label="Resize storyboard"
              onPointerDown={onStoryboardResizeStart}
              onDoubleClick={onStoryboardHeightReset}
              className={`studio-resizer-y my-0.5 rounded-full ${
                isResizingStoryboard ? "studio-resizer-active" : ""
              }`}
            />

            <div
              style={{ height: `${storyboardHeight}px` }}
              className="shrink-0 min-h-0 relative"
            >
              {storyboard}
            </div>

            {mainOverlays}
          </main>
        </div>
      </div>
    </div>
  );
};
