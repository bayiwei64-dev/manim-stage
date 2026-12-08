import React, { useCallback, useEffect, useRef } from "react";

export interface PopoverProps {
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Convenience alias for closing the popover (`onOpenChange(false)`). */
  onClose?: () => void;
  /** Trigger element; receives click/keyboard handlers when rendered inline. */
  trigger?: React.ReactNode;
  /** Optional external trigger element ref for returning focus on Escape. */
  triggerRef?: React.RefObject<HTMLElement | null>;
  /** Alias for `triggerRef`. */
  anchorRef?: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
  align?: "start" | "end" | "center";
  side?: "bottom" | "top";
  /** Convenience combined placement string (e.g. "bottom-start", "bottom-end", "top-start"). */
  placement?: string;
  role?: "menu" | "dialog";
  "aria-label"?: string;
  width?: number | string;
  className?: string;
  panelClassName?: string;
}

const ALIGN_CLASSES: Record<"start" | "end" | "center", string> = {
  start: "left-0",
  end: "right-0",
  center: "left-1/2 -translate-x-1/2",
};

const SIDE_CLASSES: Record<"bottom" | "top", string> = {
  bottom: "top-full mt-1.5",
  top: "bottom-full mb-1.5",
};

/**
 * Accessible Popover / Menu container (§5.20 & §8.2-§8.3):
 * - Closes on Escape (returning focus to trigger) and outside pointerdown
 * - ArrowUp / ArrowDown / Home / End focus navigation for `role="menu"`
 * - Tab closes the popover naturally so focus moves to next page control
 */
export const Popover: React.FC<PopoverProps> = ({
  open,
  onOpenChange,
  onClose,
  trigger,
  triggerRef,
  anchorRef,
  children,
  align = "end",
  side = "bottom",
  placement,
  role = "menu",
  "aria-label": ariaLabel,
  width,
  className = "",
  panelClassName = "",
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const resolvedTriggerRef = triggerRef ?? anchorRef;

  const resolvedSide: "bottom" | "top" = placement?.startsWith("top")
    ? "top"
    : placement?.startsWith("bottom")
    ? "bottom"
    : side;
  const resolvedAlign: "start" | "end" | "center" = placement?.endsWith("start")
    ? "start"
    : placement?.endsWith("end")
    ? "end"
    : align;

  const closePopover = useCallback(() => {
    onOpenChange?.(false);
    onClose?.();
  }, [onOpenChange, onClose]);

  const restoreFocus = useCallback(() => {
    const ext = resolvedTriggerRef?.current;
    if (ext) {
      ext.focus();
      return;
    }
    const firstFocusable = wrapperRef.current?.querySelector<HTMLElement>(
      "button, [href], [tabindex]:not([tabindex='-1'])"
    );
    firstFocusable?.focus();
  }, [resolvedTriggerRef]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (wrapperRef.current?.contains(target)) return;
      if (resolvedTriggerRef?.current?.contains(target)) return;
      closePopover();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closePopover();
        restoreFocus();
        return;
      }
      if (e.key === "Tab") {
        closePopover();
        return;
      }
      if (role !== "menu" || !panelRef.current) return;
      if (
        e.key !== "ArrowDown" &&
        e.key !== "ArrowUp" &&
        e.key !== "Home" &&
        e.key !== "End"
      ) {
        return;
      }

      const items = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          '[role="menuitem"]:not([disabled]):not([aria-disabled="true"]), [role="menuitemcheckbox"]:not([disabled]):not([aria-disabled="true"]), [role="menuitemradio"]:not([disabled]):not([aria-disabled="true"])'
        )
      );
      if (items.length === 0) return;

      e.preventDefault();
      const activeIdx = items.indexOf(document.activeElement as HTMLElement);
      let nextIdx = 0;
      if (e.key === "ArrowDown") {
        nextIdx = activeIdx < 0 ? 0 : (activeIdx + 1) % items.length;
      } else if (e.key === "ArrowUp") {
        nextIdx =
          activeIdx < 0
            ? items.length - 1
            : (activeIdx - 1 + items.length) % items.length;
      } else if (e.key === "End") {
        nextIdx = items.length - 1;
      }
      items[nextIdx]?.focus();
    };

    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open, closePopover, restoreFocus, role, resolvedTriggerRef]);

  return (
    <div ref={wrapperRef} className={`relative inline-flex ${className}`}>
      {trigger}
      {open ? (
        <div
          ref={panelRef}
          role={role}
          aria-label={ariaLabel}
          style={
            width !== undefined
              ? { width: typeof width === "number" ? `${width}px` : width }
              : undefined
          }
          className={`absolute ${SIDE_CLASSES[resolvedSide]} ${ALIGN_CLASSES[resolvedAlign]} z-menu bg-ms-surface rounded-ms-lg shadow-ms-3 border border-[#F3ECE3] p-2 animate-ms-pop ${panelClassName}`}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
};

export const MenuSectionLabel: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = "" }) => (
  <div
    className={`text-[11.5px] font-bold text-ms-faint tracking-[0.4px] px-2.5 pt-2 pb-1 select-none ${className}`}
  >
    {children}
  </div>
);

