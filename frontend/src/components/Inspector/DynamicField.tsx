import React, { useState } from "react";
import { Plus, Sparkles, X } from "lucide-react";
import type { InspectorFieldSpec, SceneObject } from "../../core";
import { getLocalizedFieldLabel, useI18n } from "../../i18n";
import { Toggle } from "../common";
import { ColorField } from "./ColorField";
import { ExpressionField } from "./ExpressionField";
import { LatexField } from "./LatexField";

export interface DynamicFieldProps {
  field: InspectorFieldSpec;
  value: unknown;
  onChange: (value: unknown) => void;
  allObjects: SceneObject[];
  excludeObjectId?: string;
  onSmartMatch?: () => void;
  /** Optional custom label override (e.g. friendlier basic-field label in ObjectCard) */
  labelOverride?: string;
  /** Compact visual mode inside FloatingCard basic section */
  compact?: boolean;
  /** Highlights field when located from ErrorCard */
  hasError?: boolean;
  /** Ref forwarded to LaTeX textarea for error focus */
  latexInputRef?: React.MutableRefObject<HTMLTextAreaElement | null>;
}

const INPUT_CLASS =
  "w-full rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus:border-primary focus:bg-ms-surface px-2.5 py-1.5 text-[12.5px] text-ms-ink outline-none transition-colors";

