import React, { useId } from "react";

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: React.ReactNode;
  description?: React.ReactNode;
  "aria-label"?: string;
  title?: string;
  className?: string;
}

/**
 * Accessible toggle switch (`role="switch"`) matching Concept A 40x24 pill
 * track and 18px white thumb (§5.20 & §8.3).
 */
export const Toggle: React.FC<ToggleProps> = ({
  checked,
  onChange,
  disabled = false,
  label,
  description,
  "aria-label": ariaLabel,
  title,
  className = "",
}) => {
  const labelId = useId();

  const switchBtn = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-labelledby={label ? labelId : undefined}
      disabled={disabled}
      title={title}
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
      className={`relative inline-flex w-10 h-6 shrink-0 rounded-full transition-colors duration-fast ease-ms disabled:opacity-45 disabled:pointer-events-none ${
        checked ? "bg-primary" : "bg-[#E7DED3]"
      }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-[3px] left-[3px] w-[18px] h-[18px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.16)] transition-transform duration-fast ease-ms ${
          checked ? "translate-x-4" : "translate-x-0"
        }`}
      />
    </button>
  );

  if (!label && !description) {
    return <span className={`inline-flex ${className}`}>{switchBtn}</span>;
  }

  return (
    <div
      className={`flex items-center gap-2.5 rounded-ms-md bg-ms-sunken px-3 py-2.5 ${
        disabled ? "opacity-55" : ""
      } ${className}`}
      title={title}
    >
      <div
        id={labelId}
        onClick={() => {
          if (!disabled) onChange(!checked);
        }}
        className={`flex-1 min-w-0 ${disabled ? "" : "cursor-pointer"}`}
      >
        {label ? (
          <div className="text-[13.5px] font-bold text-ms-ink leading-tight">
            {label}
          </div>
        ) : null}
        {description ? (
          <div className="text-[11.5px] text-ms-muted mt-0.5 leading-snug">
            {description}
          </div>
        ) : null}
      </div>
      {switchBtn}
    </div>
  );
};
