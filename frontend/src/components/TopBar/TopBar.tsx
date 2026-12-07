import React, { useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Code2,
  Download,
  FileImage,
  FileJson,
  Film,
  FolderHeart,
  Globe,
  HardDrive,
  Image as ImageIcon,
  Keyboard,
  Loader2,
  Lock,
  Play,
  Redo2,
  RefreshCcw,
  Save,
  Settings,
  ShieldAlert,
  Sparkles,
  Square,
  Undo2,
  Unlock,
  Upload,
  Zap,
} from "lucide-react";
import {
  parseSceneDocument,
  type CompileResult,
  type RenderQuality,
} from "../../core";
import { useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useProjectsStore } from "../../store/useProjectsStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { downloadTextFile, triggerMediaDownload } from "../../services/api";

interface TopBarProps {
  compiled: CompileResult;
  effectiveCode: string;
  onTriggerRender: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  compiled,
  effectiveCode,
  onTriggerRender,
}) => {
  const { lang, setLang, t } = useI18n();
  const document = useSceneStore((s) => s.document);
  const updateMeta = useSceneStore((s) => s.updateMeta);
  const loadDocument = useSceneStore((s) => s.loadDocument);

  const pastStates = useStore(useSceneStore.temporal, (s) => s.pastStates);
  const futureStates = useStore(useSceneStore.temporal, (s) => s.futureStates);
  const undo = useStore(useSceneStore.temporal, (s) => s.undo);
  const redo = useStore(useSceneStore.temporal, (s) => s.redo);

  const saveCurrentProject = useProjectsStore((s) => s.saveCurrentProject);
  const projectsCount = useProjectsStore((s) => s.projects.length);

  const {
    isPlayground,
    setPlaygroundModalOpen,
    setActiveTemplateId,
    selectObject,
    selectSettings,
    quality,
    setQuality,
    disableCache,
    setDisableCache,
    autoRender,
    setAutoRender,
    codeEditUnlocked,
    unlockCodeEdit,
    restoreVisualSync,
    renderStatus,
    renderProgress,
    videoUrl,
    lastOutputFormat,
    exportingMedia,
    exportTransparentMedia,
    envReport,
    envLoading,
    setEnvModalOpen,
    setTemplateGalleryOpen,
    setProjectsModalOpen,
    setShortcutsModalOpen,
    stopRender,
    resetForDocumentSwitch,
    setStageView,
    showToast,
  } = useWorkbenchStore();

  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isRendering = renderStatus === "queued" || renderStatus === "running";

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(e.target as Node)
      ) {
        setExportMenuOpen(false);
      }
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(e.target as Node)
      ) {
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    return () => window.removeEventListener("mousedown", onPointerDown);
  }, []);

  const handleQuickSave = () => {
    const saved = saveCurrentProject(document);
    showToast(t("toastSavedProject", { title: saved.title }), "success");
  };

  const handleExportPy = () => {
    const safeName = (document.settings.sceneClassName || "scene").replace(
      /[^\w-]/g,
      "_"
    );
    const filename = `${safeName}.py`;
    downloadTextFile(filename, effectiveCode, "text/x-python;charset=utf-8");
    setExportMenuOpen(false);
    showToast(t("toastExportedPy", { filename }), "success");
  };

  const handleExportJson = () => {
    const safeName = (document.meta.title || "manim-scene").replace(
      /[\\/:*?"<>|]/g,
      "_"
    );
    const filename = `${safeName}.manim-stage.json`;
    downloadTextFile(
      filename,
      JSON.stringify(document, null, 2),
      "application/json;charset=utf-8"
    );
    setExportMenuOpen(false);
    showToast(t("toastSavedJson", { filename }), "success");
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseSceneDocument(text, lang);
      if (!parsed.ok) {
        showToast(t("toastImportFailed", { error: parsed.error }), "error");
        return;
      }
      loadDocument(parsed.data);
      resetForDocumentSwitch();
      setStageView("canvas");
      setActiveTemplateId("custom");
      if (parsed.data.objects.length > 0) {
        selectObject(parsed.data.objects[0].id);
      } else {
        selectSettings();
      }
      showToast(
        t("toastImportedProject", { title: parsed.data.meta.title }),
        "success"
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Invalid JSON";
      showToast(t("toastImportFailed", { error: msg }), "error");
    }
  };

  const handleDownloadCurrentMedia = () => {
    if (!videoUrl) return;
    const safeName = (
      document.meta.title ||
      document.settings.sceneClassName ||
      "animation"
    )
      .replace(/[\\/:*?"<>|]/g, "_")
      .trim();
    const ext = `.${lastOutputFormat}`;
    triggerMediaDownload(videoUrl, `${safeName || "animation"}${ext}`);
    setExportMenuOpen(false);
    showToast(
      t("toastDownloadStarted", { ext: lastOutputFormat.toUpperCase() }),
      "success"
    );
  };

  const qualityOptions: Array<{ value: RenderQuality; label: string }> = [
    { value: "draft", label: t("qualityDraft") },
    { value: "preview", label: t("qualityPreview") },
    { value: "hd720", label: t("quality720") },
    { value: "hd1080", label: t("quality1080") },
  ];

  const envBadge = (() => {
    if (isPlayground) {
      return {
        label: t("playgroundBadge"),
        cls: "bg-indigo-500/15 text-indigo-200 border-indigo-400/35 hover:bg-indigo-500/25",
        icon: <Sparkles className="w-3.5 h-3.5 text-indigo-300" />,
        onClick: () => setPlaygroundModalOpen(true),
        title: t("playgroundBadgeTooltip"),
      };
    }
    if (envLoading && !envReport) {
      return {
        label: t("envChecking"),
        cls: "bg-slate-800/80 text-slate-300 border-slate-600/50",
        icon: <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />,
        onClick: () => setEnvModalOpen(true),
        title: t("envBadgeTooltip"),
      };
    }
    if (!envReport || !envReport.readyForBasic) {
      return {
        label: !envReport ? t("envOffline") : t("envMissing"),
        cls: "bg-rose-500/15 text-rose-300 border-rose-500/35 hover:bg-rose-500/25",
        icon: <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />,
        onClick: () => setEnvModalOpen(true),
        title: t("envBadgeTooltip"),
      };
    }
    if (!envReport.readyForLatex) {
      return {
        label: t("envBasic"),
        cls: "bg-amber-500/15 text-amber-300 border-amber-500/35 hover:bg-amber-500/25",
        icon: <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />,
        onClick: () => setEnvModalOpen(true),
        title: t("envBadgeTooltip"),
      };
    }
    return {
      label: t("envReady"),
      cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35 hover:bg-emerald-500/25",
      icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />,
      onClick: () => setEnvModalOpen(true),
      title: t("envBadgeTooltip"),
    };
  })();

  return (
    <header className="h-14 shrink-0 bg-[#0F172A] border-b border-slate-400/15 px-3 flex items-center justify-between gap-2 select-none z-30">
      {/* Left: Brand (always clearly visible at lg/1440px!) + Compact Title + Templates + Projects + Undo/Redo */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-400 via-blue-500 to-amber-300 p-[1px] shadow-lg shadow-sky-500/20">
            <div className="w-full h-full rounded-[11px] bg-[#0B1120] flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-sky-400" />
            </div>
          </div>
          <div className="hidden md:flex items-center gap-1.5 leading-tight">
            <span className="text-sm font-bold tracking-tight text-slate-100 whitespace-nowrap">
              {t("brandTitle")}
            </span>
            <span className="hidden xl:inline-block text-[10px] font-mono font-medium px-1.5 py-0.2 rounded bg-sky-500/15 text-sky-300 border border-sky-400/25">
              v2.1
            </span>
          </div>
        </div>

        <div className="h-5 w-px bg-slate-700/70 hidden sm:block shrink-0" />

        {/* Compact Editable Scene Title */}
        <input
          type="text"
          value={document.meta.title}
          onChange={(e) => updateMeta({ title: e.target.value })}
          placeholder={t("sceneTitlePlaceholder")}
          title={t("sceneTitleTooltip")}
          className="w-28 md:w-36 lg:w-44 bg-transparent hover:bg-slate-800/60 focus:bg-[#131C31] text-xs font-medium text-slate-100 px-2 py-1.5 rounded-lg border border-transparent hover:border-slate-700 focus:border-sky-400/60 outline-none transition-colors truncate"
        />

        {/* Templates Button */}
        <button
          type="button"
          onClick={() => setTemplateGalleryOpen(true)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#131C31] hover:bg-[#182235] text-slate-200 border border-slate-400/15 hover:border-amber-400/40 transition-colors shrink-0 whitespace-nowrap"
          title={t("templatesTooltip")}
        >
          <BookOpen className="w-3.5 h-3.5 text-amber-400" />
          <span>{t("templatesBtn")}</span>
        </button>

        {/* Projects Library + Quick Save */}
        <div className="inline-flex items-center rounded-lg bg-[#131C31] border border-slate-400/15 overflow-hidden shrink-0">
          <button
            type="button"
            onClick={() => setProjectsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#182235] transition-colors whitespace-nowrap"
            title={t("projectsTooltip")}
          >
            <FolderHeart className="w-3.5 h-3.5 text-indigo-400" />
            <span className="hidden sm:inline">{t("projectsBtn")}</span>
            {projectsCount > 0 && (
              <span className="text-[10px] font-mono bg-slate-800 text-slate-400 px-1 rounded">
                {projectsCount}
              </span>
            )}
          </button>
          <div className="w-px h-4 bg-slate-700/70" />
          <button
            type="button"
            onClick={handleQuickSave}
            title={t("quickSaveTooltip")}
            className="px-2 py-1.5 text-slate-300 hover:text-sky-300 hover:bg-[#182235] transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Undo / Redo */}
        <div className="flex items-center rounded-lg bg-[#131C31] border border-slate-400/15 p-0.5 shrink-0">
          <button
            type="button"
            disabled={pastStates.length === 0}
            onClick={() => undo()}
            title={t("undoTooltip")}
            className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-slate-700/60 disabled:opacity-35 disabled:pointer-events-none transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={futureStates.length === 0}
            onClick={() => redo()}
            title={t("redoTooltip")}
            className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-slate-700/60 disabled:opacity-35 disabled:pointer-events-none transition-colors"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Right: Lang Toggle + Env/Playground Pill + Quality + Render CTA + Export + More(⚙) */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Language Pill Toggle (中 / EN) */}
        <button
          type="button"
          onClick={() => setLang(lang === "zh" ? "en" : "zh")}
          title={t("langSwitchTooltip")}
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-[#131C31] hover:bg-[#182235] text-slate-200 border border-slate-400/15 hover:border-sky-400/40 transition-colors whitespace-nowrap"
        >
          <Globe className="w-3.5 h-3.5 text-sky-400" />
          <span className={lang === "zh" ? "text-sky-300" : "text-slate-500"}>
            中
          </span>
          <span className="text-slate-600">/</span>
          <span className={lang === "en" ? "text-sky-300" : "text-slate-500"}>
            EN
          </span>
        </button>

        {/* Env / Playground Compact Pill */}
        <button
          type="button"
          onClick={envBadge.onClick}
          title={envBadge.title}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${envBadge.cls}`}
        >
          {envBadge.icon}
          <span className="hidden lg:inline">{envBadge.label}</span>
        </button>

        {/* Quality Preset Dropdown */}
        <select
          value={quality}
          onChange={(e) => setQuality(e.target.value as RenderQuality)}
          title={t("qualityTooltip")}
          className="bg-[#131C31] hover:bg-[#182235] text-xs font-medium text-slate-200 border border-slate-400/15 rounded-lg px-2 py-1.5 outline-none focus:border-sky-400/60 cursor-pointer"
        >
          {qualityOptions.map((opt) => (
            <option key={opt.value} value={opt.value} className="bg-[#131C31]">
              {opt.label}
            </option>
          ))}
        </select>

        {/* Primary CTA: Render / Cancel */}
        {isRendering ? (
          <button
            type="button"
            onClick={() => void stopRender()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/90 hover:bg-rose-500 text-white shadow-lg shadow-rose-500/20 transition-all whitespace-nowrap"
            title={t("cancelRenderTooltip")}
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>
              {t("cancelRenderBtn")} ({Math.round(renderProgress)}%)
            </span>
            <Square className="w-2.5 h-2.5 fill-current" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onTriggerRender}
            title={t("renderTooltip")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all shadow-lg whitespace-nowrap ${
              compiled.hasErrors
                ? "bg-amber-500/90 hover:bg-amber-400 text-slate-950 shadow-amber-500/20"
                : "bg-gradient-to-r from-sky-400 to-blue-500 hover:from-sky-300 hover:to-blue-400 text-slate-950 shadow-sky-500/25"
            }`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{t("renderBtn")}</span>
          </button>
        )}

        {/* Export Dropdown */}
        <div className="relative" ref={exportMenuRef}>
          <button
            type="button"
            onClick={() => setExportMenuOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#131C31] hover:bg-[#182235] text-slate-200 border border-slate-400/15 transition-colors whitespace-nowrap"
            title={t("exportTooltip")}
          >
            {exportingMedia ? (
              <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 text-sky-400" />
            )}
            <span>{t("exportBtn")}</span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {exportMenuOpen && (
            <div className="absolute right-0 mt-1.5 w-64 rounded-xl bg-[#131C31] border border-slate-400/20 shadow-2xl p-1.5 z-50 space-y-0.5">
              <button
                type="button"
                disabled={!videoUrl}
                onClick={handleDownloadCurrentMedia}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#1E2A42] disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  {t("exportMp4")}
                </span>
                {!videoUrl && (
                  <span className="text-[10px] text-slate-500">
                    {t("exportNeedRender")}
                  </span>
                )}
              </button>

              <button
                type="button"
                disabled={exportingMedia}
                onClick={() => {
                  setExportMenuOpen(false);
                  void exportTransparentMedia("webm", { transparent: true });
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#1E2A42] disabled:opacity-50 transition-colors"
              >
                <Film className="w-3.5 h-3.5 text-purple-400" />
                {t("exportTransparentWebm")}
              </button>

              <button
                type="button"
                disabled={exportingMedia}
                onClick={() => {
                  setExportMenuOpen(false);
                  void exportTransparentMedia("gif", { transparent: false });
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#1E2A42] disabled:opacity-50 transition-colors"
              >
                <FileImage className="w-3.5 h-3.5 text-amber-400" />
                {t("exportGif")}
              </button>

              <button
                type="button"
                disabled={exportingMedia}
                onClick={() => {
                  setExportMenuOpen(false);
                  void exportTransparentMedia("gif", { transparent: true });
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#1E2A42] disabled:opacity-50 transition-colors"
              >
                <FileImage className="w-3.5 h-3.5 text-cyan-400" />
                {t("exportTransparentGif")}
              </button>

              <button
                type="button"
                disabled={exportingMedia}
                onClick={() => {
                  setExportMenuOpen(false);
                  void exportTransparentMedia("png", { transparent: true });
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#1E2A42] disabled:opacity-50 transition-colors"
              >
                <ImageIcon className="w-3.5 h-3.5 text-teal-400" />
                {t("exportTransparentPng")}
              </button>

              <div className="my-1 border-t border-slate-400/15" />

              <button
                type="button"
                onClick={handleExportPy}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#1E2A42] transition-colors"
              >
                <Code2 className="w-3.5 h-3.5 text-sky-400" />
                {t("exportPy")}
              </button>

              <button
                type="button"
                onClick={handleExportJson}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#1E2A42] transition-colors"
              >
                <FileJson className="w-3.5 h-3.5 text-amber-400" />
                {t("saveJson")}
              </button>

              <button
                type="button"
                onClick={() => {
                  setExportMenuOpen(false);
                  fileInputRef.current?.click();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#1E2A42] transition-colors"
              >
                <Upload className="w-3.5 h-3.5 text-indigo-400" />
                {t("importJson")}
              </button>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.manim-stage.json,.manim-studio.json,.manimstudio.json,application/json"
            onChange={handleImportJsonFile}
            className="hidden"
          />
        </div>

        {/* ⚙ More / Settings Popover (absorbs low-frequency controls) */}
        <div className="relative" ref={moreMenuRef}>
          <button
            type="button"
            onClick={() => setMoreMenuOpen((v) => !v)}
            title={t("settingsTooltip")}
            className={`p-1.5 rounded-lg border transition-colors ${
              moreMenuOpen || autoRender || codeEditUnlocked
                ? "bg-[#182235] text-sky-300 border-sky-400/35"
                : "bg-[#131C31] hover:bg-[#182235] text-slate-400 hover:text-slate-100 border-slate-400/15"
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>

          {moreMenuOpen && (
            <div className="absolute right-0 mt-1.5 w-64 rounded-xl bg-[#131C31] border border-slate-400/20 shadow-2xl p-1.5 z-50 space-y-0.5">
              {/* Auto-Preview toggle */}
              <label
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-colors ${
                  isPlayground
                    ? "opacity-50 cursor-not-allowed text-slate-400"
                    : "text-slate-200 hover:bg-[#1E2A42] cursor-pointer"
                }`}
                title={
                  isPlayground ? t("moreAutoPreviewDisabledPlayground") : undefined
                }
              >
                <span className="flex items-center gap-2">
                  <Zap
                    className={`w-3.5 h-3.5 ${
                      autoRender ? "text-amber-300" : "text-slate-400"
                    }`}
                  />
                  <span>{t("moreAutoPreview")}</span>
                </span>
                <input
                  type="checkbox"
                  disabled={isPlayground}
                  checked={autoRender}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setAutoRender(next);
                    showToast(
                      next ? t("toastAutoRenderOn") : t("toastAutoRenderOff"),
                      "info"
                    );
                  }}
                  className="accent-sky-400 rounded"
                />
              </label>

              {/* Bypass Render Cache toggle */}
              <label className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#1E2A42] cursor-pointer">
                <span className="flex items-center gap-2">
                  <RefreshCcw className="w-3.5 h-3.5 text-slate-400" />
                  <span>{t("moreDisableCache")}</span>
                </span>
                <input
                  type="checkbox"
                  checked={disableCache}
                  onChange={(e) => setDisableCache(e.target.checked)}
                  className="accent-sky-400 rounded"
                />
              </label>

              <div className="my-1 border-t border-slate-400/15" />

              {/* Unlock Free Code Edit / Restore Visual Sync */}
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  if (codeEditUnlocked) {
                    restoreVisualSync();
                    showToast(t("toastRestoredSync"), "info");
                  } else {
                    unlockCodeEdit(effectiveCode);
                    setStageView("code");
                  }
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#1E2A42] transition-colors"
              >
                {codeEditUnlocked ? (
                  <>
                    <Lock className="w-3.5 h-3.5 text-sky-400" />
                    {t("moreRestoreSync")}
                  </>
                ) : (
                  <>
                    <Unlock className="w-3.5 h-3.5 text-amber-400" />
                    {t("moreUnlockCode")}
                  </>
                )}
              </button>

              {/* Cache Management / Env Doctor */}
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  if (isPlayground) {
                    setPlaygroundModalOpen(true);
                  } else {
                    setEnvModalOpen(true);
                  }
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#1E2A42] transition-colors"
              >
                <HardDrive className="w-3.5 h-3.5 text-sky-400" />
                {t("moreCacheManager")}
              </button>

              {/* Keyboard Shortcuts */}
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  setShortcutsModalOpen(true);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#1E2A42] transition-colors"
              >
                <Keyboard className="w-3.5 h-3.5 text-indigo-400" />
                {t("moreShortcuts")}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
