import React, { useMemo } from "react";
import { ChevronDown } from "lucide-react";
import { OBJECT_LIST, objectRegistry, type ObjectType } from "../../core";
import { useBreakpoint } from "../../hooks/useBreakpoint";
import { getFriendlyBlockName, useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { BlockArt } from "./art/BlockArt";
import { descriptorNeedsLatex, useAddBlock } from "./blockActions";
import { BlockCard } from "./BlockCard";
import { MORE_BLOCKS_PREVIEW, MOST_USED_BLOCKS } from "./blockGroups";
import { TemplatePromo } from "./TemplatePromo";

/**
 * Step ① BlockDrawer (§5.7; design-a/index.html L464-482).
 * Shows the 6 most-used blocks with bespoke illustrations, "More blocks" trigger,
 * onboarding coach mark on empty documents, and pinned TemplatePromo.
 */
export const BlockDrawer: React.FC = () => {
  const { lang, t } = useI18n();
  const bp = useBreakpoint();
  const objects = useSceneStore((s) => s.document.objects);
  const { latexUnavailable, handleAddBlock } = useAddBlock();

  const coachStage = useWorkbenchStore((s) => s.coachStage);
  const setAllBlocksOpen = useWorkbenchStore((s) => s.setAllBlocksOpen);

  const presentTypes = useMemo(() => {
    const set = new Set<ObjectType>();
    for (const obj of objects) set.add(obj.type);
    return set;
  }, [objects]);

  const showPickCoach = coachStage === "pickBlock" && objects.length === 0;
  const remainingCount = OBJECT_LIST.length - MOST_USED_BLOCKS.length;

  return (
    <aside className="h-full bg-ms-surface rounded-ms-xl shadow-ms-1 px-[18px] pt-5 pb-4 flex flex-col relative select-none">
      {/* Header */}
      <div className="shrink-0">
        <h2 className="text-[18px] font-extrabold text-ms-ink leading-tight">
          {t("drawerBlocksTitle")}
        </h2>
        <p className="text-[13px] text-ms-muted mt-1 leading-snug">
          {t("drawerBlocksSub")}
        </p>
      </div>

      {/* Scrollable core blocks + More row */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-visible pr-0.5 -mr-0.5">
        <div className="text-[12px] font-bold text-ms-faint tracking-[0.5px] uppercase mt-4 mb-2.5 px-0.5">
          {t("drawerMostUsed")}
        </div>

        <div className={`grid grid-cols-2 ${bp.isCompact ? "gap-2.5" : "gap-3.5"}`}>
          {MOST_USED_BLOCKS.map((type) => {
            const desc = objectRegistry[type];
            const warnLatex = latexUnavailable && descriptorNeedsLatex(desc);
            const isTextCoached = showPickCoach && type === "text";

            return (
              <div key={type} className="relative">
                <BlockCard
                  type={type}
                  added={presentTypes.has(type)}
                  needsLatexWarn={warnLatex}
                  coached={isTextCoached}
                  artHeight={bp.metrics.blockArtHeight}
                  onClick={() =>
                    handleAddBlock(type, {
                      displayNameOverride: getFriendlyBlockName(type, lang),
                    })
                  }
                />
              </div>
            );
          })}
        </div>

        {/* More blocks trigger row */}
        <button
          type="button"
          onClick={() => setAllBlocksOpen(true)}
          className="w-full mt-3 rounded-[16px] border-[1.5px] border-dashed border-ms-line-strong hover:border-primary-ring hover:bg-primary-25/60 px-3 py-2.5 flex items-center gap-2 text-left transition-all duration-fast ease-ms"
        >
          <div className="flex items-center shrink-0">
            {MORE_BLOCKS_PREVIEW.map((tType) => (
              <span
                key={tType}
                className="w-7 h-7 rounded-[9px] bg-[#F7F1EA] grid place-items-center -mr-1 border-2 border-ms-surface"
              >
                <BlockArt type={tType} size="xs" />
              </span>
            ))}
          </div>
          <div className="flex-1 min-w-0 ml-1.5">
            <div className="text-[14px] font-bold text-ms-ink leading-tight">
              {t("drawerMoreBlocks")}
            </div>
            <div className="text-[12px] text-ms-muted truncate mt-0.5">
              {t("drawerMoreBlocksSub", { n: remainingCount })}
            </div>
          </div>
          <ChevronDown className="w-4 h-4 text-ms-faint shrink-0" />
        </button>
      </div>

      {/* Bottom pinned TemplatePromo */}
      <div className="shrink-0 pt-3">
        <TemplatePromo compact={bp.isCompact} />
      </div>
    </aside>
  );
};
