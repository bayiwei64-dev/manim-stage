import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, Terminal, X } from "lucide-react";
import { useI18n } from "../../i18n";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { Button, IconButton } from "../common";

export interface LogDrawerProps {}

/**
 * Concept A warm-light bottom Render Log Drawer (§5.19):
 * 220px warm white floating sheet with rounded top corners, monospace 12.5px log stream,
 * Copy all button, and Close button. Hidden in Playground mode.
 */
export const LogDrawer: React.FC<LogDrawerProps> = () => {
  const { t } = useI18n();
  const showLogDrawer = useWorkbenchStore((s) => s.showLogDrawer);
  const setShowLogDrawer = useWorkbenchStore((s) => s.setShowLogDrawer);
  const renderLogs = useWorkbenchStore((s) => s.renderLogs);
  const renderStage = useWorkbenchStore((s) => s.renderStage);
  const isPlayground = useWorkbenchStore((s) => s.isPlayground);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const [copied, setCopied] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (showLogDrawer && endRef.current) {
      endRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [renderLogs, showLogDrawer]);

  useEffect(() => {
    if (!showLogDrawer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowLogDrawer(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showLogDrawer, setShowLogDrawer]);

  if (!showLogDrawer || isPlayground) return null;

  const handleCopyAll = async () => {
    const text = renderLogs.join("\n");
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      showToast(t("toastCopiedCmd"), "success");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast(t("toastCopyFailed"), "warning");
    }
  };

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label={t("logDrawerTitle")}
      className="absolute left-3 right-3 bottom-3 h-[220px] z-log-drawer rounded-ms-xl bg-ms-surface border border-ms-line shadow-ms-3 flex flex-col overflow-hidden animate-ms-pop"
    >
      {/* Header */}
      <div className="shrink-0 h-11 px-4 border-b border-ms-line flex items-center justify-between gap-2 bg-ms-surface">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-primary-50 text-primary-600 flex items-center justify-center shrink-0">
            <Terminal className="w-3.5 h-3.5" />
          </div>
          <h3 className="text-[13.5px] font-extrabold text-ms-ink shrink-0">
            {t("logDrawerTitle")}
          </h3>
          {renderLogs.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-ms-sunken border border-ms-line text-[11px] font-mono text-ms-muted shrink-0">
              {renderLogs.length}
            </span>
          )}
          {renderStage && (
            <span className="text-[12px] text-ms-muted truncate">
              · {renderStage}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            variant="line"
            size="sm"
            disabled={renderLogs.length === 0}
            onClick={() => void handleCopyAll()}
            icon={
              copied ? (
                <Check className="w-3.5 h-3.5 text-mint-700" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )
            }
          >
            {copied ? t("codeCopiedBtn") : t("logCopyAll")}
          </Button>
          <IconButton
            label={t("closeBtn")}
            size="sm"
            onClick={() => setShowLogDrawer(false)}
          >
            <X className="w-4 h-4" />
          </IconButton>
        </div>
      </div>

      {/* Mono Log Output */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-2.5 bg-ms-sunken/70 font-mono text-[12.5px] leading-relaxed space-y-0.5">
        {renderLogs.length === 0 ? (
          <div className="text-ms-faint">{t("stageNoLogs")}</div>
        ) : (
          renderLogs.map((line, idx) => (
            <div
              key={idx}
              className={`whitespace-pre-wrap break-all ${
                /error|traceback|failed|exception/i.test(line)
                  ? "text-rose2-700 font-semibold"
                  : /warn/i.test(line)
                  ? "text-sun-800"
                  : "text-ms-ink/85"
              }`}
            >
              {line}
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>
    </section>
  );
};
