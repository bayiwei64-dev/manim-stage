import React, { useMemo, useRef, useState } from "react";
import katex from "katex";
import { AlertTriangle, ArrowDown, Sparkles, Wand2, X } from "lucide-react";
import {
  LATEX_SNIPPETS,
  autoIsolateLatexTokens,
  type MathTexObject,
} from "../../core";
import { getLocalizedLatexSnippet, useI18n } from "../../i18n";
import { Button, IconButton } from "../common";

export interface FormulaDeriveWizardProps {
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
    <div className="rounded-ms-lg border-[1.5px] border-primary-ring bg-primary-25/50 p-3 space-y-2.5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-primary-700">
          <Sparkles className="w-4 h-4 text-primary" />
          <span>{t("deriveWizardTitle")}</span>
        </div>
        <IconButton
          label={t("closeBtn")}
          size="sm"
          onClick={onCancel}
        >
          <X className="w-3.5 h-3.5" />
        </IconButton>
      </div>

      {/* Original formula */}
      <div className="rounded-ms-sm bg-ms-surface border border-ms-line px-3 py-2 space-y-1">
        <div className="text-[10.5px] font-medium text-ms-faint">
          {t("deriveOriginalLabel", { name: sourceObject.name })}
        </div>
        {sourcePreview.ok && sourcePreview.html ? (
          <div
            className="katex-preview-box-light overflow-x-auto text-center py-0.5 text-ms-ink"
            dangerouslySetInnerHTML={{ __html: sourcePreview.html }}
          />
        ) : (
          <div className="text-xs font-mono text-ms-muted text-center">
            {sourceObject.props.latex}
          </div>
        )}
      </div>

      <div className="flex items-center justify-center text-primary -my-1">
        <ArrowDown className="w-4 h-4" />
      </div>

      {/* Next formula input */}
      <div className="space-y-1.5">
        <label className="text-[11.5px] font-bold text-ms-ink block">
          {t("deriveNextLabel")}
        </label>
        <textarea
          ref={textareaRef}
          rows={3}
          value={nextLatex}
          onChange={(e) => setNextLatex(e.target.value)}
          spellCheck={false}
          placeholder={t("deriveNextPlaceholder")}
          className="w-full rounded-ms-sm bg-ms-surface border-[1.5px] border-primary-ring focus:border-primary px-2.5 py-2 text-xs font-mono text-ms-ink outline-none resize-y leading-relaxed"
        />

        {/* Quick LaTeX chips */}
        <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto p-1.5 rounded-ms-sm bg-ms-sunken border border-ms-line">
          {LATEX_SNIPPETS.slice(0, 12).map((item) => {
            const loc = getLocalizedLatexSnippet(item, lang);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => insertSnippet(item.snippet)}
                title={`${loc.label}: ${item.snippet}`}
                className="px-1.5 py-0.5 rounded-md text-[10.5px] font-medium bg-ms-surface hover:bg-primary-25 text-ms-muted hover:text-primary-600 border border-ms-line hover:border-primary-ring transition-colors"
              >
                {loc.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live 0ms KaTeX preview */}
      <div className="rounded-ms-sm bg-ms-surface border border-ms-line px-3 py-2 min-h-[48px] flex flex-col justify-center">
        <div className="flex items-center justify-between text-[10.5px] text-ms-faint mb-0.5">
          <span>{t("derivePreviewLabel")}</span>
          {!nextPreview.ok && (
            <span className="text-sun-800 bg-sun-50 px-1.5 py-0.5 rounded-full font-semibold inline-flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />
              {t("latexIncomplete")}
            </span>
          )}
        </div>
        {nextPreview.ok ? (
          nextPreview.html ? (
            <div
              className="katex-preview-box-light overflow-x-auto text-center py-0.5 text-ms-ink"
              dangerouslySetInnerHTML={{ __html: nextPreview.html }}
            />
          ) : (
            <div className="text-[11px] text-ms-faint text-center">
              {t("latexEmptyHint")}
            </div>
          )
        ) : (
          <div className="text-[11px] font-mono text-sun-800 break-words">
            {nextPreview.error}
          </div>
        )}
      </div>

      {/* Auto-detected shared tokens preview */}
      <div className="rounded-ms-sm bg-ms-surface border border-ms-line px-2.5 py-2 space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-ms-ink font-semibold inline-flex items-center gap-1">
            <Wand2 className="w-3 h-3 text-primary" />
            {t("deriveSharedTokensLabel")}
          </span>
          <span className="font-mono font-semibold text-primary-600">
            {t("deriveTokensCount", { count: sharedTokens.length })}
          </span>
        </div>
        {sharedTokens.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {sharedTokens.map((tok) => (
              <span
                key={tok}
                className="px-1.5 py-0.5 rounded-md text-[11px] font-mono bg-primary-50 text-primary-700 border border-primary-ring"
              >
                {tok}
              </span>
            ))}
          </div>
        ) : (
          <div className="text-[11px] text-ms-faint">{t("deriveNoTokens")}</div>
        )}
      </div>

      {/* Submit Actions */}
      <div className="flex items-center justify-end gap-2 pt-0.5">
        <Button variant="line" size="sm" onClick={onCancel}>
          {t("deriveCancel")}
        </Button>
        <Button
          variant="primary"
          size="sm"
          disabled={!canSubmit}
          onClick={() => onConfirm(nextLatex)}
          icon={<Sparkles className="w-3.5 h-3.5" />}
        >
          {t("deriveConfirm")}
        </Button>
      </div>
    </div>
  );
};
