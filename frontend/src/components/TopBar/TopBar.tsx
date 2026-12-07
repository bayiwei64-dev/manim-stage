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
  FolderHeart,
  HelpCircle,
  Loader2,
  Play,
  Redo2,
  RefreshCcw,
  Save,
  ShieldAlert,
  Sparkles,
  Square,
  Undo2,
  Upload,
  Zap,
} from "lucide-react";
import {
  parseSceneDocument,
  type CompileResult,
  type RenderQuality,
} from "../../core";
import { useSceneStore } from "../../store/useSceneStore";
import { useProjectsStore } from "../../store/useProjectsStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { downloadTextFile, triggerMediaDownload } from "../../services/api";

interface TopBarProps {
  compiled: CompileResult;
  effectiveCode: string;
  onTriggerRender: () => void;
  onExportGif: () => void;
}

const QUALITY_OPTIONS: Array<{
  value: RenderQuality;
  label: string;
}> = [
  { value: "draft", label: "极速草稿 360p" },
  { value: "preview", label: "标清预览 480p" },
  { value: "hd720", label: "高清 720p" },
  { value: "hd1080", label: "全高清 1080p" },
];

export const TopBar: React.FC<TopBarProps> = ({
  compiled,
  effectiveCode,
  onTriggerRender,
  onExportGif,
}) => {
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
    setActiveTemplateId,
    selectObject,
    selectSettings,
    quality,
    setQuality,
    disableCache,
    setDisableCache,
    autoRender,
    setAutoRender,
    renderStatus,
    renderProgress,
    videoUrl,
    lastOutputFormat,
    gifExporting,
    envReport,
    envLoading,
    envOfflineError,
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
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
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
    };
    window.addEventListener("mousedown", onPointerDown);
    return () => window.removeEventListener("mousedown", onPointerDown);
  }, []);

  const handleQuickSave = () => {
    const saved = saveCurrentProject(document);
    showToast(`已保存「${saved.title}」到本地作品库`, "success");
  };

  const handleExportPy = () => {
    const safeName = (document.settings.sceneClassName || "scene").replace(
      /[^\w-]/g,
      "_"
    );
    downloadTextFile(`${safeName}.py`, effectiveCode, "text/x-python;charset=utf-8");
    setExportMenuOpen(false);
    showToast(`已导出 ${safeName}.py`, "success");
  };

  const handleExportJson = () => {
    const safeName = (document.meta.title || "manim-project").replace(
      /[\\/:*?"<>|]/g,
      "_"
    );
    downloadTextFile(
      `${safeName}.manim-studio.json`,
      JSON.stringify(document, null, 2),
      "application/json;charset=utf-8"
    );
    setExportMenuOpen(false);
    showToast("工程文件 .json 已保存", "success");
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseSceneDocument(text);
      if (!parsed.ok) {
        showToast(`导入工程失败：${parsed.error}`, "error");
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
      showToast(`已成功导入工程「${parsed.data.meta.title}」`, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "JSON 格式不符合工程规范";
      showToast(`导入工程失败：${msg}`, "error");
    }
  };

  const handleDownloadMp4 = () => {
    if (!videoUrl) return;
    const safeName = (
      document.meta.title ||
      document.settings.sceneClassName ||
      "animation"
    )
      .replace(/[\\/:*?"<>|]/g, "_")
      .trim();
    const ext = lastOutputFormat === "gif" ? ".gif" : ".mp4";
    triggerMediaDownload(videoUrl, `${safeName || "animation"}${ext}`);
    setExportMenuOpen(false);
    showToast(`开始下载 ${ext.toUpperCase().slice(1)} 文件`, "success");
  };

  const envBadge = (() => {
    if (envLoading && !envReport) {
      return {
        label: "检测中...",
        cls: "bg-slate-800/80 text-slate-300 border-slate-600/50",
        icon: <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />,
      };
    }
    if (envOfflineError || !envReport) {
      return {
        label: "后端未连接",
        cls: "bg-rose-500/15 text-rose-300 border-rose-500/35 hover:bg-rose-500/25",
        icon: <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />,
      };
    }
    if (!envReport.readyForBasic) {
      return {
        label: "缺少依赖",
        cls: "bg-rose-500/15 text-rose-300 border-rose-500/35 hover:bg-rose-500/25",
        icon: <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />,
      };
    }
    if (!envReport.readyForLatex) {
      return {
        label: "基础模式",
        cls: "bg-amber-500/15 text-amber-300 border-amber-500/35 hover:bg-amber-500/25",
        icon: <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />,
      };
    }
    return {
      label: "环境就绪",
      cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35 hover:bg-emerald-500/25",
      icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />,
    };
  })();

  return (
    <header className="h-14 shrink-0 bg-[#0F172A] border-b border-slate-400/15 px-3 flex items-center justify-between gap-2 select-none z-30">
      {/* Left: Brand + Scene Title + Template Gallery + Projects + Undo/Redo */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-400 via-blue-500 to-amber-300 p-[1px] shadow-lg shadow-sky-500/20">
            <div className="w-full h-full rounded-[11px] bg-[#0B1120] flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-sky-400" />
            </div>
          </div>
          <div className="hidden 2xl:block leading-tight">
            <div className="text-sm font-bold tracking-tight text-slate-100 flex items-center gap-1.5">
              Manim Studio
              <span className="text-[10px] font-mono font-medium px-1.5 py-0.2 rounded bg-sky-500/15 text-sky-300 border border-sky-400/25">
                v2.0
              </span>
            </div>
          </div>
        </div>

        <div className="h-5 w-px bg-slate-700/70 hidden sm:block" />

        {/* Editable Scene Title */}
        <input
          type="text"
          value={document.meta.title}
          onChange={(e) => updateMeta({ title: e.target.value })}
          placeholder="输入场景标题..."
          title="点击直接修改动画场景标题"
          className="w-32 md:w-44 lg:w-48 bg-transparent hover:bg-slate-800/60 focus:bg-[#131C31] text-sm font-medium text-slate-100 px-2 py-1.5 rounded-lg border border-transparent hover:border-slate-700 focus:border-sky-400/60 outline-none transition-colors truncate"
        />

        {/* Template Gallery CTA */}
        <button
          type="button"
          onClick={() => setTemplateGalleryOpen(true)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#131C31] hover:bg-[#182235] text-slate-200 border border-slate-400/15 hover:border-amber-400/40 transition-colors shrink-0"
          title="打开可视化精选模板中心"
        >
          <BookOpen className="w-3.5 h-3.5 text-amber-400" />
          <span className="hidden sm:inline">模板中心</span>
        </button>

        {/* Local Projects Library + Quick Save */}
        <div className="inline-flex items-center rounded-lg bg-[#131C31] border border-slate-400/15 overflow-hidden shrink-0">
          <button
            type="button"
            onClick={() => setProjectsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#182235] transition-colors"
            title="打开我的本地作品库"
          >
            <FolderHeart className="w-3.5 h-3.5 text-indigo-400" />
            <span className="hidden md:inline">我的作品</span>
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
            title="一键保存当前作品到本地作品库"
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
            title="撤销 (Ctrl+Z)"
            className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-slate-700/60 disabled:opacity-35 disabled:pointer-events-none transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={futureStates.length === 0}
            onClick={() => redo()}
            title="重做 (Ctrl+Shift+Z)"
            className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-slate-700/60 disabled:opacity-35 disabled:pointer-events-none transition-colors"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Right: Auto-Preview + Env Badge + Quality + Render CTA + Export Menu + Shortcuts */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Auto-Render Toggle Pill */}
        <button
          type="button"
          onClick={() => {
            const next = !autoRender;
            setAutoRender(next);
            showToast(
              next
                ? "已开启「自动预览」：停止编辑 1.2 秒后自动渲染更新"
                : "已关闭自动预览，可按 Ctrl+Enter 手动渲染",
              "info"
            );
          }}
          title="开启后，每次修改参数并停顿 1.2 秒将自动触发预览渲染"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all ${
            autoRender
              ? "bg-sky-500/20 text-sky-200 border-sky-400/45 shadow-sm shadow-sky-500/15"
              : "bg-[#131C31] text-slate-400 border-slate-400/15 hover:text-slate-200 hover:bg-[#182235]"
          }`}
        >
          <Zap
            className={`w-3.5 h-3.5 ${
              autoRender ? "text-amber-300 fill-amber-300/30" : "text-slate-500"
            }`}
          />
          <span className="hidden xl:inline">自动预览</span>
        </button>

        {/* Env Doctor Health Badge */}
        <button
          type="button"
          onClick={() => setEnvModalOpen(true)}
          title="查看本机 Python / Manim / FFmpeg / LaTeX 环境体检与缓存管理"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${envBadge.cls}`}
        >
          {envBadge.icon}
          <span className="hidden lg:inline">{envBadge.label}</span>
        </button>

        {/* Quality Preset Selector */}
        <select
          value={quality}
          onChange={(e) => setQuality(e.target.value as RenderQuality)}
          title="选择渲染分辨率与帧率档位"
          className="bg-[#131C31] hover:bg-[#182235] text-xs font-medium text-slate-200 border border-slate-400/15 rounded-lg px-2 py-1.5 outline-none focus:border-sky-400/60 cursor-pointer"
        >
          {QUALITY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value} className="bg-[#131C31]">
              {opt.label}
            </option>
          ))}
        </select>

        {/* Primary CTA: Render Preview / Cancel Render */}
        {isRendering ? (
          <button
            type="button"
            onClick={() => void stopRender()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/90 hover:bg-rose-500 text-white shadow-lg shadow-rose-500/20 transition-all"
            title="点击立即中止当前 Manim 渲染进程"
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>取消 ({Math.round(renderProgress)}%)</span>
            <Square className="w-2.5 h-2.5 fill-current" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onTriggerRender}
            title="渲染当前动画预览 (Ctrl+Enter)"
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all shadow-lg ${
              compiled.hasErrors
                ? "bg-amber-500/90 hover:bg-amber-400 text-slate-950 shadow-amber-500/20"
                : "bg-gradient-to-r from-sky-400 to-blue-500 hover:from-sky-300 hover:to-blue-400 text-slate-950 shadow-sky-500/25"
            }`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>渲染预览</span>
            <kbd className="hidden xl:inline-block ml-0.5 text-[10px] font-mono bg-slate-950/20 px-1 py-0.2 rounded">
              Ctrl+↵
            </kbd>
          </button>
        )}

        {/* Export / Project Dropdown */}
        <div className="relative" ref={exportMenuRef}>
          <button
            type="button"
            onClick={() => setExportMenuOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#131C31] hover:bg-[#182235] text-slate-200 border border-slate-400/15 transition-colors"
            title="导出 MP4 / GIF / Python 源码 / 工程文件"
          >
            {gifExporting ? (
              <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 text-sky-400" />
            )}
            <span className="hidden sm:inline">导出</span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {exportMenuOpen && (
            <div className="absolute right-0 mt-1.5 w-64 rounded-xl bg-[#131C31] border border-slate-400/20 shadow-2xl p-1.5 z-50 space-y-0.5">
              <button
                type="button"
                disabled={!videoUrl}
                onClick={handleDownloadMp4}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#1E2A42] disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  下载 MP4 视频
                </span>
                {!videoUrl && (
                  <span className="text-[10px] text-slate-500">需先渲染</span>
                )}
              </button>

              <button
                type="button"
                disabled={gifExporting}
                onClick={() => {
                  setExportMenuOpen(false);
                  onExportGif();
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#1E2A42] disabled:opacity-50 transition-colors"
              >
                <span className="flex items-center gap-2">
                  {gifExporting ? (
                    <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin" />
                  ) : (
                    <FileImage className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  导出 GIF 动图（公众号 / PPT）
                </span>
              </button>

              <button
                type="button"
                onClick={handleExportPy}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#1E2A42] transition-colors"
              >
                <Code2 className="w-3.5 h-3.5 text-sky-400" />
                导出标准 Manim .py 源码
              </button>

              <div className="my-1 border-t border-slate-400/15" />

              <button
                type="button"
                onClick={handleExportJson}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-[#1E2A42] transition-colors"
              >
                <FileJson className="w-3.5 h-3.5 text-amber-400" />
                保存工程文件 (.json)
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
                导入工程文件 (.json)
              </button>

              <div className="my-1 border-t border-slate-400/15" />

              <label className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[11px] text-slate-300 hover:bg-[#1E2A42] cursor-pointer">
                <span className="flex items-center gap-2">
                  <RefreshCcw className="w-3.5 h-3.5 text-slate-400" />
                  强制全量重渲（跳过缓存）
                </span>
                <input
                  type="checkbox"
                  checked={disableCache}
                  onChange={(e) => setDisableCache(e.target.checked)}
                  className="accent-sky-400 rounded"
                />
              </label>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJsonFile}
            className="hidden"
          />
        </div>

        {/* Shortcuts Cheatsheet Icon Button */}
        <button
          type="button"
          onClick={() => setShortcutsModalOpen(true)}
          title="快捷键速查 (?)"
          className="p-1.5 rounded-lg bg-[#131C31] hover:bg-[#182235] text-slate-400 hover:text-sky-300 border border-slate-400/15 transition-colors"
        >
          <HelpCircle className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
