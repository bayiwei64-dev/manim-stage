import React, { useState } from "react";
import {
  AlertOctagon,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Lightbulb,
  Wrench,
  X,
} from "lucide-react";
import { useI18n, type MessageKey } from "../../i18n";
import type { RenderError, RenderErrorCategory } from "../../services/api";

interface ErrorBannerProps {
  error: RenderError;
  canLocateNode: boolean;
  onLocate: () => void;
  onOpenEnvDoctor?: () => void;
  onDismiss: () => void;
}

const CATEGORY_KEYS: Record<RenderErrorCategory, MessageKey> = {
  latex: "errorCategoryLatex",
  syntax: "errorCategorySyntax",
  runtime: "errorCategoryRuntime",
  env: "errorCategoryEnv",
  timeout: "errorCategoryTimeout",
  cancelled: "errorCategoryCancelled",
  unknown: "errorCategoryUnknown",
};

export const ErrorBanner: React.FC<ErrorBannerProps> = ({
  error,
  canLocateNode,
  onLocate,
  onOpenEnvDoctor,
  onDismiss,
}) => {
  const { t } = useI18n();
  const [showRaw, setShowRaw] = useState(false);

  const categoryKey = CATEGORY_KEYS[error.category] ?? "errorCategoryUnknown";

  return (
    <div className="rounded-xl border border-rose-500/40 bg-[#1B1222]/95 shadow-xl overflow-hidden text-xs">
      <div className="p-3.5 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <AlertOctagon className="w-4 h-4 text-rose-400 shrink-0" />
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/20 text-rose-200 border border-rose-500/35">
              {t(categoryKey)}
            </span>
            <span className="font-semibold text-rose-100 text-[13px]">
              {error.title}
            </span>
            {error.lineNumber !== null && (
              <span className="font-mono text-[11px] text-rose-300/90 bg-rose-500/15 px-1.5 py-0.5 rounded">
                {t("errorLine", { line: error.lineNumber })}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="p-1 rounded-md text-rose-300/70 hover:text-white hover:bg-rose-500/20 transition-colors shrink-0"
            title={t("closeBtn")}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {error.detail && (
          <p className="text-rose-200/90 leading-relaxed whitespace-pre-wrap break-words font-mono text-[11px] bg-black/25 rounded-lg px-2.5 py-1.5 border border-rose-500/15">
            {error.detail}
          </p>
        )}

        {error.suggestion && (
          <div className="flex items-start gap-2 text-amber-200/95 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-2">
            <Lightbulb className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{error.suggestion}</span>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
          <div className="flex items-center gap-2">
            {(canLocateNode || error.lineNumber !== null) && (
              <button
                type="button"
                onClick={onLocate}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 border border-sky-400/35 font-medium transition-colors"
              >
                <Crosshair className="w-3.5 h-3.5" />
                {t("errorLocateBtn")}
              </button>
            )}

            {error.category === "env" && onOpenEnvDoctor && (
              <button
                type="button"
                onClick={onOpenEnvDoctor}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/35 font-medium transition-colors"
              >
                <Wrench className="w-3.5 h-3.5" />
                {t("errorEnvDoctorBtn")}
              </button>
            )}
          </div>

          {error.rawLog && (
            <button
              type="button"
              onClick={() => setShowRaw((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 transition-colors"
            >
              {showRaw ? (
                <>
                  {t("errorHideRaw")} <ChevronUp className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  {t("errorShowRaw")} <ChevronDown className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {showRaw && error.rawLog && (
        <pre className="max-h-40 overflow-auto bg-[#080C16] border-t border-rose-500/20 p-3 text-[11px] font-mono text-slate-300 leading-relaxed whitespace-pre-wrap break-all">
          {error.rawLog}
        </pre>
      )}
    </div>
  );
};
