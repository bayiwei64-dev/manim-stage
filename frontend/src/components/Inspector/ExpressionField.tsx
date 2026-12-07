import React, { useMemo } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { sanitizeMathExpression } from "../../core";
import { useI18n } from "../../i18n";

interface ExpressionFieldProps {
  value: string;
  onChange: (value: string) => void;
  presets?: string[];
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
}) => {
  const { lang, t } = useI18n();
  const check = useMemo(() => sanitizeMathExpression(value, lang), [value, lang]);
  const chips =
    presets && presets.length > 0 ? presets : DEFAULT_PRESET_EXPRESSIONS;

  return (
    <div className="space-y-2">
      <div className="relative">
        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-sky-400 select-none">
          f(x) =
        </span>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          placeholder={t("exprPlaceholder")}
          className={`w-full rounded-lg bg-[#0B1120] border pl-14 pr-3 py-1.5 text-xs font-mono text-slate-100 outline-none transition-colors ${
            check.ok
              ? "border-slate-400/20 focus:border-sky-400/60"
              : "border-rose-500/50 focus:border-rose-400"
          }`}
        />
      </div>

      {/* Live validation feedback */}
      {check.ok ? (
        <div className="flex items-center gap-1.5 text-[11px] text-emerald-300/90 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-2.5 py-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate font-mono">
            {t("exprSafePrefix")} {check.pythonExpr}
          </span>
        </div>
      ) : (
        <div className="flex items-start gap-1.5 text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg px-2.5 py-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{check.error}</span>
        </div>
      )}

      {/* Quick preset chips */}
      <div className="flex flex-wrap gap-1">
        {chips.map((expr) => (
          <button
            key={expr}
            type="button"
            onClick={() => onChange(expr)}
            className={`px-2 py-0.5 rounded-md text-[11px] font-mono border transition-colors ${
              value.trim() === expr
                ? "bg-sky-500/20 text-sky-200 border-sky-400/40"
                : "bg-[#182235] hover:bg-[#1E2A42] text-slate-300 border-slate-400/15"
            }`}
          >
            {expr}
          </button>
        ))}
      </div>
    </div>
  );
};