export const DynamicField: React.FC<DynamicFieldProps> = ({
  field,
  value,
  onChange,
  allObjects,
  excludeObjectId,
  onSmartMatch,
  labelOverride,
  compact = false,
  hasError = false,
  latexInputRef,
}) => {
  const { lang, t } = useI18n();
  const [tagDraft, setTagDraft] = useState("");
  const loc = getLocalizedFieldLabel(field, lang);
  const label = labelOverride ?? loc.label;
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
              rows={compact ? 2 : field.rows ?? 2}
              value={strVal}
              onChange={(e) => onChange(e.target.value)}
              placeholder={loc.placeholder}
              className={`${INPUT_CLASS} resize-y`}
            />
          );
        }
        return (
          <input
            type="text"
            value={strVal}
            onChange={(e) => onChange(e.target.value)}
            placeholder={loc.placeholder}
            className={INPUT_CLASS}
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
            compact={compact}
            hasError={hasError}
            inputRef={latexInputRef}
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
            hasError={hasError}
          />
        );
      }

      case "color": {
        const strVal = typeof value === "string" ? value : "#38BDF8";
        return (
          <ColorField
            value={strVal}
            onChange={(v) => onChange(v)}
            compact={compact}
            ariaLabel={label}
          />
        );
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
              className="flex-1 min-w-0 rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus:border-primary focus:bg-ms-surface px-2.5 py-1.5 text-xs font-mono tabular-nums text-ms-ink outline-none transition-colors"
            />
            {unit && (
              <span className="text-[11px] font-mono text-ms-faint shrink-0">
                {unit}
              </span>
            )}
          </div>
        );
      }

      case "slider": {
        const numVal = typeof value === "number" ? value : field.min;
        return (
          <div className="flex items-center gap-2.5">
            <input
              type="range"
              min={field.min}
              max={field.max}
              step={field.step}
              value={numVal}
              onChange={(e) => onChange(Number(e.target.value))}
              aria-label={label}
              className="flex-1 ms-slider"
            />
            <div className="flex items-center gap-1 shrink-0">
              <input
                type="number"
                min={field.min}
                max={field.max}
                step={field.step}
                value={numVal}
                aria-label={`${label} value`}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  if (!Number.isNaN(parsed)) onChange(parsed);
                }}
                className="w-16 text-right rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus:border-primary focus:bg-ms-surface px-1.5 py-1 text-xs font-mono tabular-nums text-ms-ink outline-none transition-colors"
              />
              {unit && (
                <span className="text-[10.5px] font-mono text-ms-faint">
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
          <div className="flex items-center gap-2.5">
            <Toggle
              checked={checked}
              onChange={(next) => onChange(next)}
              aria-label={label}
            />
            <span className="text-xs font-medium text-ms-muted">
              {checked ? t("boolOn") : t("boolOff")}
            </span>
          </div>
        );
      }

      case "select": {
        const strVal = typeof value === "string" ? value : "";
        const opts = loc.options ?? field.options;
        return (
          <select
            value={strVal}
            onChange={(e) => onChange(e.target.value)}
            className={INPUT_CLASS}
          >
            {opts.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-white text-ms-ink">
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
                className="flex items-center gap-1.5 rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus-within:border-primary focus-within:bg-ms-surface px-2 py-1 transition-colors"
              >
                <span className="text-[11px] font-mono font-semibold text-primary-600 shrink-0">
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
                  className="w-full min-w-0 bg-transparent text-xs font-mono tabular-nums text-ms-ink outline-none text-right"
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
                <span className="text-[10.5px] text-ms-faint block">{lbl}</span>
                <input
                  type="number"
                  step={idx === 2 ? Math.min(0.5, defaultStep) : defaultStep}
                  value={tuple[idx]}
                  onChange={(e) => {
                    const next: [number, number, number] = [...tuple];
                    next[idx] = Number(e.target.value);
                    onChange(next);
                  }}
                  className="w-full rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus:border-primary focus:bg-ms-surface px-2 py-1 text-xs font-mono tabular-nums text-ms-ink outline-none text-center transition-colors"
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
            <label className="inline-flex items-center gap-2 text-[11.5px] text-ms-muted cursor-pointer">
              <input
                type="checkbox"
                checked={hasRange}
                onChange={(e) =>
                  onChange(e.target.checked ? [-3, 3] : undefined)
                }
                className="accent-primary rounded"
              />
              <span>{t("range2CustomToggle")}</span>
            </label>
            {hasRange && (
              <div className="grid grid-cols-2 gap-2">
                {labels.slice(0, 2).map((lbl, idx) => (
                  <div key={lbl} className="space-y-0.5">
                    <span className="text-[10.5px] text-ms-faint block">{lbl}</span>
                    <input
                      type="number"
                      step={field.step ?? 0.5}
                      value={pair[idx]}
                      onChange={(e) => {
                        const next: [number, number] = [...pair];
                        next[idx] = Number(e.target.value);
                        onChange(next);
                      }}
                      className="w-full rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus:border-primary focus:bg-ms-surface px-2 py-1 text-xs font-mono tabular-nums text-ms-ink outline-none text-center transition-colors"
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
                className="flex-1 min-w-0 rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus:border-primary focus:bg-ms-surface px-2.5 py-1.5 text-xs font-mono text-ms-ink outline-none transition-colors"
              />
              <button
                type="button"
                onClick={addTag}
                aria-label="Add token"
                className="p-1.5 rounded-ms-sm bg-primary-50 hover:bg-primary-25 text-primary-600 border border-primary-ring transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-mono bg-primary-50 text-primary-700 border border-primary-ring"
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() => onChange(tags.filter((item) => item !== tag))}
                      aria-label={`Remove ${tag}`}
                      className="text-primary-600/70 hover:text-rose2-700"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <p className="text-[11px] text-ms-faint leading-relaxed">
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
            className={INPUT_CLASS}
          >
            <option value="" className="bg-white text-ms-muted">
              {field.allowEmpty
                ? t("objectRefEmptyOptional")
                : t("objectRefEmptyRequired")}
            </option>
            {candidates.map((obj) => (
              <option key={obj.id} value={obj.id} className="bg-white text-ms-ink">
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
        <label className="text-[12px] font-bold text-ms-ink">{label}</label>
        {field.type === "stringList" && onSmartMatch && (
          <button
            type="button"
            onClick={onSmartMatch}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-sun-50 hover:bg-sun/25 text-sun-800 border border-sun/40 transition-colors"
          >
            <Sparkles className="w-3 h-3 text-sun-800" />
            {t("smartMatchBtn")}
          </button>
        )}
      </div>
      {renderControl()}
      {loc.description && field.type !== "stringList" && !compact && (
        <p className="text-[11px] text-ms-faint leading-relaxed">
          {loc.description}
        </p>
      )}
    </div>
  );
};
