import React from "react";
import { ChevronRight } from "lucide-react";
import { BUILTIN_TEMPLATES } from "../../templates";
import { useI18n } from "../../i18n";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";

export interface TemplatePromoProps {
  /** Compact link variant used at <=1280 / <900h breakpoints (§3.2). */
  compact?: boolean;
}

/**
 * Warm peach template gallery promo card pinned at the bottom of BlockDrawer
 * (§5.7; design-a/index.html L113-115 & L479-480).
 */
export const TemplatePromo: React.FC<TemplatePromoProps> = ({
  compact = false,
}) => {
  const { t } = useI18n();
  const setTemplateGalleryOpen = useWorkbenchStore(
    (s) => s.setTemplateGalleryOpen
  );

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => setTemplateGalleryOpen(true)}
        className="w-full rounded-ms-md px-3 py-2 flex items-center justify-between text-left transition-all hover:brightness-[0.98]"
        style={{
          background: "linear-gradient(135deg, #FFEEE3, #FFE3D2)",
        }}
      >
        <span className="text-[12.5px] font-bold text-[#5A2B12] truncate">
          {t("tplPromoSub", { n: BUILTIN_TEMPLATES.length })}
        </span>
        <ChevronRight className="w-4 h-4 text-peach-700 shrink-0" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setTemplateGalleryOpen(true)}
      className="w-full rounded-ms-lg p-3 flex items-center gap-2.5 text-left transition-all duration-fast ease-ms hover:brightness-[0.98] active:scale-[0.985]"
      style={{
        background: "linear-gradient(135deg, #FFEEE3, #FFE3D2)",
      }}
    >
      <svg
        width="34"
        height="34"
        viewBox="0 0 38 38"
        className="shrink-0"
        aria-hidden="true"
      >
        <rect width="38" height="38" rx="12" fill="#FFFFFF" />
        <path d="M12 25l5-11 4 7 2-3 4 7z" fill="#FFB38A" />
        <circle cx="25" cy="13" r="3" fill="#F4C04E" />
      </svg>

      <div className="flex-1 min-w-0">
        <div className="text-[14px] font-bold text-[#5A2B12] leading-tight truncate">
          {t("tplPromoTitle")}
        </div>
        <div className="text-[11.5px] text-[#8A4A28] mt-0.5 truncate">
          {t("tplPromoSub", { n: BUILTIN_TEMPLATES.length })}
        </div>
      </div>

      <ChevronRight className="w-4 h-4 text-peach-700 shrink-0" strokeWidth={2.6} />
    </button>
  );
};