export const MenuDivider: React.FC<{ className?: string }> = ({
  className = "",
}) => <div role="separator" className={`h-[1.5px] bg-[#F4EEE6] my-1.5 mx-1 ${className}`} />;

export interface MenuItemProps {
  icon?: React.ReactNode;
  iconBgClass?: string;
  label?: React.ReactNode;
  /** Convenience alias for `label`. */
  children?: React.ReactNode;
  description?: React.ReactNode;
  trailing?: React.ReactNode;
  highlighted?: boolean;
  /** Convenience alias for `highlighted`. */
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
  role?: "menuitem" | "menuitemcheckbox" | "menuitemradio";
  checked?: boolean;
  title?: string;
  onClick?: () => void;
  className?: string;
}

/**
 * Standard Concept A menu item row matching `.mi` in design-a/index.html L241-244.
 */
export const MenuItem: React.FC<MenuItemProps> = ({
  icon,
  iconBgClass,
  label,
  children,
  description,
  trailing,
  highlighted = false,
  active = false,
  disabled = false,
  danger = false,
  role = "menuitem",
  checked,
  title,
  onClick,
  className = "",
}) => {
  const isHighlighted = Boolean(highlighted || active);
  const content = label ?? children;
  return (
    <button
      type="button"
      role={role}
      aria-checked={role !== "menuitem" ? checked : undefined}
      disabled={disabled}
      title={title}
      onClick={onClick}
      className={`w-full min-h-[40px] rounded-[11px] px-2.5 py-1.5 flex items-center gap-[11px] text-left text-[13.5px] font-semibold transition-colors duration-fast ease-ms disabled:opacity-45 disabled:pointer-events-none ${
        isHighlighted
          ? "bg-primary-25 text-primary-700"
          : danger
          ? "text-rose2-700 hover:bg-rose2-50"
          : "text-ms-ink hover:bg-ms-sunken"
      } ${className}`}
    >
      {icon !== undefined ? (
        <span
          className={`w-7 h-7 rounded-[9px] grid place-items-center shrink-0 ${
            iconBgClass ??
            (isHighlighted
              ? "bg-primary-50 text-primary-600"
              : danger
              ? "bg-rose2-50 text-rose2-700"
              : "bg-[#F7F1EA] text-ms-muted")
          }`}
          aria-hidden="true"
        >
          {icon}
        </span>
      ) : null}
      <span className="flex-1 min-w-0 leading-tight">
        <span className="block truncate">{content}</span>
        {description ? (
          <span className="block text-[11.5px] font-medium text-ms-faint mt-0.5 truncate">
            {description}
          </span>
        ) : null}
      </span>
      {trailing !== undefined ? (
        <span className="ml-auto shrink-0 text-[12px] font-medium text-ms-faint inline-flex items-center gap-1.5">
          {trailing}
        </span>
      ) : null}
    </button>
  );
};
