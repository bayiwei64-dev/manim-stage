import React, { useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Crosshair,
  Download,
  Terminal,
  Wrench,
} from "lucide-react";
import type { RenderError } from "../../services/api";
import { useI18n, type MessageKey } from "../../i18n";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { Button } from "../common";
import { FloatingCard } from "./FloatingCard";

export interface ErrorCardProps {
  error: RenderError;
  errorObjectName: string | null;
  errorShotNumber: number | null;
  canLocateNode: boolean;
  hasLineNumber: boolean;
  width: number;
  maxHeight: number;
  tail: "left" | "right" | "bottom" | "none";
  tailOffset: number;
  onLocate: () => void;
  onDismiss: () => void;
  style?: React.CSSProperties;
  className?: string;
}

const CATEGORY_TITLE_KEYS: Record<RenderError["category"], MessageKey> = {
  latex: "errorCardTitleLatex",
  syntax: "errorCardTitleSyntax",
  runtime: "errorCardTitleRuntime",
  env: "errorCardTitleEnv",
  timeout: "errorCardTitleTimeout",
  cancelled: "errorCardTitleCancelled",
  unknown: "errorCardTitleUnknown",
};

/**
 * Concept A calm, plain-language ErrorCard (§5.18, `error.png`):
 * Warm white card with `sun-50` amber `!` icon tile, plain-language title,
 * shot + object context pill, violet primary CTA "定位到出错的地方",
 * and quiet links for logs / copy error.
 */
export const ErrorCard: React.FC<ErrorCardProps> = ({
  error,
  errorObjectName,
  errorShotNumber,
  canLocateNode,
  hasLineNumber,
  width,
  maxHeight,
  tail,
  tailOffset,
  onLocate,
  onDismiss,
  style,
  className,
}) => {
  const { t } = useI18n();
  const isPlayground = useWorkbenchStore((s) => s.isPlayground);
  const envReport = useWorkbenchStore((s) => s.envReport);
  const setShowLogDrawer = useWorkbenchStore((s) => s.setShowLogDrawer);
  const setEnvModalOpen = useWorkbenchStore((s) => s.setEnvModalOpen);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const [copied, setCopied] = useState(false);
  const showTinyTexInstallCta = Boolean(
    !isPlayground &&
      error.category === "latex" &&
      envReport &&
      !envReport.readyForLatex
  );

  const titleKey = CATEGORY_TITLE_KEYS[error.category] ?? "errorCardTitleUnknown";
  const whereText =
    errorObjectName && errorShotNumber
      ? t("errorCardWhere", { name: errorObjectName, n: errorShotNumber })
      : errorObjectName
      ? `「${errorObjectName}」`
      : error.lineNumber
      ? `Line ${error.lineNumber}`
      : undefined;

  const handleCopyError = async () => {
    const lines = [
      `[${error.category}] ${error.title}`,
      whereText ? `Location: ${whereText}` : "",
      error.detail,
      error.suggestion ? `Suggestion: ${error.suggestion}` : "",
      error.rawLog ? `\n${error.rawLog}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(lines);
      setCopied(true);
      showToast(t("toastCopiedCmd"), "success");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast(t("toastCopyFailed"), "warning");
    }
  };

  return (
    <FloatingCard
      title={t(titleKey)}
      subtitle={whereText}
      icon={<AlertCircle className="w-5 h-5" />}
      iconTileClass="bg-sun-50 text-sun-800"
      tone="error"
      width={width}
      maxHeight={maxHeight}
      tail={tail}
      tailOffset={tailOffset}
      onClose={onDismiss}
      style={style}
      className={className}
    >
      {/* Calm explanation & helpful hint */}
      <div className="space-y-2 text-[12.5px] leading-relaxed text-ms-ink">
        <p>{error.detail || error.title}</p>
        {error.suggestion && (
          <div className="rounded-ms-sm bg-sun-50/70 border border-sun/35 px-2.5 py-2 text-[12px] text-sun-800 leading-relaxed">
            {error.suggestion}
          </div>
        )}
      </div>

      {/* Primary Action */}
      <div className="space-y-2 pt-0.5">
        {showTinyTexInstallCta && (
          <div className="rounded-ms-sm border border-primary-ring/80 bg-primary-25 p-2.5 space-y-2">
            <p className="text-[12px] text-primary-700 leading-relaxed">
              {t("errorCardTinytexHint")}
            </p>
            <Button
              variant="primary"
              size="sm"
              fullWidth
              onClick={() => setEnvModalOpen(true, "tinytex-install")}
              icon={<Download className="w-3.5 h-3.5" />}
            >
              {t("errorCardTinytexBtn")}
            </Button>
          </div>
        )}

        {(canLocateNode || hasLineNumber) && (
          <Button
            variant={showTinyTexInstallCta ? "soft" : "primary"}
            size="md"
            onClick={onLocate}
            icon={<Crosshair className="w-4 h-4" />}
            className="w-full"
          >
            {t("errorCardLocate")}
          </Button>
        )}

        {error.category === "env" && (
          <Button
            variant="soft"
            size="sm"
            onClick={() => setEnvModalOpen(true)}
            icon={<Wrench className="w-3.5 h-3.5" />}
            className="w-full"
          >
            {t("errorCardEnv")}
          </Button>
        )}

        {/* Quiet secondary links */}
        <div className="flex items-center justify-center gap-4 pt-1 text-[12px] font-semibold text-ms-muted">
          <button
            type="button"
            onClick={() => setShowLogDrawer(true)}
            className="inline-flex items-center gap-1 hover:text-primary-600 transition-colors"
          >
            <Terminal className="w-3.5 h-3.5" />
            {t("errorCardViewLog")}
          </button>
          <span className="text-ms-line-strong">·</span>
          <button
            type="button"
            onClick={() => void handleCopyError()}
            className="inline-flex items-center gap-1 hover:text-primary-600 transition-colors"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-mint-700" />
                <span className="text-mint-700">{t("codeCopiedBtn")}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                {t("errorCardCopy")}
              </>
            )}
          </button>
        </div>
      </div>
    </FloatingCard>
  );
};
