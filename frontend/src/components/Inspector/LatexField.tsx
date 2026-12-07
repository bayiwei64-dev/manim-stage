import React, { useMemo, useRef } from "react";
import katex from "katex";
import { AlertTriangle, Sparkles } from "lucide-react";
import { LATEX_SNIPPETS } from "../../core";
import { getLocalizedLatexSnippet, useI18n } from "../../i18n";

interface LatexFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export const LatexField: React.FC<LatexFieldProps> = ({
  value,
  onChange,
  placeholder,
}) => {
  const { lang, t } = useI18n();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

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

  return (
    <div className="space-y-2">
      <textarea
        ref={textareaRef}
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder || t("latexPlaceholder")}
        spellCheck={false}
        className="w-full rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2.5 py-2 text-xs font-mono text-slate-100 outline-none resize-y leading-relaxed"
      />

      {/* Clickable LaTeX Quick-Snippet Toolbar */}
      <div className="space-y-1">
        <div className="flex items-center gap-1 text-[10px] text-slate-400">
          <Sparkles className="w-3 h-3 text-amber-400" />
          <span>{t("latexQuickTitle")}</span>
        </div>
        <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto p-1.5 rounded-lg bg-[#0B1120]/80 border border-slate-400/10">
          {LATEX_SNIPPETS.map((item) => {
            const loc = getLocalizedLatexSnippet(item, lang);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => insertSnippet(item.snippet)}
                title={`${loc.label}${loc.description ? ` · ${loc.description}` : ""}: ${item.snippet}`}
                className="px-2 py-0.5 rounded-md text-[11px] bg-[#182235] hover:bg-sky-500/20 text-slate-200 hover:text-sky-200 border border-slate-400/15 hover:border-sky-400/35 transition-colors"
              >
                {loc.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 0ms Live KaTeX Rendered Preview Box */}
      <div className="rounded-xl bg-[#080D1A] border border-slate-400/15 p-3 min-h-[56px] flex flex-col justify-center">
        <div className="text-[10px] text-slate-500 mb-1 flex items-center justify-between">
          <span>{t("latexLivePreview")}</span>
          {!rendered.ok && (
            <span className="text-amber-400 inline-flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />
              {t("latexIncomplete")}
            </span>
          )}
        </div>
        {rendered.ok ? (
          rendered.html ? (
            <div
              className="katex-preview-box overflow-x-auto py-0.5 text-center"
              dangerouslySetInnerHTML={{ __html: rendered.html }}
            />
          ) : (
            <div className="text-xs text-slate-500 text-center py-1">
              {t("latexEmptyHint")}
            </div>
          )
        ) : (
          <div className="text-[11px] text-amber-300/90 font-mono leading-relaxed break-words">
            {rendered.error}
          </div>
        )}
      </div>
    </div>
  );
};
