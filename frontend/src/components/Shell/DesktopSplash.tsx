import React from "react";
import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n";
import { Button } from "../common";

export interface DesktopSplashProps {
  phase: "booting" | "error";
  statusMessage?: string | null;
  error?: string | null;
  onRetry: () => void;
}

/**
 * Branded startup splash shown exclusively inside the Tauri v2 desktop shell
 * while the local bundled Python / Manim CE backend boots and passes /api/health.
 * Never rendered in web dev mode, CLI mode, or Playground mode.
 */
export const DesktopSplash: React.FC<DesktopSplashProps> = ({
  phase,
  statusMessage,
  error,
  onRetry,
}) => {
  const { t } = useI18n();
  const isError = phase === "error";

  return (
    <div
      role="status"
      aria-live="polite"
      className="h-screen w-screen overflow-hidden flex items-center justify-center bg-ms-bg text-ms-ink relative select-none p-6"
    >
      {/* Subtle warm lavender & peach ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-[420px] h-[420px] rounded-full opacity-35 blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(156,141,255,0.45) 0%, rgba(156,141,255,0) 70%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 w-[380px] h-[380px] rounded-full opacity-30 blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(255,179,138,0.45) 0%, rgba(255,179,138,0) 70%)",
        }}
      />

      <div className="relative z-10 w-full max-w-[440px] rounded-ms-xl bg-ms-surface border border-ms-line shadow-ms-2 px-8 py-9 flex flex-col items-center text-center gap-5 animate-ms-pop">
        {/* Lavender-wave ManimStage Brand Emblem */}
        <div
          className="w-[68px] h-[68px] rounded-[20px] grid place-items-center shadow-[0_10px_28px_rgba(108,90,230,0.34)]"
          style={{
            background: "linear-gradient(140deg, #9C8DFF, #6A57E6)",
          }}
        >
          <svg
            width="38"
            height="38"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M3 18c3-9 6-13 9-13s4 6 9 6"
              stroke="#fff"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="12" cy="5" r="2.4" fill="#FFD2B8" />
          </svg>
        </div>

        <div className="space-y-1">
          <h1 className="text-[22px] font-extrabold tracking-[-0.3px] text-ms-ink">
            {t("brandTitle")}
          </h1>
          <p className="text-[13px] text-ms-muted">
            {t("desktopSplashSubtitle")}
          </p>
        </div>

        {isError ? (
          <div className="w-full space-y-4 pt-1">
            <div className="rounded-ms-md border border-rose2/40 bg-rose2-50 p-4 text-left space-y-1.5">
              <div className="flex items-center gap-2 text-[13.5px] font-bold text-rose2-700">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{t("desktopSplashErrorTitle")}</span>
              </div>
              {error ? (
                <p className="text-[12px] font-mono text-rose2-700/90 break-words leading-relaxed">
                  {error}
                </p>
              ) : null}
              <p className="text-[12px] text-ms-muted leading-relaxed pt-0.5">
                {t("desktopSplashErrorHint")}
              </p>
            </div>

            <Button
              variant="primary"
              size="md"
              fullWidth
              icon={<RefreshCw className="w-4 h-4" />}
              onClick={onRetry}
            >
              {t("desktopSplashRetry")}
            </Button>
          </div>
        ) : (
          <div className="w-full space-y-3 pt-1">
            <div className="inline-flex items-center justify-center gap-2 text-[13.5px] font-semibold text-primary-700">
              <Loader2 className="w-4 h-4 ms-spin text-primary shrink-0" />
              <span>{statusMessage || t("desktopSplashStarting")}</span>
            </div>

            <div className="w-full h-1.5 rounded-full bg-primary-50 overflow-hidden">
              <div
                className="h-full w-2/5 rounded-full bg-ms-cta animate-pulse"
                style={{ marginLeft: "30%" }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
