import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronUp, Search, X } from "lucide-react";
import { objectRegistry, type ObjectType } from "../../core";
import {
  getFriendlyBlockName,
  getLocalizedObjectMeta,
  useI18n,
} from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { descriptorNeedsLatex, useAddBlock } from "./blockActions";
import { BlockCard } from "./BlockCard";
import { ALL_BLOCK_GROUPS } from "./blockGroups";

/**
 * Expanded 476w overlay showing all 14 blocks in 4 friendly groups + instant search
 * (§5.7; design-a/index.html L483-493).
 */
export const AllBlocksPanel: React.FC = () => {
  const { lang, t } = useI18n();
  const objects = useSceneStore((s) => s.document.objects);
  const { latexUnavailable, handleAddBlock } = useAddBlock();
  const setAllBlocksOpen = useWorkbenchStore((s) => s.setAllBlocksOpen);

  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const presentTypes = useMemo(() => {
    const set = new Set<ObjectType>();
    for (const obj of objects) set.add(obj.type);
    return set;
  }, [objects]);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_BLOCK_GROUPS.map((group) => {
      const types = !q
        ? group.types
        : group.types.filter((type) => {
            const desc = objectRegistry[type];
            const zhFriendly = getFriendlyBlockName(type, "zh").toLowerCase();
            const enFriendly = getFriendlyBlockName(type, "en").toLowerCase();
            const zhMeta = getLocalizedObjectMeta(desc, "zh");
            const enMeta = getLocalizedObjectMeta(desc, "en");
            return (
              type.toLowerCase().includes(q) ||
              zhFriendly.includes(q) ||
              enFriendly.includes(q) ||
              zhMeta.displayName.toLowerCase().includes(q) ||
              enMeta.displayName.toLowerCase().includes(q) ||
              zhMeta.description.toLowerCase().includes(q) ||
              enMeta.description.toLowerCase().includes(q)
            );
          });
      return { ...group, types };
    }).filter((g) => g.types.length > 0);
  }, [query]);

  const firstMatch: ObjectType | null = filteredGroups[0]?.types[0] ?? null;

  const handlePick = (type: ObjectType) => {
    handleAddBlock(type, {
      displayNameOverride: getFriendlyBlockName(type, lang),
    });
    setAllBlocksOpen(false);
  };

  return (
    <aside className="h-full w-full bg-ms-surface rounded-ms-xl shadow-ms-3 px-5 pt-5 pb-4 flex flex-col select-none">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <h2 className="text-[18px] font-extrabold text-ms-ink">
          {t("drawerAllBlocks")}
        </h2>
        <button
          type="button"
          onClick={() => setAllBlocksOpen(false)}
          className="inline-flex items-center gap-1 text-[13px] font-bold text-primary-600 hover:text-primary-700 px-2 py-1 rounded-ms-xs hover:bg-primary-50 transition-colors"
        >
          <span>{t("drawerCollapse")}</span>
          <ChevronUp className="w-4 h-4" />
        </button>
      </div>

      {/* Search bar */}
      <div className="mt-3.5 h-10 rounded-[13px] bg-ms-sunken border-[1.5px] border-ms-line focus-within:border-primary-ring focus-within:bg-ms-surface flex items-center gap-2 px-3 shrink-0 transition-colors">
        <Search className="w-4 h-4 text-ms-faint shrink-0" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && firstMatch) {
              e.preventDefault();
              handlePick(firstMatch);
            } else if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setAllBlocksOpen(false);
            }
          }}
          placeholder={t("drawerSearchPh")}
          aria-label={t("drawerSearchPh")}
          className="flex-1 bg-transparent text-[13.5px] text-ms-ink placeholder:text-ms-faint outline-none min-w-0"
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Clear search"
            className="text-ms-faint hover:text-ms-ink p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : null}
      </div>

      {/* Grouped 5-col grid */}
      <div className="flex-1 min-h-0 overflow-y-auto mt-1 pr-1 -mr-1">
        {filteredGroups.length === 0 ? (
          <div className="py-12 text-center text-[13.5px] text-ms-muted">
            {lang === "zh" ? "没有找到匹配的积木" : "No matching blocks found"}
          </div>
        ) : (
          filteredGroups.map((group) => (
            <div key={group.id} className="mt-4 first:mt-3">
              <div className="text-[13px] font-bold text-ms-ink px-0.5 mb-2 flex items-center gap-2">
                <span>{t(group.labelKey)}</span>
                <span className="text-[11.5px] font-semibold text-ms-faint">
                  {lang === "zh"
                    ? `${group.types.length} 个`
                    : `${group.types.length}`}
                </span>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                {group.types.map((type) => {
                  const desc = objectRegistry[type];
                  const warnLatex = latexUnavailable && descriptorNeedsLatex(desc);
                  return (
                    <BlockCard
                      key={type}
                      type={type}
                      compact
                      added={presentTypes.has(type)}
                      needsLatexWarn={warnLatex}
                      onClick={() => handlePick(type)}
                    />
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </aside>
  );
};
