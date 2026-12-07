import React, { useEffect, useRef, useState } from "react";
import { EditorState, RangeSetBuilder, StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView } from "@codemirror/view";
import { basicSetup } from "codemirror";
import { python } from "@codemirror/lang-python";
import { oneDark } from "@codemirror/theme-one-dark";
import {
  Check,
  Copy,
  Download,
  Lock,
  RotateCcw,
  Unlock,
} from "lucide-react";
import { useI18n } from "../../i18n";

interface LineRange {
  startLine: number;
  endLine: number;
}

interface HighlightPayload {
  activeRange: LineRange | null;
  errorLine: number | null;
}

const setHighlightsEffect = StateEffect.define<HighlightPayload>();

const activeLineDeco = Decoration.line({ class: "cm-sourcemap-highlight" });
const errorLineDeco = Decoration.line({ class: "cm-error-line-highlight" });

const highlightField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(deco, tr) {
    let next = deco.map(tr.changes);
    for (const eff of tr.effects) {
      if (eff.is(setHighlightsEffect)) {
        const builder = new RangeSetBuilder<Decoration>();
        const totalLines = tr.state.doc.lines;
        const { activeRange, errorLine } = eff.value;

        const entries: Array<{ pos: number; deco: Decoration }> = [];

        if (activeRange) {
          const s = Math.max(1, Math.min(totalLines, activeRange.startLine));
          const e = Math.max(s, Math.min(totalLines, activeRange.endLine));
          for (let ln = s; ln <= e; ln++) {
            entries.push({
              pos: tr.state.doc.line(ln).from,
              deco: activeLineDeco,
            });
          }
        }

        if (errorLine && errorLine >= 1 && errorLine <= totalLines) {
          entries.push({
            pos: tr.state.doc.line(errorLine).from,
            deco: errorLineDeco,
          });
        }

        entries.sort((a, b) => a.pos - b.pos);
        for (const item of entries) {
          builder.add(item.pos, item.pos, item.deco);
        }
        next = builder.finish();
      }
    }
    return next;
  },
  provide: (f) => EditorView.decorations.from(f),
});

interface CodeViewerProps {
  code: string;
  activeRange: LineRange | null;
  errorLine: number | null;
  unlocked: boolean;
  /** Compact single-line toolbar mode (e.g. inside 50/50 split view) */
  compact?: boolean;
  onUnlock: () => void;
  onRestoreSync: () => void;
  onChangeCode: (nextCode: string) => void;
  onCopy: () => void;
  onDownload: () => void;
}

export const CodeViewer: React.FC<CodeViewerProps> = ({
  code,
  activeRange,
  errorLine,
  unlocked,
  compact = false,
  onUnlock,
  onRestoreSync,
  onChangeCode,
  onCopy,
  onDownload,
}) => {
  const { t } = useI18n();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChangeCode);
  onChangeRef.current = onChangeCode;

  const [copied, setCopied] = useState(false);

  // Mount / rebuild CodeMirror when unlocked editability switches
  useEffect(() => {
    const parent = hostRef.current;
    if (!parent) return;

    const extensions = [
      basicSetup,
      python(),
      oneDark,
      highlightField,
      EditorState.readOnly.of(!unlocked),
      EditorView.editable.of(unlocked),
      EditorView.updateListener.of((update) => {
        if (update.docChanged && unlocked) {
          onChangeRef.current(update.state.doc.toString());
        }
      }),
    ];

    const state = EditorState.create({
      doc: code,
      extensions,
    });

    const view = new EditorView({
      state,
      parent,
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlocked]);

  // Keep doc synced when external IR updates code
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== code) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: code },
      });
    }
  }, [code]);

  // Apply sourceMap & error line highlights + smooth scroll into view
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const totalLines = view.state.doc.lines;
    const targetLine = errorLine ?? activeRange?.startLine ?? null;
    const effects = [setHighlightsEffect.of({ activeRange, errorLine })];

    if (targetLine && targetLine >= 1 && targetLine <= totalLines) {
      const pos = view.state.doc.line(targetLine).from;
      view.dispatch({
        effects: [...effects, EditorView.scrollIntoView(pos, { y: "center" })],
      });
    } else {
      view.dispatch({ effects });
    }
  }, [activeRange, errorLine, code]);

  const handleCopyClick = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      onCopy();
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onCopy();
    }
  };

  const lineCount = code.split("\n").length;

  return (
    <div className="h-full flex flex-col bg-[#0B1120] rounded-xl border border-slate-400/15 overflow-hidden">
      {/* Toolbar */}
      <div className="px-3 py-1.5 bg-[#131C31] border-b border-slate-400/15 flex items-center justify-between gap-2 shrink-0 overflow-x-auto">
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          {unlocked ? (
            <span
              title={t("codeUnlockedBadge")}
              className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/35 whitespace-nowrap shrink-0"
            >
              <Unlock className="w-3 h-3 shrink-0" />
              {compact ? t("codeUnlockedCompact") : t("codeUnlockedBadge")}
            </span>
          ) : (
            <span
              title={t("codeSyncBadge")}
              className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/30 whitespace-nowrap shrink-0"
            >
              <Lock className="w-3 h-3 shrink-0" />
              {compact ? t("codeSyncCompact") : t("codeSyncBadge")}
            </span>
          )}
          {!compact && (
            <span className="text-[11px] font-mono text-slate-500 hidden lg:inline whitespace-nowrap shrink-0">
              {t("codeLinesUnit", { count: lineCount })}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {unlocked ? (
            <button
              type="button"
              onClick={onRestoreSync}
              className={`inline-flex items-center gap-1 rounded-lg font-medium bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-400/30 transition-colors whitespace-nowrap shrink-0 ${
                compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1 text-xs"
              }`}
              title={t("codeRestoreBtn")}
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              {compact ? t("codeRestoreCompact") : t("codeRestoreBtn")}
            </button>
          ) : (
            <button
              type="button"
              onClick={onUnlock}
              className={`inline-flex items-center gap-1 rounded-lg font-medium bg-[#182235] hover:bg-[#1E2A42] text-slate-200 border border-slate-400/20 transition-colors whitespace-nowrap shrink-0 ${
                compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1 text-xs"
              }`}
              title={t("codeUnlockBtn")}
            >
              <Unlock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              {compact ? t("codeUnlockCompact") : t("codeUnlockBtn")}
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleCopyClick()}
            className={`inline-flex items-center gap-1 rounded-lg font-medium bg-[#182235] hover:bg-[#1E2A42] text-slate-200 border border-slate-400/20 transition-colors whitespace-nowrap shrink-0 ${
              compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1 text-xs"
            }`}
            title={t("codeCopyBtn")}
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                {t("codeCopiedBtn")}
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                {t("codeCopyBtn")}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onDownload}
            className={`inline-flex items-center gap-1 rounded-lg font-medium bg-[#182235] hover:bg-[#1E2A42] text-slate-200 border border-slate-400/20 transition-colors whitespace-nowrap shrink-0 ${
              compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1 text-xs"
            }`}
            title={t("codeDownloadPy")}
          >
            <Download className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            {compact ? ".py" : t("codeDownloadPy")}
          </button>
        </div>
      </div>

      {/* CodeMirror mount host */}
      <div ref={hostRef} className="cm-studio-wrapper flex-1 min-h-0 overflow-hidden" />
    </div>
  );
};
