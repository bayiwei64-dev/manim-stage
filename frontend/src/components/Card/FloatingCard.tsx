import React, { useId } from "react";
import { X } from "lucide-react";
import { useI18n } from "../../i18n";
import { IconButton } from "../common";

export interface FloatingCardProps {
  /** Card title rendered in sticky header (16/800) */
  title: string;
  /** Subtitle line under title (12px muted) */
  subtitle?: string;
  /** Icon element inside the 38px pastel tile */
  icon: React.ReactNode;
  /** Tailwind background + text class for the 38px header icon tile */
  iconTileClass?: string;
  /** Width in px (from useBreakpoint metrics) */
  width: number;
  /** Max height in px so card body scrolls internally */
  maxHeight?: number;
  /** Directional pointer tail orientation */
  tail?: "left" | "right" | "bottom" | "none";
  /** Offset along edge in px */
  tailOffset?: number;
  /** Accent border variant for ErrorCard */
  tone?: "default" | "error";
  /** Called when clicking close button */
  onClose?: () => void;
  /** Optional footer slot pinned below scrollable body */
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Concept A contextual floating card shell (§5.13):
 * White surface, 22px radius, shadow-ms-2, sticky header with 38px pastel icon tile,
 * directional rotated-square tail, and internal scroll body.
 */
export const FloatingCard: React.FC<FloatingCardProps> = ({
  title,
  subtitle,
  icon,
  iconTileClass = "bg-primary-50 text-primary-600",
  width,
  maxHeight = 500,
  tail = "none",
  tailOffset = 44,
  tone = "default",
  onClose,
  footer,
  children,
  className = "",
  style,
}) => {
  const { t } = useI18n();
  const titleId = useId();

  const borderClass =
    tone === "error"
      ? "border-[1.5px] border-sun/65"
      : "border border-ms-line/90";

  const tailBorderClass =
    tone === "error" ? "border-sun/65" : "border-ms-line/90";

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      style={{
        width: `${width}px`,
        maxHeight: `${maxHeight}px`,
        ...style,
      }}
      className={`relative flex flex-col rounded-ms-xl bg-ms-surface shadow-ms-2 ${borderClass} animate-ms-pop pointer-events-auto ${className}`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Directional rotated-square tail */}
      {tail === "left" && (
        <span
          aria-hidden="true"
          style={{ top: `${tailOffset}px` }}
          className={`absolute -left-[7px] -translate-y-1/2 w-3.5 h-3.5 rotate-45 bg-ms-surface border-l border-b ${tailBorderClass} rounded-bl-[2px] pointer-events-none`}
        />
      )}
      {tail === "right" && (
        <span
          aria-hidden="true"
          style={{ top: `${tailOffset}px` }}
          className={`absolute -right-[7px] -translate-y-1/2 w-3.5 h-3.5 rotate-45 bg-ms-surface border-r border-t ${tailBorderClass} rounded-tr-[2px] pointer-events-none`}
        />
      )}
      {tail === "bottom" && (
        <span
          aria-hidden="true"
          style={{ left: `${tailOffset}px` }}
          className={`absolute -bottom-[7px] -translate-x-1/2 w-3.5 h-3.5 rotate-45 bg-ms-surface border-r border-b ${tailBorderClass} rounded-br-[2px] pointer-events-none`}
        />
      )}

      {/* Sticky Header */}
      <div className="shrink-0 flex items-center gap-2.5 px-4 pt-3.5 pb-2.5">
        <div
          className={`w-[38px] h-[38px] rounded-ms-sm flex items-center justify-center shrink-0 ${iconTileClass}`}
        >
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <h3
            id={titleId}
            className="text-[15.5px] font-extrabold text-ms-ink leading-tight truncate"
          >
            {title}
          </h3>
          {subtitle && (
            <p className="text-[12px] text-ms-muted leading-snug truncate mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
        {onClose && (
          <IconButton
            label={t("closeBtn")}
            size="sm"
            onClick={onClose}
            className="shrink-0 -mr-1"
          >
            <X className="w-4 h-4" />
          </IconButton>
        )}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-3.5 space-y-3">
        {children}
      </div>

      {/* Optional Footer */}
      {footer && (
        <div className="shrink-0 px-4 py-2.5 border-t border-ms-line/80 bg-ms-surface-2/70 rounded-b-ms-xl">
          {footer}
        </div>
      )}
    </div>
  );
};
