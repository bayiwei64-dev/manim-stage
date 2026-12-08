import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useI18n } from "../../i18n";
import type { TinyTexStatus } from "../../services/api";
import type { EnvModalFocus } from "../../store/useWorkbenchStore";
import { Button } from "../common";

export interface EnvDoctorTinyTexCardProps {
  cardRef: React.RefObject<HTMLDivElement>;
  envModalFocus: EnvModalFocus;
  tinyTexStatus: TinyTexStatus | null;
  tinyTexIsRunning: boolean;
  tinyTexJustInstalled: boolean;
  tinyTexStarting: boolean;
  tinyTexCancelling: boolean;
  onStartInstall: () => void;
  onCancelInstall: () => void;
}

export const EnvDoctorTinyTexCard: React.FC<EnvDoctorTinyTexCardProps> = ({
  cardRef,
  envModalFocus,
  tinyTexStatus,
  tinyTexIsRunning,
  tinyTexJustInstalled,
  tinyTexStarting,
  tinyTexCancelling,
  onStartInstall,
  onCancelInstall,
}) => {
  const { t } = useI18n();

  const tinyTexStageLabel =
    tinyTexStatus?.state === "downloading"
      ? t("tinytexStageDownloading")
      : tinyTexStatus?.state === "extracting"
        ? t("tinytexStageExtracting")
        : tinyTexStatus?.state === "configuring"
          ? t("tinytexStageConfiguring")
          : "";

  const isInstalledSuccess =
    tinyTexStatus?.state === "installed" && tinyTexJustInstalled;
  const isError = tinyTexStatus?.state === "error";
  const isFocused =
    envModalFocus === "tinytex" || envModalFocus === "tinytex-install";

  return (
    <div
      ref={cardRef}
      className={`rounded-ms-md border-[1.5px] p-4 space-y-3 transition-all ${
        isInstalledSuccess
          ? "border-mint/45 bg-mint-50"
          : isError
            ? "border-rose2/45 bg-rose2-50"
            : isFocused
              ? "border-primary bg-primary-25 shadow-[0_0_0_3px_#EFEBFF]"
              : "border-primary-ring bg-primary-25/85"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-ms-sm grid place-items-center shrink-0 mt-0.5 ${
              isInstalledSuccess
                ? "bg-mint/20 text-mint-700"
                : isError
                  ? "bg-rose2/20 text-rose2-700"
                  : "bg-primary-50 text-primary-600"
            }`}
          >
            {isInstalledSuccess ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : tinyTexIsRunning ? (
              <Loader2 className="w-4 h-4 ms-spin" />
            ) : isError ? (
              <AlertTriangle className="w-4 h-4" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0 space-y-1">
            <div
              className={`text-[14px] font-bold ${
                isInstalledSuccess
                  ? "text-mint-700"
                  : isError
                    ? "text-rose2-700"
                    : "text-primary-700"
              }`}
            >
              {isInstalledSuccess
                ? t("tinytexInstalledTitle")
                : t("tinytexCardTitle")}
            </div>
            <p className="text-[12.5px] text-ms-ink/80 leading-relaxed">
              {isInstalledSuccess
                ? t("tinytexInstalledDesc")
                : tinyTexIsRunning
                  ? tinyTexStatus?.message || tinyTexStageLabel
                  : t("tinytexCardDesc")}
            </p>
          </div>
        </div>

        {tinyTexIsRunning && tinyTexStatus && (
          <span className="shrink-0 font-mono text-[13px] font-bold text-primary-700 tabular-nums bg-ms-surface border border-primary-ring px-2.5 py-0.5 rounded-full">
            {Math.round(tinyTexStatus.progress)}%
          </span>
        )}
      </div>

      {/* Live progress bar during install */}
      {tinyTexIsRunning && tinyTexStatus && (
        <div className="space-y-1.5">
          <div className="w-full h-2.5 rounded-full bg-ms-surface border border-primary-ring/60 overflow-hidden">
            <div
              className="h-full rounded-full bg-ms-cta transition-[width] duration-300 ease-out"
              style={{
                width: `${Math.max(
                  4,
                  Math.min(100, Math.round(tinyTexStatus.progress))
                )}%`,
              }}
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[11.5px] text-ms-muted">
            <span className="truncate font-medium">
              {tinyTexStageLabel}
              {tinyTexStatus.stage && tinyTexStatus.stage !== tinyTexStageLabel
                ? ` · ${tinyTexStatus.stage}`
                : ""}
            </span>
            <Button
              variant="line"
              size="sm"
              disabled={tinyTexCancelling}
              loading={tinyTexCancelling}
              onClick={onCancelInstall}
              className="h-7 px-2.5 text-[12px]"
            >
              {tinyTexCancelling ? t("tinytexCancelling") : t("tinytexCancelBtn")}
            </Button>
          </div>
        </div>
      )}

      {/* Error banner */}
      {isError && tinyTexStatus && (
        <div className="rounded-ms-sm bg-ms-surface/85 border border-rose2/35 px-3 py-2 text-[12px] font-mono text-rose2-700 break-words leading-relaxed">
          {tinyTexStatus.error || tinyTexStatus.message}
        </div>
      )}

      {/* Install directory readout */}
      {tinyTexStatus?.installDir && (
        <div className="text-[11.5px] font-mono text-ms-faint truncate">
          {t("tinytexInstallPath")} {tinyTexStatus.installDir}
        </div>
      )}

      {/* Action CTA when idle or error */}
      {!tinyTexIsRunning && !isInstalledSuccess && (
        <div className="flex items-center gap-2 pt-0.5">
          <Button
            variant="primary"
            size="sm"
            loading={tinyTexStarting}
            icon={
              isError ? (
                <RefreshCw className="w-3.5 h-3.5" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )
            }
            onClick={onStartInstall}
          >
            {isError ? t("tinytexRetryBtn") : t("tinytexInstallBtn")}
          </Button>
        </div>
      )}
    </div>
  );
};
