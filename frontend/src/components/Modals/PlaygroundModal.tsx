import React, { useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Laptop,
  RefreshCw,
  Sparkles,
  Terminal,
  X,
} from "lucide-react";
import { useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { downloadTextFile } from "../../services/api";
import { Button, IconButton } from "../common";

interface PlaygroundModalProps {
  effectiveCode: string;
}

const LOCAL_COMMANDS = [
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
  {
    id: "editable",
    labelEn: "Python editable CLI (Cross-platform)",
    labelZh: "Python 源码 CLI 启动（跨平台）",
    cmd: "cd backend && pip install -e . && manim-stage",
  },
];

function resolveGitHubReleasesUrl(): string | null {
  if (typeof window === "undefined") return null;
  const { hostname, pathname } = window.location;
  if (!hostname.endsWith(".github.io")) return null;
  const owner = hostname.slice(0, -".github.io".length);
  if (!owner) return null;
  const repo = pathname.split("/").filter(Boolean)[0] || "manim-stage";
  return `https://github.com/${owner}/${repo}/releases/latest`;
}

/**
 * Online Playground Info & Local Setup Modal (warm light Concept A restyle, §5.21).
 */
export const PlaygroundModal: React.FC<PlaygroundModalProps> = ({
  effectiveCode,
}) => {
  const { lang, t } = useI18n();
  const sceneClassName = useSceneStore(
    (s) => s.document.settings.sceneClassName
  );

  const playgroundModalOpen = useWorkbenchStore((s) => s.playgroundModalOpen);
  const setPlaygroundModalOpen = useWorkbenchStore(
    (s) => s.setPlaygroundModalOpen
  );
  const isBuildPlayground = useWorkbenchStore((s) => s.isBuildPlayground);
  const checkEnv = useWorkbenchStore((s) => s.checkEnv);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  if (!playgroundModalOpen) return null;

  const releasesUrl = resolveGitHubReleasesUrl();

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
      className="fixed inset-0 z-modal flex items-center justify-center bg-[rgba(43,37,64,0.22)] backdrop-blur-[2px] p-4"
      onClick={() => setPlaygroundModalOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="playground-modal-title"
        className="w-full max-w-xl rounded-ms-xl bg-ms-surface border border-primary-ring shadow-ms-3 overflow-hidden flex flex-col max-h-[88vh] animate-ms-pop"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-ms-line bg-primary-25 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-ms-sm bg-primary-50 text-primary-600 grid place-items-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="playground-modal-title"
                className="text-[16px] font-extrabold text-ms-ink"
              >
                {t("playgroundTitle")}
              </h2>
              <p className="text-[12.5px] text-ms-muted">
                {t("playgroundSubtitle")}
              </p>
            </div>
          </div>
          <IconButton
            aria-label={t("closeBtn")}
            size="sm"
            onClick={() => setPlaygroundModalOpen(false)}
          >
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          <p className="text-[13.5px] text-ms-muted leading-relaxed bg-ms-sunken border border-ms-line rounded-ms-md p-3.5">
            {t("playgroundBody")}
          </p>

          {/* Primary Actions: Copy & Download .py */}
          <div className="grid grid-cols-2 gap-2.5">
            <Button
              variant="primary"
              size="md"
              icon={
                copiedId === "py" ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Code2 className="w-4 h-4" />
                )
              }
              onClick={() =>
                void copyText("py", effectiveCode, t("toastCopiedPy"))
              }
            >
              {copiedId === "py" ? t("codeCopiedBtn") : t("playgroundCopyPy")}
            </Button>

            <Button
              variant="line"
              size="md"
              icon={<Download className="w-4 h-4 text-primary-600" />}
              onClick={handleDownloadPy}
            >
              {t("playgroundDownloadPy")}
            </Button>
          </div>

          {/* Primary Option: Standalone Desktop App (GitHub Releases) */}
          <div className="rounded-ms-md border border-primary-ring bg-primary-25 p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-ms-sm bg-primary-50 text-primary-600 grid place-items-center shrink-0 mt-0.5">
                  <Laptop className="w-4 h-4" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[13.5px] font-bold text-ms-ink">
                      {t("playgroundDesktopTitle")}
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-primary-50 text-primary-700 border border-primary-ring">
                      {t("playgroundDesktopBadge")}
                    </span>
                  </div>
                  <p className="text-[12.5px] text-ms-muted leading-relaxed">
                    {t("playgroundDesktopDesc")}
                  </p>
                </div>
              </div>
            </div>
            {releasesUrl && (
              <div>
                <a
                  href={releasesUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-ms-sm bg-primary-600 hover:bg-primary-700 text-white text-[12.5px] font-semibold px-3 py-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t("playgroundDesktopBtn")}</span>
                  <ExternalLink className="w-3 h-3 opacity-80" />
                </a>
              </div>
            )}
          </div>

          {/* Secondary Developer Option: Run Locally from Source */}
          <div className="space-y-2.5">
            <div className="text-[13px] font-bold text-primary-700">
              {t("playgroundLocalTitle")}
            </div>
            <div className="space-y-2">
              {LOCAL_COMMANDS.map((item) => (
                <div
                  key={item.id}
                  className="rounded-ms-md bg-ms-sunken border border-ms-line px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-[11.5px] font-semibold text-ms-faint">
                      {lang === "zh" ? item.labelZh : item.labelEn}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Terminal className="w-3.5 h-3.5 text-primary-600 shrink-0" />
                      <code className="text-[12.5px] font-mono text-ms-ink truncate">
                        {item.cmd}
                      </code>
                    </div>
                  </div>
                  <Button
                    variant="line"
                    size="sm"
                    onClick={() =>
                      void copyText(item.id, item.cmd, t("toastCopiedCmd"))
                    }
                    icon={
                      copiedId === item.id ? (
                        <Check className="w-3.5 h-3.5 text-mint-700" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )
                    }
                    className="h-7 px-2.5 text-[12px]"
                  >
                    {copiedId === item.id ? t("envCopiedCmd") : t("envCopyCmd")}
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-ms-line bg-ms-surface-2 flex items-center justify-between gap-2">
          {!isBuildPlayground ? (
            <Button
              variant="soft"
              size="sm"
              disabled={retrying}
              icon={
                <RefreshCw
                  className={`w-3.5 h-3.5 ${retrying ? "ms-spin" : ""}`}
                />
              }
              onClick={() => void handleRetryBackend()}
            >
              {retrying ? t("playgroundRetrying") : t("playgroundRetryBackend")}
            </Button>
          ) : (
            <span className="text-[12px] text-ms-faint">
              ManimStage v2.2 · Online Playground
            </span>
          )}

          <Button
            variant="line"
            size="sm"
            onClick={() => setPlaygroundModalOpen(false)}
          >
            {t("closeBtn")}
          </Button>
        </div>
      </div>
    </div>
  );
};
