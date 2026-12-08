import React from "react";
import { objectRegistry, type ObjectType } from "../../core";
import {
  getFriendlyBlockName,
  getLocalizedObjectMeta,
  useI18n,
} from "../../i18n";
import { BlockArt } from "./art/BlockArt";
import { BLOCK_ART_BG, BLOCK_MONO_HINT } from "./blockGroups";

export interface BlockCardProps {
  type: ObjectType;
  added?: boolean;
  needsLatexWarn?: boolean;
  coached?: boolean;
  /** Compact 5-column layout used inside AllBlocksPanel. */
  compact?: boolean;
  artHeight?: number;
  onClick: () => void;
}

/**
 * Illustrated pastel block card (§5.7; design-a/index.html L95-104 & L461-463).
 */
export const BlockCard: React.FC<BlockCardProps> = ({
  type,
  added = false,
  needsLatexWarn = false,
  coached = false,
  compact = false,
  artHeight,
  onClick,
}) => {
  const { lang, t } = useI18n();
  const desc = objectRegistry[type];
  const meta = getLocalizedObjectMeta(desc, lang);
  const friendlyName = getFriendlyBlockName(type, lang);
  const monoHint = BLOCK_MONO_HINT[type];

  const resolvedArtHeight = artHeight ?? (compact ? 52 : 78);

  return (
    <button
      type="button"
      onClick={onClick}
      title={`${friendlyName} (${meta.displayName}) — ${meta.description}`}
      className={`group relative text-center transition-all duration-fast ease-ms active:scale-[0.975] select-none flex flex-col ${
        compact
          ? "rounded-[15px] px-[5px] pt-[6px] pb-[8px]"
          : "rounded-ms-lg px-2 pt-2 pb-2.5"
      } border-[1.5px] ${
        coached
          ? "border-primary bg-ms-surface shadow-[0_0_0_5px_rgba(124,108,242,0.20),0_0_0_12px_rgba(124,108,242,0.08)] animate-ms-pulse"
          : "border-ms-line bg-ms-surface-2 hover:bg-ms-surface hover:border-primary-ring hover:shadow-ms-1 hover:-translate-y-[1px]"
      }`}
    >
      {/* Needs-LaTeX badge (soft sun pill, WCAG AAA 7.1:1) */}
      {needsLatexWarn ? (
        <span
          className={`absolute top-1.5 left-1.5 z-[2] rounded-full bg-sun-50 text-sun-800 border border-sun/50 font-bold leading-none ${
            compact ? "text-[9px] px-1 py-0.5" : "text-[10px] px-1.5 py-[3px]"
          }`}
        >
          {t("blockNeedsLatex")}
        </span>
      ) : null}

      {/* Added mint indicator dot */}
      {added ? (
        <span
          aria-hidden="true"
          className={`absolute z-[2] rounded-full bg-mint shadow-[0_0_0_3px_#FFFFFF] ${
            compact ? "top-2 right-2 w-1.5 h-1.5" : "top-3 right-3 w-2 h-2"
          }`}
        />
      ) : null}

      {/* Pastel illustration container */}
      <div
        style={{
          height: `${resolvedArtHeight}px`,
          backgroundColor: BLOCK_ART_BG[type],
        }}
        className="w-full rounded-[13px] grid place-items-center overflow-hidden"
      >
        <BlockArt type={type} size={compact ? "sm" : "lg"} />
      </div>

      {/* Friendly name */}
      <div
        className={`font-bold text-ms-ink leading-tight truncate w-full ${
          compact ? "text-[12px] mt-1.5" : "text-[14px] mt-2"
        }`}
      >
        {friendlyName}
      </div>

      {/* Optional mono hint (ValueTracker) */}
      {monoHint ? (
        <div
          className={`font-mono font-medium text-ms-faint leading-tight truncate w-full ${
            compact ? "text-[9.5px] mt-0.5" : "text-[10.5px] mt-[1px]"
          }`}
        >
          {monoHint}
        </div>
      ) : null}
    </button>
  );
};
