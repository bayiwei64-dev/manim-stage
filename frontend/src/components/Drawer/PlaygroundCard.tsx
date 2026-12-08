import React from "react";
import { Copy, Download, Sparkles, Terminal } from "lucide-react";
import { useProjectIO } from "../../hooks/useProjectIO";
import { useI18n } from "../../i18n";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { Button } from "../common";

export interface PlaygroundCardProps {
  effectiveCode: string;
}

/**
 * Step ③ drawer replacement when running in static Online Playground mode (§5.9).
 */
export const PlaygroundCard: React.FC<PlaygroundCardProps> = ({
  effectiveCode,
}) => {
  const { t } = useI18n();
  const { copyPython, exportPython } = useProjectIO();
  const setPlaygroundModalOpen = useWorkbenchStore(
    (s) => s.setPlaygroundModalOpen
  );
  const setActiveStep = useWorkbenchStore((s) => s.setActiveStep);

  return (
    <aside className="h-full bg-ms-surface rounded-ms-xl shadow-ms-1 px-[18px] pt-6 pb-4 flex flex-col select-none">
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="flex flex-col items-center text-center pt-2">
          <div className="w-16 h-16 rounded-ms-xl bg-primary-50 text-primary-600 grid place-items-center">
            <Sparkles className="w-7 h-7" />
          </div>
          <h2 className="text-[18px] font-extrabold text-ms-ink mt-4 leading-snug">
            {t("playgroundCardTitle")}
          </h2>
          <p className="text-[13px] text-ms-muted mt-2 leading-relaxed">
            {t("playgroundCardSub")}
          </p>
        </div>

        <div className="mt-6 space-y-2.5">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Copy className="w-4 h-4" />}
            onClick={() => void copyPython(effectiveCode)}
          >
            {t("playgroundCardCopy")}
          </Button>

          <Button
            variant="line"
            size="md"
            fullWidth
            icon={<Download className="w-4 h-4" />}
            onClick={() => exportPython(effectiveCode)}
          >
            {t("renderMenuDownloadPy")}
          </Button>

          <Button
            variant="soft"
            size="md"
            fullWidth
            icon={<Terminal className="w-4 h-4" />}
            onClick={() => setPlaygroundModalOpen(true)}
          >
            {t("playgroundCardLocal")}
          </Button>
        </div>
      </div>

      <div className="shrink-0 pt-3">
        <Button
          variant="ghost"
          size="md"
          fullWidth
          onClick={() => setActiveStep(1, "user")}
        >
          {t("resultBackToEdit")}
        </Button>
      </div>
    </aside>
  );
};
