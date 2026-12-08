import React from "react";
import { AlertTriangle, X } from "lucide-react";
import type { Diagnostic, SceneObject, TimelineAction } from "../../core";
import { getFriendlyAnimName, getLocalizedDiagnostic, useI18n } from "../../i18n";
import { ANIM_LIGHT_BADGE_CLASSES } from "./animCompat";

export interface ActionChipProps {
  action: TimelineAction;
  targetObject: SceneObject | null;
  selected: boolean;
  diagnostics: Diagnostic[];
  onSelect: () => void;
  onDelete: () => void;
}

/**
 * Concept A expanded Storyboard action chip (`step2.png`, §5.16):
 * Carries `data-action-id` so `useSelectionAnchor` aligns ActionCard's bottom tail accurately.
 */
export const ActionChip: React.FC<ActionChipProps> = ({
  action,
  targetObject,
  selected,
  diagnostics,
  onSelect,
  onDelete,
}) => {
  const { lang, t } = useI18n();
  const friendlyAnim = getFriendlyAnimName(action.type, lang);
  const badgeClass =
    ANIM_LIGHT_BADGE_CLASSES[action.type] ??
    "text-primary-700 bg-primary-50 border-primary-ring";
  const hasDiag = diagnostics.length > 0;

  return (
    <div
      data-action-id={action.id}
      role="button"
      tabIndex={0}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
          onSelect();
        }
      }}
      className={`group relative rounded-ms-sm border-[1.5px] px-2.5 py-2 cursor-pointer transition-all text-left select-none ${
        selected
          ? "bg-primary-50/90 border-primary shadow-sm ring-2 ring-primary-ring/45"
          : "bg-ms-surface border-ms-line hover:border-primary-ring hover:bg-primary-25/40"
      }`}
    >
      {/* Top Row: object color dot + name + delete hover button */}
      <div className="flex items-center justify-between gap-1.5 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{
              backgroundColor: targetObject?.style.color || "#7C6CF2",
            }}
          />
          <span className="text-[12px] font-bold text-ms-ink truncate">
            {targetObject?.name ?? t("timelineDeletedObj")}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {hasDiag && (
            <span
              title={getLocalizedDiagnostic(diagnostics[0], lang)}
              className="text-sun-800"
            >
              <AlertTriangle className="w-3 h-3" />
            </span>
          )}
          <button
            type="button"
            aria-label={t("shotMenuDelete")}
            title={t("shotMenuDelete")}
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="w-5 h-5 rounded-md opacity-0 group-hover:opacity-100 focus:opacity-100 flex items-center justify-center text-ms-muted hover:text-rose2-700 hover:bg-rose2-50 transition-all"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Bottom Row: Friendly pastel animation badge + duration */}
      <div className="flex items-center justify-between gap-1.5 mt-1.5">
        <span
          className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10.5px] font-bold border truncate max-w-[106px] ${badgeClass}`}
        >
          {friendlyAnim}
        </span>
        <span className="text-[11px] font-mono font-semibold tabular-nums text-ms-muted shrink-0">
          {action.runTime.toFixed(1)}
          {lang === "en" ? "s" : " 秒"}
        </span>
      </div>
    </div>
  );
};
