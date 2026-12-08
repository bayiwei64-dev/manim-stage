import React from "react";
import { X } from "lucide-react";

export type ChipTone =
  | "neutral"
  | "primary"
  | "mint"
  | "sun"
  | "sky"
  | "peach"
  | "rose";

export interface ChipProps {
  children: React.ReactNode;
  tone?: ChipTone;
  selected?: boolean;
  /** Alias for `selected`. */
  active?: boolean;
  icon?: React.ReactNode;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onRemove?: () => void;
  removeLabel?: string;
  disabled?: boolean;
  title?: string;
  className?: string;
}

const TONE_CLASSES: Record<ChipTone, string> = {
  neutral: "bg-[#F7F1EA] text-ms-muted",
  primary:
    "bg-primary-50 text-primary-700 shadow-[inset_0_0_0_1.5px_var(--ms-primary-ring)]",
  mint: "bg-mint-50 text-mint-700",
  sun: "bg-sun-50 text-sun-800",
  sky: "bg-sky2-50 text-sky2-700",
  // §8.1: peach-700 bg with white text = 4.9:1 AA (never peach-700 on peach-50 <18px)
  peach: "bg-peach-700 text-white",
  rose: "bg-rose2-50 text-rose2-700",
};

const HOVER_CLASSES: Record<ChipTone, string> = {
  neutral: "hover:bg-[#EFE5D8] hover:text-ms-ink",
  primary: "hover:bg-[#E4DCFF]",
  mint: "hover:bg-[#D4F0E5]",
  sun: "hover:bg-[#FDEBC0]",
  sky: "hover:bg-[#D8E7FF]",
  peach: "hover:brightness-105",
  rose: "hover:bg-[#FFE3E3]",
};

/**
 * Pill chip primitive (30px high, WCAG AA contrast per §8.1 & §8.4).
 * Renders as a `<button>` when interactive (`onClick` supplied), otherwise a `<span>`.
 */
export const Chip: React.FC<ChipProps> = ({
  children,
  tone = "neutral",
  selected = false,
  active = false,
  icon,
  onClick,
  onRemove,
  removeLabel = "Remove",
  disabled = false,
  title,
  className = "",
}) => {
  const isSelected = Boolean(selected || active);
  const effectiveTone: ChipTone = isSelected ? "primary" : tone;
  const baseCls = `h-[30px] px-[11px] rounded-full text-[12.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap select-none transition-all duration-fast ease-ms ${TONE_CLASSES[effectiveTone]}`;

  if (onClick) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        aria-pressed={isSelected || undefined}
        title={title}
        className={`${baseCls} ${HOVER_CLASSES[effectiveTone]} active:scale-[0.97] disabled:opacity-45 disabled:pointer-events-none ${className}`}
      >
        {icon ? (
          <span className="shrink-0 inline-flex items-center" aria-hidden="true">
            {icon}
          </span>
        ) : null}
        <span>{children}</span>
      </button>
    );
  }

  return (
    <span title={title} className={`${baseCls} ${className}`}>
      {icon ? (
        <span className="shrink-0 inline-flex items-center" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span>{children}</span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          disabled={disabled}
          aria-label={removeLabel}
          className="ml-0.5 -mr-1 w-4 h-4 rounded-full inline-grid place-items-center hover:bg-black/10 transition-colors"
        >
          <X className="w-3 h-3" />
        </button>
      ) : null}
    </span>
  );
};
