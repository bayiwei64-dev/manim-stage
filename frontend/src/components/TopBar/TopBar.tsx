import React, { useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Code2,
  Download,
  FileJson,
  FolderOpen,
  Loader2,
  Play,
  Redo2,
  RefreshCcw,
  ShieldAlert,
  Sparkles,
  Square,
  Undo2,
  Upload,
} from "lucide-react";
import {
  parseSceneDocument,
  type CompileResult,
  type RenderQuality,
} from "../../core";
import { BUILTIN_TEMPLATES } from "../../templates";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { buildDownloadMediaUrl, downloadTextFile } from "../../services/api";

interface TopBarProps {
  compiled: CompileResult;
  effectiveCode: string;
  onTriggerRender: () => void;
}

const QUALITY_OPTIONS: Array<{
  value: RenderQuality;
  label: string;
  sub: string;
}> = [
  { value: "draft", label: "极速草稿 360p", sub: "12fps · 秒级预览" },
  { value: "preview", label: "标清预览 480p", sub: "15fps · 日常调试" },
  { value: "hd720", label: "高清 720p", sub: "30fps · 课件演示" },
  { value: "hd1080", label: "全高清 1080p", sub: "60fps · 成品发布" },
];

export const TopBar: React.FC<TopBarProps> = ({
  compiled,
  effectiveCode,
  onTriggerRender,
}) => {
  const document = useSceneStore((s) => s.document);
  const updateMeta = useSceneStore((s) => s.updateMeta);
  const loadTemplate = useSceneStore((s) => s.loadTemplate);
  const loadDocument = useSceneStore((s) => s.loadDocument);

  const pastStates = useStore(useSceneStore.temporal, (s) => s.pastStates);
  const futureStates = useStore(useSceneStore.temporal, (s) => s.futureStates);
  const undo = useStore(useSceneStore.temporal, (s) => s.undo);
  const redo = useStore(useSceneStore.temporal, (s) => s.redo);

  const {
    activeTemplateId,
    setActiveTemplateId,
    selectObject,
    selectSettings,
    quality,
    setQuality,
    disableCache,
    setDisableCache,
    renderStatus,
    renderProgress,
    videoUrl,
    envReport,
    envLoading,
    envOfflineError,
    setEnvModalOpen,
    stopRender,
    restoreVisualSync,
    showToast,
  } = useWorkbenchStore();

  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const templateMenuRef = useRef<HTMLDivElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isRendering = renderStatus === "queued" || renderStatus === "running";

  // Close dropdown menus when clicking outside
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (
        templateMenuRef.current &&
        !templateMenuRef.current.contains(e.target as Node)
      ) {
        setTemplateMenuOpen(false);
      }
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

  const handleSelectTemplate = (templateId: string) => {
    const loaded = loadTemplate(templateId);
    setTemplateMenuOpen(false);
    if (!loaded) return;
    setActiveTemplateId(templateId);
    restoreVisualSync();
    if (loaded.objects.length > 0) {
      selectObject(loaded.objects[0].id);
    } else {
      selectSettings();
    }
    showToast(`已切换模板「${loaded.meta.title}」`, "success");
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
      restoreVisualSync();
      setActiveTemplateId("custom");
      if (parsed.data.objects.length > 0) {
        selectObject(parsed.data.objects[0].id);
      } else {
        selectSettings();
      }
      showToast(`已成功导入工程「${parsed.data.meta.title}」`, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "JSON 文件读取失败";
      showToast(`导入工程失败：${msg}`, "error");
    }
  };

  const handleDownloadMp4 = () => {
    if (!videoUrl) return;
    const safeName = (document.meta.title || document.settings.sceneClassName || "animation")
      .replace(/[\\/:*?"<>|]/g, "_")
      .trim();
    const url = buildDownloadMediaUrl(videoUrl, `${safeName || "animation"}.mp4`);
    const a = window.document.createElement("a");
    a.href = url;
    a.download = `${safeName || "animation"}.mp4`;
    window.document.body.appendChild(a);
    a.click();
    window.document.body.removeChild(a);
    setExportMenuOpen(false);
    showToast("开始下载 MP4 视频", "success");
  };

  // Env health badge appearance
  const envBadge = (() => {
    if (envLoading && !envReport) {
      return {
        label: "检测环境中...",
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
        label: "基础模式(无LaTeX)",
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

  const activeTemplate = BUILTIN_TEMPLATES.find((t) => t.id === activeTemplateId);

  return (
    <header className="h-14 shrink-0 bg-[#0F172A] border-b border-slate-400/15 px-3.5 flex items-center justify-between gap-3 select-none z-30">
      {/* Left: Brand + Editable Scene Title + Template Selector */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-400 via-blue-500 to-amber-300 p-[1px] shadow-lg shadow-sky-500/20">
            <div className="w-full h-full rounded-[11px] bg-[#0B1120] flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-sky-400" />
            </div>
          </div>
          <div className="hidden xl:block leading-tight">
            <div className="text-sm font-bold tracking-tight text-slate-100 flex items-center gap-1.5">
              Manim Studio
              <span className="text-[10px] font-mono font-medium px-1.5 py-0.2 rounded bg-sky-500/15 text-sky-300 border border-sky-400/25">
                v1.0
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
          className="w-40 md:w-48 lg:w-56 bg-transparent hover:bg-slate-800/60 focus:bg-[#131C31] text-sm font-medium text-slate-100 px-2.5 py-1.5 rounded-lg border border-transparent hover:border-slate-700 focus:border-sky-400/60 outline-none transition-colors truncate"
        />

        {/* Template Dropdown */}
        <div className="relative" ref={templateMenuRef}>
          <button
            type="button"
            onClick={() => setTemplateMenuOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#131C31] hover:bg-[#182235] text-slate-200 border border-slate-400/15 transition-colors"
            title="切换内置教学案例模板"
          >
            <BookOpen className="w-3.5 h-3.5 text-amber-400" />
            <span className="max-w-[110px] truncate">
              {activeTemplate ? activeTemplate.title : "教学模板库"}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {templateMenuOpen && (
            <div className="absolute left-0 mt-1.5 w-80 rounded-xl bg-[#131C31] border border-slate-400/20 shadow-2xl p-1.5 z-50">
              <div className="px-2.5 py-1.5 text-[11px] font-medium text-slate-400 flex items-center justify-between">
                <span>精选数学教学模板</span>
                <span className="text-slate-500">一键载入</span>
              </div>
              <div className="space-y-1 max-h-80 overflow-y-auto">
                {BUILTIN_TEMPLATES.map((tpl) => {
                  const isActive = tpl.id === activeTemplateId;
                  const latexMissing =
                    envReport !== null && !envReport.readyForLatex && tpl.requiresLatex;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleSelectTemplate(tpl.id)}
                      className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors border ${
                        isActive
                          ? "bg-sky-500/15 border-sky-400/35"
                          : "bg-transparent hover:bg-[#1E2A42] border-transparent"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-100 truncate">
                          {tpl.title}
                        </span>
                        <span
                          className={`shrink-0 text-[10px] px-1.5 py-0.5 rounded-full border ${
                            tpl.requiresLatex
                              ? latexMissing
                                ? "bg-amber-500/15 text-amber-300 border-amber-500/35"
                                : "bg-sky-500/15 text-sky-300 border-sky-400/25"
                              : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                          }`}
                        >
                          {tpl.requiresLatex ? "含 LaTeX" : "免 LaTeX"}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                        {tpl.description}
                      </p>
                      {tpl.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {tpl.tags.slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              className="text-[10px] text-slate-400 bg-slate-800/80 px-1.5 py-0.5 rounded"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Undo / Redo */}
        <div className="flex items-center rounded-lg bg-[#131C31] border border-slate-400/15 p-0.5">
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

      {/* Right: Env Badge + Quality + Render CTA + Export Menu */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Env Doctor Health Badge */}
        <button
          type="button"
          onClick={() => setEnvModalOpen(true)}
          title="查看本机 Python / Manim / FFmpeg / LaTeX 环境体检"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${envBadge.cls}`}
        >
          {envBadge.icon}
          <span className="hidden md:inline">{envBadge.label}</span>
        </button>

        {/* Quality Preset Selector */}
        <select
          value={quality}
          onChange={(e) => setQuality(e.target.value as RenderQuality)}
          title="选择渲染分辨率与帧率档位"
          className="bg-[#131C31] hover:bg-[#182235] text-xs font-medium text-slate-200 border border-slate-400/15 rounded-lg px-2.5 py-1.5 outline-none focus:border-sky-400/60 cursor-pointer"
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
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/90 hover:bg-rose-500 text-white shadow-lg shadow-rose-500/20 transition-all"
            title="点击立即中止当前 Manim 渲染进程"
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>取消渲染 ({Math.round(renderProgress)}%)</span>
            <Square className="w-2.5 h-2.5 fill-current" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onTriggerRender}
            title="渲染当前动画预览 (Ctrl+Enter)"
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold transition-all shadow-lg ${
              compiled.hasErrors
                ? "bg-amber-500/90 hover:bg-amber-400 text-slate-950 shadow-amber-500/20"
                : "bg-gradient-to-r from-sky-400 to-blue-500 hover:from-sky-300 hover:to-blue-400 text-slate-950 shadow-sky-500/25"
            }`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>渲染预览</span>
            <kbd className="hidden lg:inline-block ml-0.5 text-[10px] font-mono bg-slate-950/20 px-1 py-0.2 rounded">
              Ctrl+↵
            </kbd>
          </button>
        )}

        {/* Export / Project Menu */}
        <div className="relative" ref={exportMenuRef}>
          <button
            type="button"
            onClick={() => setExportMenuOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#131C31] hover:bg-[#182235] text-slate-200 border border-slate-400/15 transition-colors"
            title="导出 MP4 / Python 源码 / 工程文件"
          >
            <Download className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden sm:inline">导出/工程</span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {exportMenuOpen && (
            <div className="absolute right-0 mt-1.5 w-60 rounded-xl bg-[#131C31] border border-slate-400/20 shadow-2xl p-1.5 z-50 space-y-0.5">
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

        {/* Hidden shortcut helper */}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="hidden"
          aria-hidden="true"
        >
          <FolderOpen className="w-3 h-3" />
        </button>
      </div>
    </header>
  );
};
