import React from "react";

export interface TileProps {
  selected: boolean;
  onSelect: () => void;
  icon?: React.ReactNode;
  label: React.ReactNode;
  sublabel?: React.ReactNode;
  disabled?: boolean;
  compact?: boolean;
  title?: string;
  className?: string;
}

/**
 * Selectable square-ish tile card (§5.9, §5.20; design-a/index.html L131-135).
 * Used for RenderDrawer aspect-ratio and format 3-column selectors.
 */
export const Tile: React.FC<TileProps> = ({
  selected,
  onSelect,
  icon,
  label,
  sublabel,
  disabled = false,
  compact = false,
  title,
  className = "",
}) => {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      title={title}
      onClick={() => {
        if (!disabled) onSelect();
      }}
      className={`rounded-ms-md border-[1.5px] flex flex-col items-center justify-center text-center transition-all duration-fast ease-ms disabled:opacity-45 disabled:saturate-[0.6] disabled:pointer-events-none ${
        compact ? "px-1 pt-2 pb-1.5" : "px-1.5 pt-2.5 pb-2"
      } ${
        selected
          ? "border-primary-ring bg-primary-25 text-primary-700 shadow-[0_0_0_3px_#F1EDFF]"
          : "border-ms-line bg-ms-surface-2 text-ms-ink hover:border-ms-line-strong"
      } ${className}`}
    >
      {icon !== undefined ? (
        <span
          aria-hidden="true"
          className="h-[34px] grid place-items-center mb-1"
        >
          {icon}
        </span>
      ) : null}
      <span className="text-[12.5px] font-bold leading-tight">{label}</span>
      {sublabel ? (
        <span className="block text-[11px] font-medium text-ms-faint mt-0.5 leading-tight">
          {sublabel}
        </span>
      ) : null}
    </button>
  );
};
