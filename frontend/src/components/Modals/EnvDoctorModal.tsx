import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FolderCheck,
  HardDrive,
  Info,
  RefreshCw,
  ServerCrash,
  ShieldCheck,
  Terminal,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import {
  clearRenderCache,
  getCacheStats,
  type CacheStatsResponse,
  type ToolCheckResult,
  type ToolStatus,
} from "../../services/api";

const STATUS_BADGE: Record<
  ToolStatus,
  { label: string; className: string; icon: React.ReactNode }
> = {
  ok: {
    label: "正常",
    className: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    icon: <CheckCircle2 className="w-3.5 h-3.5" />,
  },
  warning: {
    label: "建议优化",
    className: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    icon: <AlertTriangle className="w-3.5 h-3.5" />,
  },
  missing: {
    label: "未安装",
    className: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    icon: <XCircle className="w-3.5 h-3.5" />,
  },
  na: {
    label: "不适用",
    className: "bg-slate-500/15 text-slate-300 border-slate-500/30",
    icon: <Info className="w-3.5 h-3.5" />,
  },
};

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const EnvDoctorModal: React.FC = () => {
  const {
    envModalOpen,
    setEnvModalOpen,
    envReport,
    envLoading,
    envOfflineError,
    checkEnv,
    showToast,
  } = useWorkbenchStore();

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [cacheStats, setCacheStats] = useState<CacheStatsResponse | null>(null);
  const [clearingCache, setClearingCache] = useState(false);

  useEffect(() => {
    if (!envModalOpen) return;
    let active = true;
    void getCacheStats()
      .then((stats) => {
        if (active) setCacheStats(stats);
      })
      .catch(() => {
        if (active) setCacheStats(null);
      });
    return () => {
      active = false;
    };
  }, [envModalOpen]);

  if (!envModalOpen) return null;

  const handleCopy = async (key: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedKey(key);
      showToast("修复命令已复制到剪贴板", "success");
      setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
    } catch {
      showToast("复制失败，请手动选中命令复制", "warning");
    }
  };

  const handleClearCache = async () => {
    if (clearingCache) return;
    setClearingCache(true);
    try {
      const res = await clearRenderCache();
      showToast(
        `已清理 ${res.deletedCount} 个缓存文件，释放 ${formatBytes(res.freedBytes)}`,
        "success"
      );
      const refreshed = await getCacheStats();
      setCacheStats(refreshed);
    } catch {
      showToast("清理本地渲染缓存失败，请确认后端服务正在运行", "error");
    } finally {
      setClearingCache(false);
    }
  };

  const toolEntries: Array<[string, ToolCheckResult]> = envReport
    ? [
        ["python", envReport.tools.python],
        ["manim", envReport.tools.manim],
        ["ffmpeg", envReport.tools.ffmpeg],
        ["latex", envReport.tools.latex],
        ["dvisvgm", envReport.tools.dvisvgm],
        ["miktexAutoInstall", envReport.tools.miktexAutoInstall],
      ]
    : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={() => setEnvModalOpen(false)}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-[#131C31] border border-slate-400/20 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-400/15 bg-[#0F172A]/80">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center text-sky-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                本地渲染环境体检（Env Doctor）
              </h2>
              <p className="text-xs text-slate-400">
                检测 Python、Manim CE、FFmpeg、LaTeX、纯 ASCII 渲染目录与缓存状态
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEnvModalOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-700/50 transition-colors"
            title="关闭"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          {envOfflineError ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 flex items-start gap-3">
              <ServerCrash className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5 text-sm">
                <div className="font-semibold text-rose-200">
                  无法连接到本地 FastAPI 渲染服务
                </div>
                <p className="text-xs text-rose-200/80 leading-relaxed">
                  请先启动后端服务（默认地址 <code className="font-mono">http://127.0.0.1:8765</code>）。您依然可以继续编辑积木、拖拽画布、预览实时 Python 源码和保存工程。
                </p>
                <div className="text-[11px] font-mono text-rose-300/80 bg-black/25 px-2.5 py-1.5 rounded-lg">
                  {envOfflineError}
                </div>
              </div>
            </div>
          ) : envReport ? (
            <div
              className={`rounded-xl border p-4 flex items-start gap-3 ${
                envReport.readyForBasic && envReport.readyForLatex
                  ? "border-emerald-500/30 bg-emerald-500/10"
                  : envReport.readyForBasic
                  ? "border-amber-500/30 bg-amber-500/10"
                  : "border-rose-500/30 bg-rose-500/10"
              }`}
            >
              {envReport.readyForBasic && envReport.readyForLatex ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              ) : envReport.readyForBasic ? (
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <div className="text-sm font-semibold text-slate-100">
                  {envReport.readyForBasic && envReport.readyForLatex
                    ? "完整渲染环境已就绪 — 全部 12 种积木（含 LaTeX 公式）与 GIF/MP4 导出均可使用"
                    : envReport.readyForBasic
                    ? "基础模式已就绪 — 暂未检测到完整 LaTeX 工具链"
                    : "缺少核心渲染依赖 — 请先安装标红组件后再渲染视频"}
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  提示：即使暂未安装 LaTeX，仍可使用文字、2D 坐标函数曲线、数轴和几何积木完整生成动画视频。
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-700/60 bg-slate-800/40 p-6 text-center text-sm text-slate-400">
              正在扫描本机环境，请稍候...
            </div>
          )}

          {/* ASCII Workdir Verification */}
          {envReport && (
            <div className="rounded-xl border border-slate-400/15 bg-[#0F172A]/70 px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <FolderCheck
                  className={`w-4 h-4 shrink-0 ${
                    envReport.workDirAsciiOk ? "text-emerald-400" : "text-amber-400"
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-200">
                    隔离渲染工作目录（防中文路径报错）
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 truncate">
                    {envReport.workDir}
                  </div>
                </div>
              </div>
              <span
                className={`shrink-0 text-[11px] px-2 py-0.5 rounded-full border ${
                  envReport.workDirAsciiOk
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                    : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                }`}
              >
                {envReport.workDirAsciiOk ? "纯 ASCII 路径 ✓" : "含非 ASCII 字符"}
              </span>
            </div>
          )}

          {/* Tools Checklist */}
          {toolEntries.length > 0 && (
            <div className="space-y-2.5">
              {toolEntries.map(([key, tool]) => {
                const badge = STATUS_BADGE[tool.status] ?? STATUS_BADGE.na;
                return (
                  <div
                    key={key}
                    className="rounded-xl border border-slate-400/15 bg-[#182235]/80 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-sm font-semibold text-slate-100">
                          {tool.name}
                        </span>
                        {tool.version && (
                          <span className="text-[11px] font-mono text-sky-300/90 bg-sky-500/10 border border-sky-400/20 px-2 py-0.5 rounded-md truncate max-w-[240px]">
                            {tool.version}
                          </span>
                        )}
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full border shrink-0 ${badge.className}`}
                      >
                        {badge.icon}
                        {badge.label}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      {tool.detail}
                    </p>

                    {tool.path && (
                      <div className="text-[11px] font-mono text-slate-500 truncate">
                        路径：{tool.path}
                      </div>
                    )}

                    {tool.fixCommand && (
                      <div className="flex items-center justify-between gap-2 rounded-lg bg-[#0B1120] border border-slate-400/15 px-3 py-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Terminal className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          <code className="text-xs font-mono text-sky-200 truncate">
                            {tool.fixCommand}
                          </code>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(key, tool.fixCommand!)}
                          className="shrink-0 inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600/50 transition-colors"
                        >
                          {copiedKey === key ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                              已复制
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              复制命令
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Local Render Cache Row */}
          {cacheStats && (
            <div className="rounded-xl border border-slate-400/15 bg-[#0F172A]/75 px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <HardDrive className="w-4 h-4 text-sky-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-200">
                    本地渲染缓存（L1 极速复用）
                  </div>
                  <div className="text-[11px] text-slate-400">
                    已缓存 <span className="font-mono text-sky-300">{cacheStats.count}</span> 个成品视频 / GIF · 占用{" "}
                    <span className="font-mono text-slate-200">
                      {formatBytes(cacheStats.totalBytes)}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={clearingCache || cacheStats.count === 0}
                onClick={() => void handleClearCache()}
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {clearingCache ? "清理中..." : "清理缓存"}
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-400/15 bg-[#0F172A]/80 flex items-center justify-between">
          <div className="text-xs text-slate-400">
            运行平台：{envReport?.platform ?? "检测中"}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={envLoading}
              onClick={() => void checkEnv({ forceRecheck: true })}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-400/30 disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${envLoading ? "animate-spin" : ""}`} />
              {envLoading ? "重新检测中..." : "重新检测"}
            </button>
            <button
              type="button"
              onClick={() => setEnvModalOpen(false)}
              className="px-4 py-1.5 rounded-lg text-xs font-medium bg-slate-700 hover:bg-slate-600 text-slate-100 transition-colors"
            >
              完成
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
