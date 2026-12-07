import React, { useState } from "react";
import { Plus, Sparkles, X } from "lucide-react";
import type { InspectorFieldSpec, SceneObject } from "../../core";
import { getLocalizedFieldLabel, useI18n } from "../../i18n";
import { ColorField } from "./ColorField";
import { ExpressionField } from "./ExpressionField";
import { LatexField } from "./LatexField";

interface DynamicFieldProps {
  field: InspectorFieldSpec;
  value: unknown;
  onChange: (value: unknown) => void;
  allObjects: SceneObject[];
  excludeObjectId?: string;
  onSmartMatch?: () => void;
}

export const DynamicField: React.FC<DynamicFieldProps> = ({
  field,
  value,
  onChange,
  allObjects,
  excludeObjectId,
  onSmartMatch,
}) => {
  const { lang, t } = useI18n();
  const [tagDraft, setTagDraft] = useState("");
  const loc = getLocalizedFieldLabel(field, lang);
  const unit =
    (field.type === "number" || field.type === "slider") && field.unit
      ? field.unit
      : undefined;

  const renderControl = () => {
    switch (field.type) {
      case "text": {
        const strVal = typeof value === "string" ? value : "";
        if (field.multiline) {
          return (
            <textarea
              rows={field.rows ?? 2}
              value={strVal}
              onChange={(e) => onChange(e.target.value)}
              placeholder={loc.placeholder}
              className="w-full rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2.5 py-1.5 text-xs text-slate-100 outline-none resize-y"
            />
          );
        }
        return (
          <input
            type="text"
            value={strVal}
            onChange={(e) => onChange(e.target.value)}
            placeholder={loc.placeholder}
            className="w-full rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2.5 py-1.5 text-xs text-slate-100 outline-none"
          />
        );
      }

      case "latex": {
        const strVal = typeof value === "string" ? value : "";
        return (
          <LatexField
            value={strVal}
            onChange={(v) => onChange(v)}
            placeholder={loc.placeholder}
          />
        );
      }

      case "expression": {
        const strVal = typeof value === "string" ? value : "";
        return (
          <ExpressionField
            value={strVal}
            onChange={(v) => onChange(v)}
            presets={field.presets}
          />
        );
      }

      case "color": {
        const strVal = typeof value === "string" ? value : "#38BDF8";
        return <ColorField value={strVal} onChange={(v) => onChange(v)} />;
      }

      case "number": {
        const numVal = typeof value === "number" ? value : 0;
        const step = field.step ?? 0.1;
        return (
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              value={numVal}
              min={field.min}
              max={field.max}
              step={step}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                if (!Number.isNaN(parsed)) onChange(parsed);
              }}
              className="flex-1 rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2.5 py-1.5 text-xs font-mono text-slate-100 outline-none"
            />
            {unit && (
              <span className="text-[11px] font-mono text-slate-400 shrink-0">
                {unit}
              </span>
            )}
          </div>
        );
      }

      case "slider": {
        const numVal = typeof value === "number" ? value : field.min;
        return (
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={field.min}
              max={field.max}
              step={field.step}
              value={numVal}
              onChange={(e) => onChange(Number(e.target.value))}
              className="flex-1 studio-slider"
            />
            <div className="flex items-center gap-1 shrink-0">
              <input
                type="number"
                min={field.min}
                max={field.max}
                step={field.step}
                value={numVal}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  if (!Number.isNaN(parsed)) onChange(parsed);
                }}
                className="w-16 text-right rounded-md bg-[#0B1120] border border-slate-400/20 px-1.5 py-1 text-xs font-mono text-slate-100 outline-none focus:border-sky-400"
              />
              {unit && (
                <span className="text-[10px] font-mono text-slate-400">
                  {unit}
                </span>
              )}
            </div>
          </div>
        );
      }

      case "boolean": {
        const checked = Boolean(value);
        return (
          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
            <button
              type="button"
              role="switch"
              aria-checked={checked}
              onClick={() => onChange(!checked)}
              className={`relative w-9 h-5 rounded-full transition-colors border ${
                checked
                  ? "bg-sky-500 border-sky-400"
                  : "bg-slate-700 border-slate-600"
              }`}
            >
              <span
                className={`block w-3.5 h-3.5 rounded-full bg-white shadow transition-transform ${
                  checked ? "translate-x-4" : "translate-x-0.5"
                }`}
              />
            </button>
            <span className="text-xs text-slate-300">
              {checked ? t("boolOn") : t("boolOff")}
            </span>
          </label>
        );
      }

      case "select": {
        const strVal = typeof value === "string" ? value : "";
        const opts = loc.options ?? field.options;
        return (
          <select
            value={strVal}
            onChange={(e) => onChange(e.target.value)}
            className="w-full rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2.5 py-1.5 text-xs text-slate-100 outline-none"
          >
            {opts.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-[#131C31]">
                {opt.label}
              </option>
            ))}
          </select>
        );
      }

      case "vec2": {
        const pair: [number, number] =
          Array.isArray(value) && value.length >= 2
            ? [Number(value[0]) || 0, Number(value[1]) || 0]
            : [0, 0];
        const axisLabels = loc.labels ?? ["X", "Y"];
        const step = field.step ?? 0.1;
        return (
          <div className="grid grid-cols-2 gap-2">
            {axisLabels.slice(0, 2).map((axis, idx) => (
              <div
                key={axis}
                className="flex items-center gap-1.5 rounded-lg bg-[#0B1120] border border-slate-400/20 px-2 py-1"
              >
                <span className="text-[11px] font-mono text-sky-400 shrink-0">
                  {axis}
                </span>
                <input
                  type="number"
                  min={field.min}
                  max={field.max}
                  step={step}
                  value={pair[idx]}
                  onChange={(e) => {
                    const next: [number, number] = [...pair];
                    next[idx] = Number(e.target.value) || 0;
                    onChange(next);
                  }}
                  className="w-full bg-transparent text-xs font-mono text-slate-100 outline-none text-right"
                />
              </div>
            ))}
          </div>
        );
      }

      case "range3": {
        const tuple: [number, number, number] =
          Array.isArray(value) && value.length >= 3
            ? [
                Number(value[0]) || 0,
                Number(value[1]) || 1,
                Number(value[2]) || 1,
              ]
            : [-5, 5, 1];
        const labels = loc.labels ?? [
          t("range3Min"),
          t("range3Max"),
          t("range3Step"),
        ];
        const defaultStep = field.step ?? 1;
        return (
          <div className="grid grid-cols-3 gap-1.5">
            {labels.slice(0, 3).map((lbl, idx) => (
              <div key={lbl} className="space-y-0.5">
                <span className="text-[10px] text-slate-500 block">{lbl}</span>
                <input
                  type="number"
                  step={idx === 2 ? Math.min(0.5, defaultStep) : defaultStep}
                  value={tuple[idx]}
                  onChange={(e) => {
                    const next: [number, number, number] = [...tuple];
                    next[idx] = Number(e.target.value);
                    onChange(next);
                  }}
                  className="w-full rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2 py-1 text-xs font-mono text-slate-100 outline-none text-center"
                />
              </div>
            ))}
          </div>
        );
      }

      case "range2": {
        const hasRange = Array.isArray(value) && value.length >= 2;
        const pair: [number, number] = hasRange
          ? [Number(value[0]) || 0, Number(value[1]) || 1]
          : [-3, 3];
        const labels = loc.labels ?? [t("range2Start"), t("range2End")];
        return (
          <div className="space-y-1.5">
            <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={hasRange}
                onChange={(e) =>
                  onChange(e.target.checked ? [-3, 3] : undefined)
                }
                className="accent-sky-400 rounded"
              />
              <span>{t("range2CustomToggle")}</span>
            </label>
            {hasRange && (
              <div className="grid grid-cols-2 gap-2">
                {labels.slice(0, 2).map((lbl, idx) => (
                  <div key={lbl} className="space-y-0.5">
                    <span className="text-[10px] text-slate-500 block">{lbl}</span>
                    <input
                      type="number"
                      step={field.step ?? 0.5}
                      value={pair[idx]}
                      onChange={(e) => {
                        const next: [number, number] = [...pair];
                        next[idx] = Number(e.target.value);
                        onChange(next);
                      }}
                      className="w-full rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2 py-1 text-xs font-mono text-slate-100 outline-none text-center"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }

      case "stringList": {
        const tags = Array.isArray(value)
          ? value.filter((item): item is string => typeof item === "string")
          : [];
        const addTag = () => {
          const trimmed = tagDraft.trim();
          if (!trimmed) return;
          if (!tags.includes(trimmed)) {
            onChange([...tags, trimmed]);
          }
          setTagDraft("");
        };
        return (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addTag();
                  }
                }}
                placeholder={loc.itemPlaceholder || t("stringListPlaceholder")}
                className="flex-1 rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2.5 py-1.5 text-xs font-mono text-slate-100 outline-none"
              />
              <button
                type="button"
                onClick={addTag}
                className="p-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-400/30 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-mono bg-sky-500/15 text-sky-200 border border-sky-400/30"
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() => onChange(tags.filter((item) => item !== tag))}
                      className="text-sky-300/70 hover:text-rose-300"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <p className="text-[10px] text-slate-400 leading-relaxed">
              {t("stringListTip")}
            </p>
          </div>
        );
      }

      case "objectRef": {
        const strVal = typeof value === "string" ? value : "";
        const allowed = field.allowedTypes;
        const shouldExcludeSelf = field.excludeSelf !== false;

        const candidates = allObjects.filter((o) => {
          if (shouldExcludeSelf && excludeObjectId && o.id === excludeObjectId) {
            return false;
          }
          if (allowed && allowed.length > 0 && !allowed.includes(o.type)) {
            return false;
          }
          return true;
        });

        return (
          <select
            value={strVal}
            onChange={(e) => {
              const nextVal = e.target.value;
              onChange(nextVal === "" && field.allowEmpty ? "" : nextVal);
            }}
            className="w-full rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2.5 py-1.5 text-xs text-slate-100 outline-none"
          >
            <option value="">
              {field.allowEmpty
                ? t("objectRefEmptyOptional")
                : t("objectRefEmptyRequired")}
            </option>
            {candidates.map((obj) => (
              <option key={obj.id} value={obj.id} className="bg-[#131C31]">
                {obj.name} ({obj.varName})
              </option>
            ))}
          </select>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-medium text-slate-200">{loc.label}</label>
        {field.type === "stringList" && onSmartMatch && (
          <button
            type="button"
            onClick={onSmartMatch}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-400/35 transition-colors"
          >
            <Sparkles className="w-3 h-3 text-amber-300" />
            {t("smartMatchBtn")}
          </button>
        )}
      </div>
      {renderControl()}
      {loc.description && field.type !== "stringList" && (
        <p className="text-[11px] text-slate-400 leading-relaxed">
          {loc.description}
        </p>
      )}
    </div>
  );
};
