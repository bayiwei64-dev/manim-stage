import React, { useMemo, useRef } from "react";
import katex from "katex";
import { AlertTriangle, Download, Sparkles } from "lucide-react";
import { LATEX_SNIPPETS } from "../../core";
import { getLocalizedLatexSnippet, useI18n } from "../../i18n";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";

export interface LatexFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Highlights input in amber when located from ErrorCard */
  hasError?: boolean;
  /** Compact mode trims snippet list height inside FloatingCard */
  compact?: boolean;
  inputRef?: React.MutableRefObject<HTMLTextAreaElement | null>;
}

export const LatexField: React.FC<LatexFieldProps> = ({
  value,
  onChange,
  placeholder,
  hasError = false,
  compact = false,
  inputRef,
}) => {
  const { lang, t } = useI18n();
  const isPlayground = useWorkbenchStore((s) => s.isPlayground);
  const envReport = useWorkbenchStore((s) => s.envReport);
  const setEnvModalOpen = useWorkbenchStore((s) => s.setEnvModalOpen);
  const internalRef = useRef<HTMLTextAreaElement | null>(null);
  const textareaRef = inputRef ?? internalRef;
  const showTinyTexBanner = Boolean(
    !isPlayground && envReport && !envReport.readyForLatex
  );

  const rendered = useMemo(() => {
    const trimmed = value.trim();
    if (!trimmed) {
      return { ok: true as const, html: "" };
    }
    try {
      const html = katex.renderToString(trimmed, {
        displayMode: true,
        throwOnError: true,
        strict: false,
      });
      return { ok: true as const, html };
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message.replace(/^KaTeX parse error:\s*/i, "")
          : t("latexIncomplete");
      return { ok: false as const, error: message };
    }
  }, [value, t]);

  const insertSnippet = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(value ? `${value} ${snippet}` : snippet);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const next = value.slice(0, start) + snippet + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursorPos = start + snippet.length;
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const showErrorBorder = hasError || !rendered.ok;

  return (
    <div className="space-y-2">
      <textarea
        ref={textareaRef}
        rows={compact ? 2 : 3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder || t("latexPlaceholder")}
        spellCheck={false}
        className={`w-full rounded-ms-sm border-[1.5px] px-2.5 py-2 text-xs font-mono text-ms-ink outline-none resize-y leading-relaxed transition-colors ${
          showErrorBorder
            ? "bg-sun-50/40 border-sun focus:border-sun-800 ring-2 ring-sun/25"
            : "bg-ms-sunken border-ms-line focus:border-primary focus:bg-ms-surface"
        }`}
      />

      {/* Clickable LaTeX Quick-Snippet Toolbar */}
      <div className="space-y-1">
        <div className="flex items-center gap-1 text-[11px] font-medium text-ms-muted">
          <Sparkles className="w-3 h-3 text-primary" />
          <span>{t("latexQuickTitle")}</span>
        </div>
        <div
          className={`flex flex-wrap gap-1 overflow-y-auto p-1.5 rounded-ms-sm bg-ms-sunken border border-ms-line ${
            compact ? "max-h-[72px]" : "max-h-24"
          }`}
        >
          {LATEX_SNIPPETS.map((item) => {
            const loc = getLocalizedLatexSnippet(item, lang);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => insertSnippet(item.snippet)}
                title={`${loc.label}${loc.description ? ` · ${loc.description}` : ""}: ${item.snippet}`}
                className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-ms-surface hover:bg-primary-25 text-ms-muted hover:text-primary-600 border border-ms-line hover:border-primary-ring transition-colors"
              >
                {loc.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 0ms Live KaTeX Rendered Preview Box */}
      <div className="rounded-ms-md bg-ms-sunken border border-ms-line p-2.5 min-h-[52px] flex flex-col justify-center">
        <div className="text-[10.5px] text-ms-faint mb-1 flex items-center justify-between gap-2">
          <span>{t("latexLivePreview")}</span>
          {!rendered.ok && (
            <span className="text-sun-800 bg-sun-50 px-1.5 py-0.5 rounded-full font-semibold inline-flex items-center gap-1">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              {t("latexIncomplete")}
            </span>
          )}
        </div>
        {rendered.ok ? (
          rendered.html ? (
            <div
              className="katex-preview-box-light overflow-x-auto py-0.5 text-center text-ms-ink"
              dangerouslySetInnerHTML={{ __html: rendered.html }}
            />
          ) : (
            <div className="text-xs text-ms-faint text-center py-1">
              {t("latexEmptyHint")}
            </div>
          )
        ) : (
          <div className="text-[11px] text-sun-800 font-mono leading-relaxed break-words">
            {rendered.error}
          </div>
        )}
      </div>

      {/* One-Click TinyTeX banner when local backend lacks LaTeX */}
      {showTinyTexBanner && (
        <div className="rounded-ms-sm border border-primary-ring/80 bg-primary-25 px-2.5 py-2 flex flex-col gap-1.5">
          <p className="text-[11.5px] text-primary-700 leading-snug">
            {t("tinytexBannerNote")}
          </p>
          <div>
            <button
              type="button"
              onClick={() => setEnvModalOpen(true, "tinytex-install")}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[9px] bg-ms-cta text-white text-[11.5px] font-bold shadow-sm hover:brightness-105 active:scale-[0.985] transition-all"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{t("tinytexBannerBtn")}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
