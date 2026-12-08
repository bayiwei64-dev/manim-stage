import React, { useCallback, useEffect, useId, useRef, useState } from "react";

export type TooltipSide = "top" | "bottom" | "left" | "right";

export interface TooltipProps {
  content: React.ReactNode;
  shortcut?: string;
  side?: TooltipSide;
  delay?: number;
  disabled?: boolean;
  children: React.ReactNode;
  className?: string;
}

const POSITION_CLASSES: Record<TooltipSide, string> = {
  top: "bottom-full left-1/2 -translate-x-1/2 mb-2",
  bottom: "top-full left-1/2 -translate-x-1/2 mt-2",
  left: "right-full top-1/2 -translate-y-1/2 mr-2",
  right: "left-full top-1/2 -translate-y-1/2 ml-2",
};

/**
 * Lightweight hover/focus tooltip primitive (§5.20).
 * Supports Escape dismissal and optional keyboard shortcut badge.
 */
export const Tooltip: React.FC<TooltipProps> = ({
  content,
  shortcut,
  side = "top",
  delay = 280,
  disabled = false,
  children,
  className = "",
}) => {
  const [visible, setVisible] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tooltipId = useId();

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const show = useCallback(() => {
    if (disabled || !content) return;
    clearTimer();
    if (delay <= 0) {
      setVisible(true);
    } else {
      timerRef.current = setTimeout(() => setVisible(true), delay);
    }
  }, [clearTimer, content, delay, disabled]);

  const hide = useCallback(() => {
    clearTimer();
    setVisible(false);
  }, [clearTimer]);

  useEffect(() => {
    return clearTimer;
  }, [clearTimer]);

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") hide();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visible, hide]);

  return (
    <span
      className={`relative inline-flex ${className}`}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      aria-describedby={visible ? tooltipId : undefined}
    >
      {children}
      {visible && content ? (
        <span
          id={tooltipId}
          role="tooltip"
          className={`pointer-events-none absolute ${POSITION_CLASSES[side]} z-coach bg-ms-ink text-white text-[12px] font-medium px-2.5 py-1.5 rounded-ms-xs shadow-ms-2 whitespace-nowrap inline-flex items-center gap-2 animate-ms-pop`}
        >
          <span>{content}</span>
          {shortcut ? (
            <kbd className="font-mono text-[10.5px] px-1.5 py-0.5 rounded bg-white/15 text-[#D9D2FF]">
              {shortcut}
            </kbd>
          ) : null}
        </span>
      ) : null}
    </span>
  );
};
