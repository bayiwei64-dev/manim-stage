import React from "react";

export type IconButtonVariant = "ghost" | "soft" | "line" | "danger" | "stage";
export type IconButtonSize = "xs" | "sm" | "md";

export interface IconButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> {
  /** Accessible label for screen readers (§5.20 & §8.3). Pass `aria-label` or `label`. */
  "aria-label"?: string;
  /** Alias for `aria-label`. */
  label?: string;
  variant?: IconButtonVariant;
  /** Alias for `variant`. */
  tone?: IconButtonVariant;
  size?: IconButtonSize;
  active?: boolean;
}

const SIZE_CLASSES: Record<IconButtonSize, string> = {
  xs: "w-7 h-7 rounded-[9px]",
  sm: "w-8 h-8 rounded-[10px]",
  md: "w-9 h-9 rounded-ms-sm",
};

function getVariantClasses(variant: IconButtonVariant, active: boolean): string {
  switch (variant) {
    case "soft":
      return active
        ? "bg-primary-50 text-primary-700 ring-[1.5px] ring-primary-ring"
        : "bg-primary-50 text-primary-600 hover:bg-[#E4DCFF]";
    case "line":
      return active
        ? "bg-primary-25 border-[1.5px] border-primary-ring text-primary-700"
        : "bg-ms-surface border-[1.5px] border-ms-line text-ms-muted hover:text-ms-ink hover:border-ms-line-strong";
    case "danger":
      return "bg-rose2-50 text-rose2-700 hover:bg-[#FFE3E3]";
    case "stage":
      return active
        ? "bg-white/20 text-white"
        : "bg-transparent text-slate-200 hover:bg-white/15 hover:text-white";
    case "ghost":
    default:
      return active
        ? "bg-[#F3EADF] text-ms-ink"
        : "bg-transparent text-ms-muted hover:bg-[#F3EADF] hover:text-ms-ink";
  }
}

/**
 * Square icon-only button primitive (default 36x36, r12) with mandatory
 * `aria-label` (§5.20 & §8.4).
 */
export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    {
      variant = "ghost",
      tone,
      size = "md",
      active = false,
      type = "button",
      className = "",
      children,
      title,
      label,
      "aria-label": ariaLabel,
      "aria-pressed": ariaPressed,
      ...rest
    },
    ref
  ) => {
    const resolvedLabel = ariaLabel ?? label ?? title ?? "";
    const resolvedVariant = tone ?? variant;
    return (
      <button
        ref={ref}
        type={type}
        aria-label={resolvedLabel}
        title={title ?? resolvedLabel}
        aria-pressed={ariaPressed ?? (active ? true : undefined)}
        className={`inline-grid place-items-center shrink-0 select-none transition-all duration-fast ease-ms active:scale-[0.95] disabled:opacity-45 disabled:pointer-events-none ${SIZE_CLASSES[size]} ${getVariantClasses(
          resolvedVariant,
          active
        )} ${className}`}
        {...rest}
      >
        {children}
      </button>
    );
  }
);

IconButton.displayName = "IconButton";
