import React from "react";
import { MANIM_COLOR_PALETTE } from "../../core";
import { getLocalizedColorName, useI18n } from "../../i18n";

interface ColorFieldProps {
  value: string;
  onChange: (hex: string) => void;
}

export const ColorField: React.FC<ColorFieldProps> = ({ value, onChange }) => {
  const { lang } = useI18n();
  const safeColor = /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#38BDF8";

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <label className="relative w-8 h-8 rounded-lg overflow-hidden border border-slate-400/30 shrink-0 cursor-pointer shadow-inner">
          <input
            type="color"
            value={safeColor}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            className="absolute inset-0 w-12 h-12 -top-2 -left-2 cursor-pointer opacity-0"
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
          className="flex-1 rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2.5 py-1.5 text-xs font-mono text-slate-100 uppercase outline-none"
        />
      </div>

      {/* Manim Classic 3B1B Color Palette */}
      <div className="grid grid-cols-7 gap-1.5 p-1.5 rounded-lg bg-[#0B1120]/80 border border-slate-400/10">
        {MANIM_COLOR_PALETTE.map((swatch) => {
          const active = value.toUpperCase() === swatch.hex.toUpperCase();
          const label = getLocalizedColorName(swatch, lang);
          return (
            <button
              key={swatch.hex}
              type="button"
              onClick={() => onChange(swatch.hex)}
              title={`${label} (${swatch.hex})`}
              className={`h-6 rounded-md border transition-transform hover:scale-105 ${
                active
                  ? "ring-2 ring-sky-400 ring-offset-1 ring-offset-[#0B1120] border-white"
                  : "border-white/15"
              }`}
              style={{ backgroundColor: swatch.hex }}
            />
          );
        })}
      </div>
    </div>
  );
};
