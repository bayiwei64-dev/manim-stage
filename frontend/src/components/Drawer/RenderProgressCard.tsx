import React from "react";
import { useI18n } from "../../i18n";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";

/**
 * In-drawer live render progress card pinned to the bottom of RenderDrawer
 * while rendering/exporting (§5.9; design-a/index.html L553-556).
 */
export const RenderProgressCard: React.FC = () => {
  const { t } = useI18n();
  const renderProgress = useWorkbenchStore((s) => s.renderProgress);
  const renderStatus = useWorkbenchStore((s) => s.renderStatus);
  const exportingMedia = useWorkbenchStore((s) => s.exportingMedia);
  const exportProgress = useWorkbenchStore((s) => s.exportProgress);
  const setShowLogDrawer = useWorkbenchStore((s) => s.setShowLogDrawer);
  const stopRender = useWorkbenchStore((s) => s.stopRender);

  const pct = Math.min(
    100,
    Math.max(
      0,
      Math.round(
        exportingMedia && renderStatus !== "running" && renderStatus !== "queued"
          ? exportProgress
          : renderProgress
      )
    )
  );

  return (
    <div className="rounded-[16px] bg-primary-25 border border-primary-ring/50 px-3.5 py-3">
      <div className="flex items-center gap-2 text-[13.5px] font-bold text-primary-700 tabular-nums">
        <span
          aria-hidden="true"
          className="w-4 h-4 rounded-full border-[2.5px] border-[#DCD5FF] border-t-primary ms-spin shrink-0"
        />
        <span>{t("renderProgress", { p: pct })}</span>
      </div>

      <div className="mt-2.5 h-2.5 rounded-full bg-[#EFE9F8] overflow-hidden">
        <div
          style={{
            width: `${Math.max(4, pct)}%`,
            background: "linear-gradient(90deg, #B9AEFF, #7C6CF2)",
          }}
          className="h-full rounded-full transition-[width] duration-DEFAULT ease-ms"
        />
      </div>

      <div className="mt-2.5 flex items-center justify-between text-[12.5px] font-semibold">
        <button
          type="button"
          onClick={() => setShowLogDrawer(true)}
          className="text-primary-600 hover:underline"
        >
          {t("renderViewLog")}
        </button>
        <button
          type="button"
          onClick={() => void stopRender()}
          className="text-ms-muted hover:text-ms-ink"
        >
          {t("renderCancel")}
        </button>
      </div>
    </div>
  );
};
