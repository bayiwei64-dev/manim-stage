import React, { useCallback, useRef } from "react";
import { useI18n } from "../../i18n";

export interface PlayheadProps {
  playbackTime: number;
  totalDuration: number;
  /** Width (px) of the cards track area used for linear playhead mapping */
  trackWidth: number;
  /** Container ref of the cards strip so pointer drag calculates relative X accurately */
  trackRef: React.RefObject<HTMLDivElement | null>;
  onSeek: (time: number) => void;
}

/**
 * Concept A peach-700 draggable vertical playhead with pill time bubble (`step2.png`, §5.16 & §8):
 * Full keyboard slider accessibility (`role="slider"` + Left/Right arrow scrubbing).
 */
export const Playhead: React.FC<PlayheadProps> = ({
  playbackTime,
  totalDuration,
  trackWidth,
  trackRef,
  onSeek,
}) => {
  const { lang } = useI18n();
  const draggingRef = useRef(false);

  const safeTotal = Math.max(0.1, totalDuration);
  const clampedTime = Math.max(0, Math.min(safeTotal, playbackTime));
  const frac = clampedTime / safeTotal;
  const leftPx = Math.max(8, Math.min(Math.max(8, trackWidth - 8), frac * trackWidth));

  const seekFromClientX = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const x = clientX - rect.left;
      const nextFrac = Math.max(0, Math.min(1, x / rect.width));
      onSeek(Number((nextFrac * safeTotal).toFixed(2)));
    },
    [trackRef, safeTotal, onSeek]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    seekFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    seekFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      onSeek(Math.max(0, Number((clampedTime - 0.2).toFixed(2))));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      onSeek(Math.min(safeTotal, Number((clampedTime + 0.2).toFixed(2))));
    } else if (e.key === "Home") {
      e.preventDefault();
      onSeek(0);
    } else if (e.key === "End") {
      e.preventDefault();
      onSeek(safeTotal);
    }
  };

  if (totalDuration <= 0 || trackWidth <= 0) return null;

  const label = `${clampedTime.toFixed(1)}${lang === "en" ? "s" : " 秒"}`;

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={lang === "en" ? "Timeline playhead" : "时间轴播放头"}
      aria-valuemin={0}
      aria-valuemax={Number(safeTotal.toFixed(1))}
      aria-valuenow={Number(clampedTime.toFixed(1))}
      aria-valuetext={label}
      style={{ left: `${leftPx}px` }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onKeyDown={handleKeyDown}
      className="absolute top-0 bottom-0 z-20 -translate-x-1/2 w-5 flex flex-col items-center cursor-ew-resize touch-none group"
    >
      {/* Top pill bubble */}
      <div className="px-2 py-0.5 rounded-full bg-peach-700 text-white text-[10.5px] font-bold font-mono tabular-nums shadow-sm whitespace-nowrap group-hover:scale-105 transition-transform">
        {label}
      </div>
      {/* Vertical 2px peach-700 line */}
      <div className="w-[2px] flex-1 bg-peach-700/90 rounded-full" />
    </div>
  );
};
