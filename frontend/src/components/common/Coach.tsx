import React from "react";

export type CoachTail = "left" | "right" | "top" | "bottom" | "none";

export interface CoachProps {
  title?: React.ReactNode;
  children?: React.ReactNode;
  /** Convenience alias for `children`. */
  body?: React.ReactNode;
  tail?: CoachTail;
  dismissLabel?: string;
  onDismiss?: () => void;
  className?: string;
  style?: React.CSSProperties;
}

const TAIL_CLASSES: Record<Exclude<CoachTail, "none">, string> = {
  left: "-left-[7px] top-[22px]",
  right: "-right-[7px] top-[22px]",
  top: "left-6 -top-[7px]",
  bottom: "left-6 -bottom-[7px]",
};

/**
 * Onboarding coach mark bubble (`role="status"`) in dark ink with lavender
 * accent title and directional tail (§4.4, §5.20, §8.3; design-a/index.html L255-257).
 */
export const Coach: React.FC<CoachProps> = ({
  title,
  children,
  body,
  tail = "left",
  dismissLabel,
  onDismiss,
  className = "",
  style,
}) => {
  return (
    <div
      role="status"
      style={style}
      className={`relative z-coach bg-ms-ink text-white rounded-[16px] px-3.5 py-3 shadow-ms-3 text-[13.5px] leading-[1.5] max-w-[260px] animate-ms-pop ${className}`}
    >
      {tail !== "none" ? (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute w-[14px] h-[14px] bg-ms-ink rotate-45 rounded-[2px] ${TAIL_CLASSES[tail]}`}
        />
      ) : null}

      {title ? (
        <div className="font-bold text-[#D9D2FF] mb-0.5">{title}</div>
      ) : null}

      <div className="text-white/95">{children ?? body}</div>

      {dismissLabel && onDismiss ? (
        <div className="mt-2.5 flex justify-end">
          <button
            type="button"
            onClick={onDismiss}
            className="h-7 px-3 rounded-full bg-white/15 hover:bg-white/25 text-white text-[12px] font-bold transition-colors"
          >
            {dismissLabel}
          </button>
        </div>
      ) : null}
    </div>
  );
};
