import React from "react";
import { AlertCircle, Lightbulb } from "lucide-react";

export type HintChipTone = "default" | "sun";

export interface HintChipProps {
  children: React.ReactNode;
  tone?: HintChipTone;
  icon?: React.ReactNode;
  dismissLabel?: string;
  onDismiss?: () => void;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

/**
 * Contextual pill hint bar shown above the stage (§5.11, §5.18, §5.20, §8.3).
 * Uses `role="status"` and matches `.hintchip` from design-a/index.html L142-145.
 */
export const HintChip: React.FC<HintChipProps> = ({
  children,
  tone = "default",
  icon,
  dismissLabel,
  onDismiss,
  actionLabel,
  onAction,
  className = "",
}) => {
  const isSun = tone === "sun";

  return (
    <div
      role="status"
      className={`h-9 rounded-full inline-flex items-center gap-[9px] pl-2.5 pr-2 text-[13.5px] whitespace-nowrap max-w-full shadow-ms-1 ${
        isSun
          ? "bg-sun-50 text-sun-800 border border-sun/45"
          : "bg-ms-surface text-ms-ink"
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`w-6 h-6 rounded-full grid place-items-center shrink-0 ${
          isSun ? "bg-sun/25 text-sun-800" : "bg-sun-50 text-[#B07A0C]"
        }`}
      >
        {icon ??
          (isSun ? (
            <AlertCircle className="w-3.5 h-3.5" />
          ) : (
            <Lightbulb className="w-3.5 h-3.5" />
          ))}
      </span>

      <span className="truncate leading-none">{children}</span>

      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="h-6 px-2.5 rounded-full bg-primary-50 text-primary-600 text-[12.5px] font-bold hover:bg-[#E4DCFF] transition-colors shrink-0"
        >
          {actionLabel}
        </button>
      ) : null}

      {dismissLabel && onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          className={`h-6 px-2.5 rounded-full text-[12.5px] font-bold transition-colors shrink-0 ${
            isSun
              ? "bg-white/75 text-sun-800 hover:bg-white"
              : "bg-primary-50 text-primary-600 hover:bg-[#E4DCFF]"
          }`}
        >
          {dismissLabel}
        </button>
      ) : null}
    </div>
  );
};
