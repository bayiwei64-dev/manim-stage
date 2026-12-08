import React, { useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { MANIM_COLOR_PALETTE } from "../../core";
import { getLocalizedColorName, useI18n } from "../../i18n";
import { Popover } from "../common";

export interface ColorFieldProps {
  value: string;
  onChange: (hex: string) => void;
  /** Compact 5-swatch row + '+' popover revealing full 14-swatch palette & hex picker (used in ObjectCard) */
  compact?: boolean;
  ariaLabel?: string;
}

const COMPACT_SWATCH_HEXES = [
  "#38BDF8",
  "#A78BFA",
  "#FC6255",
  "#FACC15",
  "#83C167",
];

export const ColorField: React.FC<ColorFieldProps> = ({
  value,
  onChange,
  compact = false,
  ariaLabel,
}) => {
  const { lang, t } = useI18n();
  const [popoverOpen, setPopoverOpen] = useState(false);
  const plusBtnRef = useRef<HTMLButtonElement | null>(null);

  const normalized = (value || "#38BDF8").toUpperCase();
  const safeColor = /^#[0-9A-F]{6}$/.test(normalized) ? normalized : "#38BDF8";

  const compactSwatches = useMemo(() => {
    const picked = COMPACT_SWATCH_HEXES.map((hex) =>
      MANIM_COLOR_PALETTE.find((s) => s.hex.toUpperCase() === hex)
    ).filter((s): s is (typeof MANIM_COLOR_PALETTE)[number] => Boolean(s));
    return picked;
  }, []);

  const isCustomOrExtra =
    compact &&
    !compactSwatches.some((s) => s.hex.toUpperCase() === normalized);

  const renderFullPalette = () => (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <label
          className="relative w-8 h-8 rounded-ms-sm overflow-hidden border-[1.5px] border-ms-line-strong shrink-0 cursor-pointer shadow-sm"
          title={t("cardColor")}
        >
          <input
            type="color"
            value={safeColor}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            className="absolute inset-0 w-12 h-12 -top-2 -left-2 cursor-pointer opacity-0"
            aria-label={t("cardColor")}
          />
          <span
            className="block w-full h-full"
            style={{ backgroundColor: safeColor }}
          />
        </label>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="#38BDF8"
          spellCheck={false}
          aria-label="Hex color"
          className="flex-1 min-w-0 rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus:border-primary px-2.5 py-1.5 text-xs font-mono text-ms-ink uppercase outline-none transition-colors"
        />
      </div>

      {/* Manim Classic 3B1B 14-Color Palette */}
      <div
        role="radiogroup"
        aria-label={ariaLabel || t("cardColor")}
        className="grid grid-cols-7 gap-1.5 p-2 rounded-ms-sm bg-ms-sunken border border-ms-line"
      >
        {MANIM_COLOR_PALETTE.map((swatch) => {
          const active = normalized === swatch.hex.toUpperCase();
          const label = getLocalizedColorName(swatch, lang);
          const isLightSwatch =
            swatch.hex.toUpperCase() === "#FFFFFF" ||
            swatch.hex.toUpperCase() === "#FACC15";
          return (
            <button
              key={swatch.hex}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={`${label} (${swatch.hex})`}
              onClick={() => {
                onChange(swatch.hex);
                if (compact) setPopoverOpen(false);
              }}
              title={`${label} (${swatch.hex})`}
              className={`h-6 w-6 mx-auto rounded-full border transition-transform hover:scale-110 ${
                active
                  ? "ring-2 ring-primary ring-offset-2 ring-offset-ms-sunken border-white shadow-sm"
                  : isLightSwatch
                  ? "border-ms-line-strong"
                  : "border-black/10"
              }`}
              style={{ backgroundColor: swatch.hex }}
            />
          );
        })}
      </div>
    </div>
  );

  if (compact) {
    return (
      <div className="relative">
        <div
          role="radiogroup"
          aria-label={ariaLabel || t("cardColor")}
          className="flex items-center gap-2 flex-wrap"
        >
          {compactSwatches.map((swatch) => {
            const active = normalized === swatch.hex.toUpperCase();
            const label = getLocalizedColorName(swatch, lang);
            return (
              <button
                key={swatch.hex}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={`${label} (${swatch.hex})`}
                title={`${label} (${swatch.hex})`}
                onClick={() => onChange(swatch.hex)}
                className={`w-[26px] h-[26px] rounded-full transition-transform hover:scale-110 border ${
                  active
                    ? "ring-2 ring-primary ring-offset-2 ring-offset-white border-white shadow-sm"
                    : "border-black/10"
                }`}
                style={{ backgroundColor: swatch.hex }}
              />
            );
          })}

          <Popover
            open={popoverOpen}
            onClose={() => setPopoverOpen(false)}
            placement="bottom-end"
            width={248}
            panelClassName="p-3"
            trigger={
              <button
                ref={plusBtnRef}
                type="button"
                onClick={() => setPopoverOpen((v) => !v)}
                aria-label={
                  lang === "en" ? "More colors" : "更多颜色与自定义色值"
                }
                aria-expanded={popoverOpen}
                title={lang === "en" ? "More colors" : "更多颜色"}
                className={`w-[26px] h-[26px] rounded-full border-[1.5px] flex items-center justify-center transition-all ${
                  isCustomOrExtra
                    ? "ring-2 ring-primary ring-offset-2 ring-offset-white border-white text-white shadow-sm"
                    : popoverOpen
                    ? "bg-primary-50 border-primary text-primary-600"
                    : "bg-ms-sunken border-ms-line-strong text-ms-muted hover:border-primary hover:text-primary-600"
                }`}
                style={isCustomOrExtra ? { backgroundColor: safeColor } : undefined}
              >
                <Plus
                  className={`w-3.5 h-3.5 ${
                    isCustomOrExtra ? "drop-shadow-[0_1px_1px_rgba(0,0,0,0.5)]" : ""
                  }`}
                />
              </button>
            }
          >
            {renderFullPalette()}
          </Popover>
        </div>
      </div>
    );
  }

  return renderFullPalette();
};
