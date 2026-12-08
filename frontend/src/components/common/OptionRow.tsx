import React from "react";

export interface OptionRowProps {
  selected: boolean;
  onSelect: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  tag?: React.ReactNode;
  trailing?: React.ReactNode;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
}

/**
 * Selectable radio-card option row (§5.9, §5.20; design-a/index.html L124-130).
 * Used for RenderDrawer quality selection and radio lists.
 */
export const OptionRow: React.FC<OptionRowProps> = ({
  selected,
  onSelect,
  title,
  subtitle,
  tag,
  trailing,
  disabled = false,
  compact = false,
  className = "",
}) => {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={() => {
        if (!disabled) onSelect();
      }}
      className={`w-full rounded-[16px] border-[1.5px] flex items-center gap-3 text-left transition-all duration-fast ease-ms disabled:opacity-45 disabled:saturate-[0.6] disabled:pointer-events-none ${
        compact ? "px-3 py-2" : "px-3 py-[11px]"
      } ${
        selected
          ? "border-primary-ring bg-primary-25 shadow-[0_0_0_3px_#F1EDFF]"
          : "border-ms-line bg-ms-surface-2 hover:border-ms-line-strong"
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`w-[18px] h-[18px] rounded-full shrink-0 transition-all duration-fast ease-ms ${
          selected
            ? "border-[5px] border-primary bg-white"
            : "border-2 border-[#D8CCBF] bg-transparent"
        }`}
      />
      <span className="flex-1 min-w-0">
        <span className="block text-[14px] font-bold text-ms-ink leading-tight">
          {title}
        </span>
        {subtitle ? (
          <span className="block text-[12px] text-ms-muted mt-0.5 leading-snug">
            {subtitle}
          </span>
        ) : null}
      </span>
      {tag ? (
        <span className="ml-auto shrink-0 text-[11px] font-bold text-mint-700 bg-mint-50 px-2 py-0.5 rounded-full">
          {tag}
        </span>
      ) : null}
      {trailing ? <span className="ml-auto shrink-0">{trailing}</span> : null}
    </button>
  );
};
