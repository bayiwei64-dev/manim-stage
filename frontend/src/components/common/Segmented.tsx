import React, { useRef } from "react";

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  disabled?: boolean;
  title?: string;
}

export type SegmentedVariant = "warm" | "surface" | "tabs";
export type SegmentedSize = "sm" | "md";

export interface SegmentedProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  variant?: SegmentedVariant;
  size?: SegmentedSize;
  fullWidth?: boolean;
  "aria-label"?: string;
  /** Convenience alias for `aria-label`. */
  ariaLabel?: string;
  className?: string;
}

const CONTAINER_CLASSES: Record<SegmentedVariant, string> = {
  warm: "bg-[#F5ECE1] rounded-[11px] p-[3px] gap-0.5",
  surface: "bg-ms-surface shadow-ms-1 rounded-ms-sm p-[3px] gap-0.5",
  tabs: "bg-[#F7F1EA] rounded-[13px] p-1 gap-0.5",
};

function getItemClasses(
  variant: SegmentedVariant,
  size: SegmentedSize,
  selected: boolean
): string {
  const heightCls =
    variant === "tabs"
      ? "py-[7px] px-2.5 rounded-[10px] text-[13.5px] font-bold"
      : size === "sm"
      ? "h-[28px] px-2.5 rounded-ms-xs text-[12.5px] font-semibold"
      : "h-[30px] px-3 rounded-[9px] text-[13px] font-semibold";

  if (!selected) {
    return `${heightCls} text-ms-muted hover:text-ms-ink`;
  }

  if (variant === "surface") {
    return `${heightCls} bg-primary-50 text-primary-700`;
  }
  if (variant === "tabs") {
    return `${heightCls} bg-ms-surface text-primary-700 shadow-ms-1`;
  }
  return `${heightCls} bg-ms-surface text-ms-ink shadow-ms-1`;
}

/**
 * Accessible segmented control (`role="radiogroup"`) with arrow-key support
 * (§5.20 & §8.3). Matches TopBar 中/EN, StageToolbar 画布|视频, and Drawer tabs.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  variant = "warm",
  size = "sm",
  fullWidth = false,
  "aria-label": ariaLabelProp,
  ariaLabel,
  className = "",
}: SegmentedProps<T>) {
  const resolvedAriaLabel = ariaLabelProp ?? ariaLabel;
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const dir = e.key === "ArrowRight" ? 1 : -1;
    const len = options.length;
    for (let step = 1; step <= len; step++) {
      const nextIdx = (idx + dir * step + len) % len;
      const candidate = options[nextIdx];
      if (!candidate.disabled) {
        onChange(candidate.value);
        btnRefs.current[nextIdx]?.focus();
        break;
      }
    }
  };

  return (
    <div
      role="radiogroup"
      aria-label={resolvedAriaLabel}
      className={`inline-flex items-center select-none ${CONTAINER_CLASSES[variant]} ${
        fullWidth || variant === "tabs" ? "flex w-full" : ""
      } ${className}`}
    >
      {options.map((opt, idx) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            disabled={opt.disabled}
            title={opt.title}
            onClick={() => {
              if (!opt.disabled && opt.value !== value) {
                onChange(opt.value);
              }
            }}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all duration-fast ease-ms disabled:opacity-45 disabled:pointer-events-none ${
              fullWidth || variant === "tabs" ? "flex-1" : ""
            } ${getItemClasses(variant, size, selected)}`}
          >
            {opt.icon ? (
              <span className="shrink-0 inline-flex items-center" aria-hidden="true">
                {opt.icon}
              </span>
            ) : null}
            <span>{opt.label}</span>
            {opt.badge ? <span className="shrink-0">{opt.badge}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
