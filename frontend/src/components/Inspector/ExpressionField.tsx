import React, { useMemo } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { sanitizeMathExpression } from "../../core";
import { useI18n } from "../../i18n";

export interface ExpressionFieldProps {
  value: string;
  onChange: (value: string) => void;
  presets?: string[];
  hasError?: boolean;
}

const DEFAULT_PRESET_EXPRESSIONS = [
  "sin(x)",
  "cos(x)",
  "x**2",
  "0.5*x**2 - 1",
  "exp(-x**2)",
  "0.3*x**3 - x",
];

export const ExpressionField: React.FC<ExpressionFieldProps> = ({
  value,
  onChange,
  presets,
  hasError = false,
}) => {
  const { lang, t } = useI18n();
  const check = useMemo(() => sanitizeMathExpression(value, lang), [value, lang]);
  const chips =
    presets && presets.length > 0 ? presets : DEFAULT_PRESET_EXPRESSIONS;

  const isInvalid = !check.ok || hasError;

  return (
    <div className="space-y-2">
      <div className="relative">
        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono font-semibold text-primary-600 select-none">
          f(x) =
        </span>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          placeholder={t("exprPlaceholder")}
          className={`w-full rounded-ms-sm border-[1.5px] pl-14 pr-3 py-1.5 text-xs font-mono text-ms-ink outline-none transition-colors ${
            isInvalid
              ? "bg-rose2-50/40 border-rose2 focus:border-rose2-700"
              : "bg-ms-sunken border-ms-line focus:border-primary focus:bg-ms-surface"
          }`}
        />
      </div>

      {/* Live validation feedback */}
      {check.ok ? (
        <div className="flex items-center gap-1.5 text-[11px] text-mint-700 bg-mint-50 border border-mint/25 rounded-ms-sm px-2.5 py-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-mint-700" />
          <span className="truncate font-mono">
            {t("exprSafePrefix")} {check.pythonExpr}
          </span>
        </div>
      ) : (
        <div className="flex items-start gap-1.5 text-[11px] text-rose2-700 bg-rose2-50 border border-rose2/30 rounded-ms-sm px-2.5 py-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose2-700" />
          <span className="leading-relaxed">{check.error}</span>
        </div>
      )}

      {/* Quick preset chips */}
      <div className="flex flex-wrap gap-1">
        {chips.map((expr) => {
          const active = value.trim() === expr;
          return (
            <button
              key={expr}
              type="button"
              onClick={() => onChange(expr)}
              className={`px-2 py-0.5 rounded-md text-[11px] font-mono border transition-colors ${
                active
                  ? "bg-primary-50 text-primary-700 border-primary-ring font-semibold"
                  : "bg-ms-sunken hover:bg-primary-25 text-ms-muted hover:text-primary-600 border-ms-line"
              }`}
            >
              {expr}
            </button>
          );
        })}
      </div>
    </div>
  );
};
