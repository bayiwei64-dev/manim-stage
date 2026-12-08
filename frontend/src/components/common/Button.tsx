import React from "react";
import { Loader2 } from "lucide-react";

export type ButtonVariant = "primary" | "soft" | "line" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-ms-cta text-white shadow-ms-cta hover:brightness-[1.05] active:brightness-[0.97] active:scale-[0.985]",
  soft:
    "bg-primary-50 text-primary-700 hover:bg-[#E4DCFF] active:scale-[0.985]",
  line:
    "bg-ms-surface border-[1.5px] border-ms-line text-ms-ink hover:bg-ms-surface-2 hover:border-ms-line-strong active:scale-[0.985]",
  ghost:
    "bg-transparent text-ms-muted hover:bg-[#F3EADF] hover:text-ms-ink active:scale-[0.985]",
  danger:
    "bg-rose2-50 text-rose2-700 hover:bg-[#FFE3E3] active:scale-[0.985]",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-[34px] px-3 rounded-[11px] text-[13px] font-semibold gap-1.5",
  md: "h-[42px] px-4 rounded-ms-md text-[14px] font-bold gap-2",
  lg: "h-[52px] px-5 rounded-[16px] text-[16px] font-bold gap-2.5",
};

const SPINNER_SIZES: Record<ButtonSize, string> = {
  sm: "w-3.5 h-3.5",
  md: "w-4 h-4",
  lg: "w-[18px] h-[18px]",
};

/**
 * Concept A primary UI button primitive (§5.20).
 * Supports primary (CTA gradient), soft, line, ghost, and danger variants
 * with WCAG AA contrast (§8.1) and reduced-motion-safe loading spinner.
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "line",
      size = "md",
      loading = false,
      icon,
      rightIcon,
      fullWidth = false,
      disabled,
      type = "button",
      className = "",
      children,
      ...rest
    },
    ref
  ) => {
    const isDisabled = Boolean(disabled || loading);

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={`inline-flex items-center justify-center whitespace-nowrap select-none transition-all duration-fast ease-ms disabled:opacity-45 disabled:saturate-[0.6] disabled:pointer-events-none ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${
          fullWidth ? "w-full" : ""
        } ${className}`}
        {...rest}
      >
        {loading ? (
          <Loader2
            className={`${SPINNER_SIZES[size]} ms-spin shrink-0`}
            aria-hidden="true"
          />
        ) : icon ? (
          <span className="shrink-0 inline-flex items-center" aria-hidden="true">
            {icon}
          </span>
        ) : null}
        {children !== undefined && children !== null && (
          <span className="truncate">{children}</span>
        )}
        {rightIcon && !loading ? (
          <span className="shrink-0 inline-flex items-center" aria-hidden="true">
            {rightIcon}
          </span>
        ) : null}
      </button>
    );
  }
);

Button.displayName = "Button";
