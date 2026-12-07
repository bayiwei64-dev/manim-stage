import React, { useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  RefreshCw,
  Sparkles,
  Terminal,
  X,
} from "lucide-react";
import { useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { downloadTextFile } from "../../services/api";

interface PlaygroundModalProps {
  effectiveCode: string;
}

const LOCAL_COMMANDS = [
  {
    id: "pip",
    labelEn: "Python CLI (Cross-platform)",
    labelZh: "一行命令启动（跨平台）",
    cmd: "pip install manim-stage && manim-stage",
  },
  {
    id: "win",
    labelEn: "Windows (from repo)",
    labelZh: "Windows 源码一键启动",
    cmd: "start.bat",
  },
  {
    id: "unix",
    labelEn: "macOS / Linux (from repo)",
    labelZh: "macOS / Linux 源码一键启动",
    cmd: "./scripts/dev.sh",
  },
];

export const PlaygroundModal: React.FC<PlaygroundModalProps> = ({
  effectiveCode,
}) => {
  const { lang, t } = useI18n();
  const sceneClassName = useSceneStore((s) => s.document.settings.sceneClassName);

  const {
    playgroundModalOpen,
    setPlaygroundModalOpen,
    isBuildPlayground,
    checkEnv,
    showToast,
  } = useWorkbenchStore();

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  if (!playgroundModalOpen) return null;

  const copyText = async (id: string, value: string, toastMsg: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      showToast(toastMsg, "success");
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      showToast(t("toastCopyFailed"), "warning");
    }
  };

  const handleDownloadPy = () => {
    const safeName = (sceneClassName || "scene").replace(/[^\w-]/g, "_");
    downloadTextFile(
      `${safeName}.py`,
      effectiveCode,
      "text/x-python;charset=utf-8"
    );
    showToast(t("toastExportedPy", { filename: `${safeName}.py` }), "success");
  };

  const handleRetryBackend = async () => {
    if (retrying) return;
    setRetrying(true);
    const connected = await checkEnv({ forceRecheck: true });
    setRetrying(false);
    if (connected) {
      setPlaygroundModalOpen(false);
      showToast(t("playgroundBackendConnected"), "success");
    } else {
      showToast(t("playgroundBackendStillOffline"), "info");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={() => setPlaygroundModalOpen(false)}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-[#131C31] border border-indigo-400/30 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-400/15 bg-gradient-to-r from-[#0F172A] via-[#15203A] to-[#0F172A] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/35 flex items-center justify-center text-indigo-300">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                {t("playgroundTitle")}
              </h2>
              <p className="text-xs text-slate-400">{t("playgroundSubtitle")}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPlaygroundModalOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/50 transition-colors"
            title={t("closeBtn")}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          <p className="text-xs text-slate-300 leading-relaxed bg-[#0F172A]/80 border border-slate-400/15 rounded-xl p-3.5">
            {t("playgroundBody")}
          </p>

          {/* Primary Actions: Copy & Download .py */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() =>
                void copyText("py", effectiveCode, t("toastCopiedPy"))
              }
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-sky-400 to-blue-500 hover:from-sky-300 hover:to-blue-400 text-slate-950 shadow-lg shadow-sky-500/20 transition-all"
            >
              {copiedId === "py" ? (
                <>
                  <Check className="w-4 h-4" />
                  {t("codeCopiedBtn")}
                </>
              ) : (
                <>
                  <Code2 className="w-4 h-4" />
                  {t("playgroundCopyPy")}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadPy}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#182235] hover:bg-[#1E2A42] text-slate-100 border border-sky-400/35 transition-colors"
            >
              <Download className="w-4 h-4 text-sky-400" />
              {t("playgroundDownloadPy")}
            </button>
          </div>

          {/* Local 1-Command Setup */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-sky-300">
              {t("playgroundLocalTitle")}
            </div>
            <div className="space-y-2">
              {LOCAL_COMMANDS.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-[#0B1120] border border-slate-400/15 px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-[10px] text-slate-400">
                      {lang === "zh" ? item.labelZh : item.labelEn}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Terminal className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <code className="text-xs font-mono text-sky-200 truncate">
                        {item.cmd}
                      </code>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(item.id, item.cmd, t("toastCopiedCmd"))
                    }
                    className="shrink-0 inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600/50 transition-colors"
                  >
                    {copiedId === item.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        {t("envCopiedCmd")}
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        {t("envCopyCmd")}
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-400/15 bg-[#0F172A]/85 flex items-center justify-between gap-2">
          {!isBuildPlayground ? (
            <button
              type="button"
              disabled={retrying}
              onClick={() => void handleRetryBackend()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-200 border border-indigo-400/35 disabled:opacity-50 transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${retrying ? "animate-spin" : ""}`}
              />
              {retrying ? t("playgroundRetrying") : t("playgroundRetryBackend")}
            </button>
          ) : (
            <span className="text-[11px] text-slate-500">
              ManimStage v2.2 · Online Playground
            </span>
          )}

          <button
            type="button"
            onClick={() => setPlaygroundModalOpen(false)}
            className="px-4 py-1.5 rounded-lg text-xs font-medium bg-slate-700 hover:bg-slate-600 text-slate-100 transition-colors"
          >
            {t("closeBtn")}
          </button>
        </div>
      </div>
    </div>
  );
};
