import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  getVisibleObjectIdsAfterStep,
  type SceneDocument,
} from "../../core";
import { SchematicOverlay } from "../Stage/SchematicOverlay";

export interface SceneThumbProps {
  document: SceneDocument;
  stepIndex: number;
  /** Fixed pixel height, or `null` to fill parent flex container height */
  height?: number | null;
  className?: string;
}

/**
 * Memoized miniature Manim stage preview for a Storyboard shot (§5.16):
 * - Computes visible objects strictly after `stepIndex` via `getVisibleObjectIdsAfterStep`
 * - Lazily mounts via IntersectionObserver when scrolled into view
 * - Debounces rapid document updates (e.g. 60fps canvas dragging) by 250ms
 */
export const SceneThumb: React.FC<SceneThumbProps> = React.memo(
  ({ document, stepIndex, height = 62, className = "" }) => {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const [inView, setInView] = useState(true);
    const [debouncedDoc, setDebouncedDoc] = useState<SceneDocument>(document);

    useEffect(() => {
      const el = hostRef.current;
      if (!el || typeof IntersectionObserver === "undefined") {
        setInView(true);
        return;
      }
      const io = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (entry) setInView(entry.isIntersecting);
        },
        { rootMargin: "120px" }
      );
      io.observe(el);
      return () => io.disconnect();
    }, []);

    useEffect(() => {
      const timer = window.setTimeout(() => {
        setDebouncedDoc(document);
      }, 220);
      return () => window.clearTimeout(timer);
    }, [document]);

    const visibleIds = useMemo(
      () => getVisibleObjectIdsAfterStep(debouncedDoc, stepIndex),
      [debouncedDoc, stepIndex]
    );

    return (
      <div
        ref={hostRef}
        style={{
          ...(typeof height === "number" ? { height: `${height}px` } : {}),
          backgroundColor: debouncedDoc.settings.backgroundColor || "#0F172A",
        }}
        className={`w-full rounded-[10px] overflow-hidden relative select-none pointer-events-none ${className}`}
      >
        {inView ? (
          <SchematicOverlay
            document={debouncedDoc}
            selectedObjectId={null}
            overlayMode={false}
            interactive={false}
            compact
            fillContainer
            visibleObjectIds={visibleIds}
          />
        ) : (
          <div className="w-full h-full bg-ms-stage" />
        )}
      </div>
    );
  }
);

SceneThumb.displayName = "SceneThumb";
