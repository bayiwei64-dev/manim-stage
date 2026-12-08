import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  Download,
  FileJson,
  HardDrive,
  Keyboard,
  Lightbulb,
  MoreHorizontal,
  Play,
  RefreshCcw,
  ScrollText,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import { useI18n } from "../../i18n";
import { useProjectIO } from "../../hooks/useProjectIO";
import { getCacheStats } from "../../services/api";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import {
  IconButton,
  MenuDivider,
  MenuItem,
  MenuSectionLabel,
  Popover,
  Toggle,
} from "../common";
import { resolveEnvStatus } from "./envStatus";

function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export interface AppMenuProps {
  /** Kept for future extensibility if menu needs effectiveCode. */
  effectiveCode?: string;
}

/**
 * TopBar `⋯` overflow menu (§5.3; design-a/index.html L772-790).
 * Consolidates preview toggles, cache manager, render logs, JSON import/export,
 * scene settings, shortcuts, environment doctor, and replay tour.
 */
export const AppMenu: React.FC<AppMenuProps> = () => {
  const { t } = useI18n();
  const { exportProjectJson, handleImportJsonChange } = useProjectIO();

  const isPlayground = useWorkbenchStore((s) => s.isPlayground);
  const autoRender = useWorkbenchStore((s) => s.autoRender);
  const setAutoRender = useWorkbenchStore((s) => s.setAutoRender);
  const disableCache = useWorkbenchStore((s) => s.disableCache);
  const setDisableCache = useWorkbenchStore((s) => s.setDisableCache);
  const envReport = useWorkbenchStore((s) => s.envReport);
  const envLoading = useWorkbenchStore((s) => s.envLoading);
  const setEnvModalOpen = useWorkbenchStore((s) => s.setEnvModalOpen);
  const setPlaygroundModalOpen = useWorkbenchStore(
    (s) => s.setPlaygroundModalOpen
  );
  const setShowLogDrawer = useWorkbenchStore((s) => s.setShowLogDrawer);
  const setSceneSettingsOpen = useWorkbenchStore((s) => s.setSceneSettingsOpen);
  const setShortcutsModalOpen = useWorkbenchStore(
    (s) => s.setShortcutsModalOpen
  );
  const replayTour = useWorkbenchStore((s) => s.replayTour);
  const setActiveStep = useWorkbenchStore((s) => s.setActiveStep);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const [open, setOpen] = useState(false);
  const [cacheBytes, setCacheBytes] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Lazily fetch cache stats when menu opens (NEVER in Playground mode per §5.3)
  useEffect(() => {
    if (!open || isPlayground) return;
    let active = true;
    void getCacheStats().then((stats) => {
      if (active && stats) {
        setCacheBytes(stats.totalBytes);
      }
    });
    return () => {
      active = false;
    };
  }, [open, isPlayground]);

  const envStatus = resolveEnvStatus({ isPlayground, envLoading, envReport });

  const handleToggleAutoPreview = (next: boolean) => {
    if (isPlayground) return;
    setAutoRender(next);
    showToast(t(next ? "toastAutoRenderOn" : "toastAutoRenderOff"), "info");
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={(e) => void handleImportJsonChange(e)}
        className="hidden"
      />

      <Popover
        open={open}
        onOpenChange={setOpen}
        align="end"
        side="bottom"
        width={296}
        aria-label={t("topMore")}
        trigger={
          <IconButton
            aria-label={t("topMore")}
            aria-haspopup="menu"
            aria-expanded={open}
            active={open}
            onClick={() => setOpen((prev) => !prev)}
          >
            <MoreHorizontal className="w-[18px] h-[18px]" />
          </IconButton>
        }
      >
        <MenuSectionLabel>{t("appMenuPreview")}</MenuSectionLabel>

        <MenuItem
          role="menuitemcheckbox"
          checked={autoRender && !isPlayground}
          disabled={isPlayground}
          title={
            isPlayground
              ? t("moreAutoPreviewDisabledPlayground")
              : t("appMenuAutoPreviewSub")
          }
          icon={<Play className="w-3.5 h-3.5" />}
          label={t("appMenuAutoPreview")}
          description={
            isPlayground
              ? t("moreAutoPreviewDisabledPlayground")
              : t("appMenuAutoPreviewSub")
          }
          onClick={() => handleToggleAutoPreview(!autoRender)}
          trailing={
            <span
              onClick={(e) => e.stopPropagation()}
              className="pointer-events-none"
            >
              <Toggle
                checked={autoRender && !isPlayground}
                onChange={handleToggleAutoPreview}
                disabled={isPlayground}
                aria-label={t("appMenuAutoPreview")}
              />
            </span>
          }
        />

        <MenuItem
          role="menuitemcheckbox"
          checked={disableCache}
          icon={<RefreshCcw className="w-3.5 h-3.5" />}
          label={t("appMenuBypassCache")}
          onClick={() => setDisableCache(!disableCache)}
          trailing={
            <span
              onClick={(e) => e.stopPropagation()}
              className="pointer-events-none"
            >
              <Toggle
                checked={disableCache}
                onChange={setDisableCache}
                aria-label={t("appMenuBypassCache")}
              />
            </span>
          }
        />

        <MenuItem
          icon={<HardDrive className="w-3.5 h-3.5" />}
          label={t("appMenuCache")}
          trailing={
            !isPlayground && cacheBytes !== null
              ? t("appMenuCacheSize", { size: formatBytesCompact(cacheBytes) })
              : undefined
          }
          onClick={() => {
            setOpen(false);
            if (isPlayground) {
              setPlaygroundModalOpen(true);
            } else {
              setEnvModalOpen(true, "cache");
            }
          }}
        />

        {!isPlayground ? (
          <MenuItem
            icon={<ScrollText className="w-3.5 h-3.5" />}
            label={t("appMenuLogs")}
            onClick={() => {
              setOpen(false);
              setShowLogDrawer(true);
            }}
          />
        ) : null}

        <MenuDivider />

        <MenuSectionLabel>{t("appMenuProject")}</MenuSectionLabel>

        <MenuItem
          icon={<Upload className="w-3.5 h-3.5" />}
          label={t("appMenuImport")}
          trailing=".json"
          onClick={() => {
            setOpen(false);
            fileInputRef.current?.click();
          }}
        />

        <MenuItem
          icon={<Download className="w-3.5 h-3.5" />}
          label={t("appMenuExportJson")}
          trailing={
            <span className="inline-flex items-center gap-1">
              <FileJson className="w-3 h-3 opacity-70" />
              .json
            </span>
          }
          onClick={() => {
            setOpen(false);
            exportProjectJson();
          }}
        />

        <MenuItem
          icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
          label={t("appMenuSceneSettings")}
          trailing={t("appMenuSceneSettingsSub")}
          onClick={() => {
            setOpen(false);
            setSceneSettingsOpen(true);
          }}
        />

        <MenuDivider />

        <MenuItem
          icon={<Keyboard className="w-3.5 h-3.5" />}
          label={t("appMenuShortcuts")}
          trailing="?"
          onClick={() => {
            setOpen(false);
            setShortcutsModalOpen(true);
          }}
        />

        <MenuItem
          icon={<Activity className="w-3.5 h-3.5" />}
          label={t("appMenuEnv")}
          trailing={
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-[7px] h-[7px] rounded-full inline-block"
                style={{ backgroundColor: envStatus.dotColor }}
              />
              <span>
                {envStatus.kind === "ready"
                  ? t("appMenuEnvOk")
                  : t(envStatus.labelKey)}
              </span>
            </span>
          }
          onClick={() => {
            setOpen(false);
            if (isPlayground) {
              setPlaygroundModalOpen(true);
            } else {
              setEnvModalOpen(true);
            }
          }}
        />

        <MenuItem
          icon={<Lightbulb className="w-3.5 h-3.5" />}
          label={t("appMenuReplayTour")}
          onClick={() => {
            setOpen(false);
            replayTour();
            setActiveStep(1, "user");
          }}
        />

        <div className="mt-1.5 pt-1.5 border-t border-[#F4EEE6] text-center text-[11px] font-semibold text-ms-faint select-none">
          {t("appMenuVersion", { v: "2.2" })}
        </div>
      </Popover>
    </>
  );
};
