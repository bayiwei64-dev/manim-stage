import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Code2,
  Copy,
  Download,
  Maximize2,
  Minimize2,
  RotateCcw,
  X,
} from "lucide-react";
import { findLinesByNodeId, type CompileResult } from "../../core";
import { useProjectIO } from "../../hooks/useProjectIO";
import { useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { Button, IconButton, Toggle } from "../common";
import { CodeViewer } from "../Stage/CodeViewer";

export interface CodeDrawerProps {
  compiled: CompileResult;
  effectiveCode: string;
}

/**
 * Concept A warm-light slide-over Python CodeDrawer (§5.17, `code.png`):
 * - Right slide-over (`620px`, or full main-area width when `codeDrawerMaximized`), NO scrim
 * - Light CodeMirror 6 with lavender sourceMap highlight matching selected object/action/step
 * - Header: Copy, Download .py, Maximize/Restore, Close
 * - Legend bar + Bottom free-edit Toggle with inline warning & Restore button
 */
export const CodeDrawer: React.FC<CodeDrawerProps> = ({
  compiled,
  effectiveCode,
}) => {
  const { lang, t } = useI18n();
  const document = useSceneStore((s) => s.document);
  const { copyPython, exportPython } = useProjectIO();

  const codeDrawerOpen = useWorkbenchStore((s) => s.codeDrawerOpen);
  const codeDrawerMaximized = useWorkbenchStore((s) => s.codeDrawerMaximized);
  const setCodeDrawerOpen = useWorkbenchStore((s) => s.setCodeDrawerOpen);
  const codeEditUnlocked = useWorkbenchStore((s) => s.codeEditUnlocked);
  const unlockCodeEdit = useWorkbenchStore((s) => s.unlockCodeEdit);
  const restoreVisualSync = useWorkbenchStore((s) => s.restoreVisualSync);
  const setCustomCode = useWorkbenchStore((s) => s.setCustomCode);
  const selection = useWorkbenchStore((s) => s.selection);
  const highlightedErrorLine = useWorkbenchStore((s) => s.highlightedErrorLine);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const [copied, setCopied] = useState(false);

  // Close drawer on Escape
  useEffect(() => {
    if (!codeDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setCodeDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [codeDrawerOpen, setCodeDrawerOpen]);

  const { activeRange, activeNodeLabel } = useMemo(() => {
    if (codeEditUnlocked) {
      return { activeRange: null, activeNodeLabel: null };
    }
    if (selection.kind === "object") {
      const obj = document.objects.find((o) => o.id === selection.objectId);
      return {
        activeRange:
          findLinesByNodeId(compiled.sourceMap, selection.objectId) ?? null,
        activeNodeLabel: obj?.name ?? null,
      };
    }
    if (selection.kind === "action") {
      const step = document.timeline.find((s) => s.id === selection.stepId);
      let label: string | null = step?.label ?? null;
      if (step && step.kind === "play") {
        const act = step.actions.find((a) => a.id === selection.actionId);
        if (act) {
          const obj = document.objects.find((o) => o.id === act.objectId);
          if (obj) label = obj.name;
        }
      }
      return {
        activeRange:
          findLinesByNodeId(compiled.sourceMap, selection.actionId) ??
          findLinesByNodeId(compiled.sourceMap, selection.stepId) ??
          null,
        activeNodeLabel: label,
      };
    }
    if (selection.kind === "step") {
      const step = document.timeline.find((s) => s.id === selection.stepId);
      return {
        activeRange:
          findLinesByNodeId(compiled.sourceMap, selection.stepId) ?? null,
        activeNodeLabel: step?.label ?? null,
      };
    }
    return { activeRange: null, activeNodeLabel: null };
  }, [
    codeEditUnlocked,
    selection,
    compiled.sourceMap,
    document.objects,
    document.timeline,
  ]);

  if (!codeDrawerOpen) return null;

  const lineCount = effectiveCode.split("\n").length;

  const handleCopy = async () => {
    const ok = await copyPython(effectiveCode);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleToggleFreeEdit = (next: boolean) => {
    if (next) {
      unlockCodeEdit(effectiveCode);
    } else {
      restoreVisualSync();
      showToast(t("toastRestoredSync"), "info");
    }
  };

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-label={t("codeDrawerTitle")}
      className={`absolute top-2 bottom-2 right-2 z-code-drawer rounded-ms-xl bg-ms-surface border border-ms-line shadow-ms-3 flex flex-col overflow-hidden animate-ms-pop ${
        codeDrawerMaximized
          ? "left-2"
          : "w-[620px] max-w-[calc(100%-16px)]"
      }`}
    >
      {/* Header (`code.png`) */}
      <div className="shrink-0 px-4 py-3 border-b border-ms-line flex items-center justify-between gap-2 bg-ms-surface">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-ms-sm bg-primary-50 text-primary-600 flex items-center justify-center shrink-0">
            <Code2 className="w-[18px] h-[18px]" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[15.5px] font-extrabold text-ms-ink leading-tight truncate">
              {t("codeDrawerTitle")}
            </h2>
            <div className="flex items-center gap-1.5 text-[11.5px] text-ms-muted mt-0.5 truncate">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  codeEditUnlocked ? "bg-sun" : "bg-mint"
                }`}
              />
              <span className="truncate">
                {codeEditUnlocked
                  ? t("codeDrawerUnlocked")
                  : t("codeDrawerSynced")}
              </span>
              <span className="text-ms-decor">·</span>
              <span className="font-mono text-ms-faint truncate">
                {document.settings.sceneClassName}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            variant="line"
            size="sm"
            onClick={() => void handleCopy()}
            icon={
              copied ? (
                <Check className="w-3.5 h-3.5 text-mint-700" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )
            }
          >
            {copied ? t("codeCopiedBtn") : t("codeCopy")}
          </Button>

          <Button
            variant="soft"
            size="sm"
            onClick={() => exportPython(effectiveCode)}
            icon={<Download className="w-3.5 h-3.5" />}
          >
            {t("codeDownload")}
          </Button>

          <IconButton
            label={
              codeDrawerMaximized
                ? lang === "en"
                  ? "Restore width"
                  : "恢复默认宽度"
                : lang === "en"
                ? "Expand full width"
                : "最大化代码区"
            }
            size="sm"
            onClick={() => setCodeDrawerOpen(true, !codeDrawerMaximized)}
          >
            {codeDrawerMaximized ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </IconButton>

          <IconButton
            label={t("closeBtn")}
            size="sm"
            onClick={() => setCodeDrawerOpen(false)}
          >
            <X className="w-4 h-4" />
          </IconButton>
        </div>
      </div>

      {/* Warm Light CodeMirror 6 Body */}
      <div className="flex-1 min-h-0 overflow-hidden bg-ms-sunken">
        <CodeViewer
          code={effectiveCode}
          activeRange={activeRange}
          errorLine={highlightedErrorLine}
          unlocked={codeEditUnlocked}
          hideHeader
          onChangeCode={setCustomCode}
        />
      </div>

      {/* Lavender SourceMap Highlight Legend Bar */}
      <div className="shrink-0 px-4 py-2 bg-ms-surface border-t border-ms-line flex items-center justify-between gap-2 text-[11.5px] text-ms-muted">
        <div className="flex items-center gap-2 min-w-0">
          {activeNodeLabel && activeRange ? (
            <>
              <span className="w-2.5 h-2.5 rounded-sm bg-primary/25 border-l-2 border-primary shrink-0" />
              <span className="truncate font-medium text-ms-ink">
                {t("codeLegend", { name: activeNodeLabel })}
              </span>
            </>
          ) : (
            <span className="text-ms-faint truncate">
              {codeEditUnlocked
                ? t("codeDrawerUnlocked")
                : t("codeDrawerSynced")}
            </span>
          )}
        </div>
        <span className="font-mono text-ms-faint shrink-0 whitespace-nowrap">
          {t("codeLinesUnit", { count: lineCount })}
        </span>
      </div>

      {/* Bottom Free-Edit Toggle & Restore Controls (`code.png`) */}
      <div className="shrink-0 px-4 py-3 bg-ms-surface-2 border-t border-ms-line space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[13px] font-bold text-ms-ink">
              {t("codeFreeEdit")}
            </div>
            <div className="text-[11.5px] text-ms-muted mt-0.5">
              {t("codeFreeEditSub")}
            </div>
          </div>
          <Toggle
            checked={codeEditUnlocked}
            aria-label={t("codeFreeEdit")}
            onChange={handleToggleFreeEdit}
          />
        </div>

        {codeEditUnlocked && (
          <div className="flex items-center justify-between gap-3 rounded-ms-sm bg-sun-50 border border-sun/45 px-3 py-2">
            <div className="flex items-start gap-2 text-[11.5px] text-sun-800 leading-snug min-w-0">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{t("codeFreeEditWarn")}</span>
            </div>
            <Button
              variant="line"
              size="sm"
              onClick={() => {
                restoreVisualSync();
                showToast(t("toastRestoredSync"), "info");
              }}
              icon={<RotateCcw className="w-3.5 h-3.5" />}
              className="shrink-0"
            >
              {t("codeRestore")}
            </Button>
          </div>
        )}
      </div>
    </aside>
  );
};
