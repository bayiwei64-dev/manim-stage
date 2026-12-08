import React, { useState } from "react";
import { ChevronDown, ChevronUp, SlidersHorizontal, X } from "lucide-react";
import type { AspectRatio } from "../../core";
import { useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { Button, IconButton, Tile } from "../common";

const STAGE_BG_PRESETS = [
  { hex: "#0F172A", labelZh: "深邃夜蓝", labelEn: "Midnight Slate" },
  { hex: "#000000", labelZh: "经典纯黑 (3B1B)", labelEn: "Pure Black (3B1B)" },
  { hex: "#1B1E2B", labelZh: "炭灰黑板", labelEn: "Chalkboard" },
  { hex: "#142620", labelZh: "墨绿教室黑板", labelEn: "Greenboard" },
  { hex: "#1E1B3A", labelZh: "深紫星空", labelEn: "Deep Indigo" },
  { hex: "#FFFFFF", labelZh: "纯白纸面", labelEn: "Whiteboard" },
];

/**
 * Scene Settings Modal (§5.12).
 * Replaces the legacy RightInspector Scene tab. Accessible via AppMenu or Stage aspect pill.
 */
export const SceneSettingsModal: React.FC = () => {
  const { lang, t } = useI18n();
  const document = useSceneStore((s) => s.document);
  const updateMeta = useSceneStore((s) => s.updateMeta);
  const updateSettings = useSceneStore((s) => s.updateSettings);

  const sceneSettingsOpen = useWorkbenchStore((s) => s.sceneSettingsOpen);
  const setSceneSettingsOpen = useWorkbenchStore((s) => s.setSceneSettingsOpen);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const [advancedOpen, setAdvancedOpen] = useState(false);

  if (!sceneSettingsOpen) return null;

  const handleAspectSelect = (ratio: AspectRatio) => {
    if (document.settings.aspectRatio === ratio) return;
    updateSettings({ aspectRatio: ratio });
    showToast(t("aspectChangedToast"), "info");
  };

  return (
    <div
      className="fixed inset-0 z-modal flex items-center justify-center bg-[rgba(43,37,64,0.22)] backdrop-blur-[2px] p-4"
      onClick={() => setSceneSettingsOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="scene-settings-title"
        className="w-full max-w-lg rounded-ms-xl bg-ms-surface border border-ms-line shadow-ms-3 overflow-hidden flex flex-col max-h-[88vh] animate-ms-pop"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-ms-line flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-ms-sm bg-primary-50 text-primary-600 grid place-items-center">
              <SlidersHorizontal className="w-[18px] h-[18px]" />
            </div>
            <div>
              <h2
                id="scene-settings-title"
                className="text-[16px] font-extrabold text-ms-ink leading-tight"
              >
                {t("sceneSettingsTitle")}
              </h2>
              <p className="text-[12.5px] text-ms-muted mt-0.5">
                {t("appMenuSceneSettingsSub")}
              </p>
            </div>
          </div>
          <IconButton
            aria-label={t("closeBtn")}
            size="sm"
            onClick={() => setSceneSettingsOpen(false)}
          >
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Title & Description */}
          <div className="space-y-3">
            <div>
              <label className="block text-[13px] font-bold text-ms-ink mb-1.5">
                {t("sceneTitleField")}
              </label>
              <input
                type="text"
                value={document.meta.title}
                onChange={(e) => updateMeta({ title: e.target.value })}
                placeholder={t("sceneTitlePlaceholder")}
                className="w-full h-10 px-3 rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus:border-primary focus:bg-ms-surface text-[14px] text-ms-ink outline-none transition-colors"
              />
            </div>

            <div>
              <label className="block text-[13px] font-bold text-ms-ink mb-1.5">
                {t("sceneDescField")}
              </label>
              <textarea
                rows={2}
                value={document.meta.description}
                onChange={(e) => updateMeta({ description: e.target.value })}
                className="w-full px-3 py-2 rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus:border-primary focus:bg-ms-surface text-[13.5px] text-ms-ink outline-none resize-none transition-colors"
              />
            </div>
          </div>

          {/* Aspect Ratio */}
          <div>
            <div className="text-[13px] font-bold text-ms-ink mb-2">
              {t("renderAspectLabel")}
            </div>
            <div
              role="radiogroup"
              aria-label={t("renderAspectLabel")}
              className="grid grid-cols-3 gap-2.5"
            >
              <Tile
                selected={document.settings.aspectRatio === "16:9"}
                onSelect={() => handleAspectSelect("16:9")}
                icon={
                  <span
                    className={`w-[38px] h-[22px] rounded-[5px] border-[2.5px] block ${
                      document.settings.aspectRatio === "16:9"
                        ? "border-primary-700"
                        : "border-[#B9AFC6]"
                    }`}
                  />
                }
                label={t("aspect169")}
                sublabel={t("aspect169Desc")}
              />
              <Tile
                selected={document.settings.aspectRatio === "9:16"}
                onSelect={() => handleAspectSelect("9:16")}
                icon={
                  <span
                    className={`w-[18px] h-[30px] rounded-[5px] border-[2.5px] block ${
                      document.settings.aspectRatio === "9:16"
                        ? "border-primary-700"
                        : "border-[#B9AFC6]"
                    }`}
                  />
                }
                label={t("aspect916")}
                sublabel={t("aspect916Desc")}
              />
              <Tile
                selected={document.settings.aspectRatio === "1:1"}
                onSelect={() => handleAspectSelect("1:1")}
                icon={
                  <span
                    className={`w-[26px] h-[26px] rounded-[5px] border-[2.5px] block ${
                      document.settings.aspectRatio === "1:1"
                        ? "border-primary-700"
                        : "border-[#B9AFC6]"
                    }`}
                  />
                }
                label={t("aspect11")}
                sublabel={t("aspect11Desc")}
              />
            </div>
          </div>

          {/* Stage Background Color */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[13px] font-bold text-ms-ink">
                {t("sceneSettingsBg")}
              </span>
              <span className="text-[12px] font-mono text-ms-muted">
                {document.settings.backgroundColor}
              </span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {STAGE_BG_PRESETS.map((preset) => {
                const active =
                  document.settings.backgroundColor.toLowerCase() ===
                  preset.hex.toLowerCase();
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    title={lang === "zh" ? preset.labelZh : preset.labelEn}
                    aria-label={lang === "zh" ? preset.labelZh : preset.labelEn}
                    onClick={() =>
                      updateSettings({ backgroundColor: preset.hex })
                    }
                    style={{ backgroundColor: preset.hex }}
                    className={`w-8 h-8 rounded-full border border-ms-line-strong transition-transform hover:scale-105 ${
                      active
                        ? "ring-2 ring-offset-2 ring-primary"
                        : ""
                    }`}
                  />
                );
              })}

              <label className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full bg-ms-sunken border border-ms-line text-[12px] font-mono text-ms-ink cursor-pointer hover:border-ms-line-strong">
                <input
                  type="color"
                  value={document.settings.backgroundColor}
                  onChange={(e) =>
                    updateSettings({ backgroundColor: e.target.value })
                  }
                  className="w-4 h-4 rounded-full border-0 bg-transparent cursor-pointer p-0"
                />
                <span>{lang === "zh" ? "自定义" : "Custom"}</span>
              </label>
            </div>
          </div>

          {/* Default Font */}
          <div>
            <label className="block text-[13px] font-bold text-ms-ink mb-1.5">
              {t("sceneSettingsFont")}
            </label>
            <input
              type="text"
              value={document.settings.defaultFont ?? ""}
              onChange={(e) =>
                updateSettings({ defaultFont: e.target.value || undefined })
              }
              placeholder={t("sceneFontPlaceholder")}
              className="w-full h-10 px-3 rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus:border-primary focus:bg-ms-surface text-[13.5px] text-ms-ink placeholder:text-ms-faint outline-none transition-colors"
            />
          </div>

          {/* Advanced Collapsible: Scene Class Name */}
          <div className="rounded-ms-md border-[1.5px] border-ms-line bg-ms-surface-2 overflow-hidden">
            <button
              type="button"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((prev) => !prev)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-ms-surface transition-colors"
            >
              <span className="text-[13px] font-bold text-ms-ink">
                {t("sceneSettingsAdvanced")}
              </span>
              {advancedOpen ? (
                <ChevronUp className="w-4 h-4 text-ms-faint" />
              ) : (
                <ChevronDown className="w-4 h-4 text-ms-faint" />
              )}
            </button>
            {advancedOpen ? (
              <div className="px-3.5 pb-3.5 pt-2 border-t border-ms-line space-y-1.5">
                <label className="block text-[12.5px] font-semibold text-ms-muted">
                  {t("sceneClassField")}
                </label>
                <input
                  type="text"
                  value={document.settings.sceneClassName}
                  onChange={(e) =>
                    updateSettings({ sceneClassName: e.target.value })
                  }
                  className="w-full h-9 px-3 rounded-ms-sm bg-ms-surface border-[1.5px] border-ms-line focus:border-primary font-mono text-[13px] text-ms-ink outline-none"
                />
                <p className="text-[11.5px] text-ms-faint">
                  {t("sceneSettingsClassHint")}
                </p>
              </div>
            ) : null}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-ms-line bg-ms-surface-2 flex justify-end">
          <Button
            variant="primary"
            size="sm"
            onClick={() => setSceneSettingsOpen(false)}
          >
            {t("doneBtn")}
          </Button>
        </div>
      </div>
    </div>
  );
};
