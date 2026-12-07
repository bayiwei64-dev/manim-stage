import React, { useMemo, useRef, useState } from "react";
import katex from "katex";
import { AlertTriangle, ArrowDown, Sparkles, Wand2, X } from "lucide-react";
import {
  LATEX_SNIPPETS,
  autoIsolateLatexTokens,
  type MathTexObject,
} from "../../core";
import { getLocalizedLatexSnippet, useI18n } from "../../i18n";

interface FormulaDeriveWizardProps {
  sourceObject: MathTexObject;
  onConfirm: (newLatex: string) => void;
  onCancel: () => void;
}

function renderKatexSafe(
  tex: string,
  fallbackError: string
): { ok: true; html: string } | { ok: false; error: string } {
  const trimmed = tex.trim();
  if (!trimmed) return { ok: true, html: "" };
  try {
    return {
      ok: true,
      html: katex.renderToString(trimmed, {
        displayMode: true,
        throwOnError: true,
        strict: false,
      }),
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message.replace(/^KaTeX parse error:\s*/i, "")
          : fallbackError,
    };
  }
}

export const FormulaDeriveWizard: React.FC<FormulaDeriveWizardProps> = ({
  sourceObject,
  onConfirm,
  onCancel,
}) => {
  const { lang, t } = useI18n();
  const [nextLatex, setNextLatex] = useState<string>(sourceObject.props.latex);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const sourcePreview = useMemo(
    () => renderKatexSafe(sourceObject.props.latex, t("latexIncomplete")),
    [sourceObject.props.latex, t]
  );
  const nextPreview = useMemo(
    () => renderKatexSafe(nextLatex, t("latexIncomplete")),
    [nextLatex, t]
  );

  const sharedTokens = useMemo(
    () => autoIsolateLatexTokens(sourceObject.props.latex, nextLatex),
    [sourceObject.props.latex, nextLatex]
  );

  const insertSnippet = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      setNextLatex((prev) => (prev ? `${prev} ${snippet}` : snippet));
      return;
    }
    const start = el.selectionStart ?? nextLatex.length;
    const end = el.selectionEnd ?? nextLatex.length;
    const updated = nextLatex.slice(0, start) + snippet + nextLatex.slice(end);
    setNextLatex(updated);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + snippet.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const canSubmit = nextLatex.trim().length > 0 && nextPreview.ok;

  return (
    <div className="rounded-2xl border border-sky-400/45 bg-gradient-to-b from-[#16243D] to-[#111A2E] p-3.5 space-y-3 shadow-xl shadow-sky-500/10">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-200">
          <Sparkles className="w-4 h-4 text-amber-300" />
          <span>{t("deriveWizardTitle")}</span>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-700/60 transition-colors"
          title={t("closeBtn")}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Original formula */}
      <div className="rounded-xl bg-[#080D1A] border border-slate-400/15 px-3 py-2 space-y-1">
        <div className="text-[10px] text-slate-400">
          {t("deriveOriginalLabel", { name: sourceObject.name })}
        </div>
        {sourcePreview.ok && sourcePreview.html ? (
          <div
            className="katex-preview-box overflow-x-auto text-center py-0.5"
            dangerouslySetInnerHTML={{ __html: sourcePreview.html }}
          />
        ) : (
          <div className="text-xs font-mono text-slate-300 text-center">
            {sourceObject.props.latex}
          </div>
        )}
      </div>

      <div className="flex items-center justify-center text-sky-400/80 -my-1">
        <ArrowDown className="w-4 h-4" />
      </div>

      {/* Next formula input */}
      <div className="space-y-1.5">
        <label className="text-[11px] font-medium text-slate-200 block">
          {t("deriveNextLabel")}
        </label>
        <textarea
          ref={textareaRef}
          rows={3}
          value={nextLatex}
          onChange={(e) => setNextLatex(e.target.value)}
          spellCheck={false}
          placeholder={t("deriveNextPlaceholder")}
          className="w-full rounded-lg bg-[#0B1120] border border-sky-400/35 focus:border-sky-400 px-2.5 py-2 text-xs font-mono text-slate-100 outline-none resize-y leading-relaxed"
        />

        {/* Quick LaTeX chips */}
        <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto p-1.5 rounded-lg bg-[#0B1120]/70 border border-slate-400/10">
          {LATEX_SNIPPETS.slice(0, 12).map((item) => {
            const loc = getLocalizedLatexSnippet(item, lang);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => insertSnippet(item.snippet)}
                title={`${loc.label}: ${item.snippet}`}
                className="px-1.5 py-0.5 rounded text-[10px] bg-[#182235] hover:bg-sky-500/20 text-slate-200 hover:text-sky-200 border border-slate-400/15 transition-colors"
              >
                {loc.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live 0ms KaTeX preview */}
      <div className="rounded-xl bg-[#080D1A] border border-sky-400/20 px-3 py-2 min-h-[48px] flex flex-col justify-center">
        <div className="flex items-center justify-between text-[10px] text-slate-500 mb-0.5">
          <span>{t("derivePreviewLabel")}</span>
          {!nextPreview.ok && (
            <span className="text-amber-400 inline-flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />
              {t("latexIncomplete")}
            </span>
          )}
        </div>
        {nextPreview.ok ? (
          nextPreview.html ? (
            <div
              className="katex-preview-box overflow-x-auto text-center py-0.5"
              dangerouslySetInnerHTML={{ __html: nextPreview.html }}
            />
          ) : (
            <div className="text-[11px] text-slate-500 text-center">
              {t("latexEmptyHint")}
            </div>
          )
        ) : (
          <div className="text-[11px] font-mono text-amber-300/90 break-words">
            {nextPreview.error}
          </div>
        )}
      </div>

      {/* Auto-detected shared tokens preview */}
      <div className="rounded-xl bg-[#0B1120]/80 border border-slate-400/15 px-2.5 py-2 space-y-1.5">
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-slate-300 font-medium inline-flex items-center gap-1">
            <Wand2 className="w-3 h-3 text-sky-400" />
            {t("deriveSharedTokensLabel")}
          </span>
          <span className="font-mono text-sky-300">
            {t("deriveTokensCount", { count: sharedTokens.length })}
          </span>
        </div>
        {sharedTokens.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {sharedTokens.map((tok) => (
              <span
                key={tok}
                className="px-1.5 py-0.5 rounded text-[11px] font-mono bg-sky-500/15 text-sky-200 border border-sky-400/30"
              >
                {tok}
              </span>
            ))}
          </div>
        ) : (
          <div className="text-[10px] text-slate-500">{t("deriveNoTokens")}</div>
        )}
      </div>

      {/* Submit Actions */}
      <div className="flex items-center justify-end gap-2 pt-0.5">
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700 transition-colors"
        >
          {t("deriveCancel")}
        </button>
        <button
          type="button"
          disabled={!canSubmit}
          onClick={() => onConfirm(nextLatex)}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-sky-400 to-amber-300 hover:from-sky-300 hover:to-amber-200 text-slate-950 disabled:opacity-40 disabled:pointer-events-none shadow-md shadow-sky-500/20 transition-all"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {t("deriveConfirm")}
        </button>
      </div>
    </div>
  );
};
