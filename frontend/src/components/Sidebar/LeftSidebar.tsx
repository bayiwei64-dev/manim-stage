import React from "react";
import {
  AlertCircle,
  AlertTriangle,
  Copy,
  Layers,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  OBJECT_LIST,
  objectRegistry,
  type CompileResult,
  type ObjectCategory,
  type ObjectDescriptor,
  type ObjectType,
} from "../../core";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { IconByName } from "../common/IconByName";

interface LeftSidebarProps {
  compiled: CompileResult;
  width?: number;
}

const CATEGORY_META: Array<{ key: ObjectCategory; label: string }> = [
  { key: "math", label: "公式与文字" },
  { key: "graph", label: "坐标与函数" },
  { key: "geometry", label: "基础几何" },
  { key: "annotation", label: "高亮与标注" },
];

function descriptorNeedsLatex(desc: ObjectDescriptor): boolean {
  if (typeof desc.requiresLatex === "function") {
    return desc.requiresLatex(desc.defaultProps as never);
  }
  return Boolean(desc.requiresLatex);
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  compiled,
  width,
}) => {
  const objects = useSceneStore((s) => s.document.objects);
  const addObject = useSceneStore((s) => s.addObject);
  const duplicateObject = useSceneStore((s) => s.duplicateObject);
  const deleteObject = useSceneStore((s) => s.deleteObject);

  const selection = useWorkbenchStore((s) => s.selection);
  const selectObject = useWorkbenchStore((s) => s.selectObject);
  const selectSettings = useWorkbenchStore((s) => s.selectSettings);
  const openDeriveWizard = useWorkbenchStore((s) => s.openDeriveWizard);
  const envReport = useWorkbenchStore((s) => s.envReport);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const latexUnavailable = envReport !== null && !envReport.readyForLatex;

  const handleAddBlock = (type: ObjectType) => {
    const desc = objectRegistry[type];
    const res = addObject(type, true);
    selectObject(res.objectId);
    if (latexUnavailable && descriptorNeedsLatex(desc)) {
      showToast(
        `已添加「${desc.displayName}」，注意：当前未安装 LaTeX，渲染该积木前请先安装 TeX Live / MiKTeX`,
        "warning"
      );
    } else {
      showToast(`已添加「${desc.displayName}」并自动加入出场动画`, "success");
    }
  };

  const handleDuplicate = (e: React.MouseEvent, objectId: string) => {
    e.stopPropagation();
    const newId = duplicateObject(objectId);
    if (newId) {
      selectObject(newId);
      showToast("已复制对象副本", "info");
    }
  };

  const handleDelete = (e: React.MouseEvent, objectId: string, name: string) => {
    e.stopPropagation();
    deleteObject(objectId);
    if (selection.kind === "object" && selection.objectId === objectId) {
      const remaining = objects.filter((o) => o.id !== objectId);
      if (remaining.length > 0) {
        selectObject(remaining[0].id);
      } else {
        selectSettings();
      }
    }
    showToast(`已移除对象「${name}」及关联动画`, "info");
  };

  const diagByObj = new Map<string, "error" | "warning">();
  for (const d of compiled.diagnostics) {
    if (!d.nodeId) continue;
    const prev = diagByObj.get(d.nodeId);
    if (d.severity === "error" || !prev) {
      diagByObj.set(d.nodeId, d.severity);
    }
  }

  return (
    <aside
      style={{ width: width ? `${width}px` : undefined }}
      className="w-[264px] shrink-0 bg-[#0F172A] border-r border-slate-400/15 flex flex-col overflow-hidden select-none"
    >
      {/* Top half: 12-Block Object Library */}
      <div className="flex flex-col min-h-0 border-b border-slate-400/15 max-h-[58%]">
        <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-slate-400/10 bg-[#131C31]/60">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Sparkles className="w-3.5 h-3.5 text-sky-400" />
            <span>积木库</span>
            <span className="text-[10px] font-mono text-slate-500">
              ({OBJECT_LIST.length})
            </span>
          </div>
          <span className="text-[10px] text-slate-400">点击即添加</span>
        </div>

        <div className="p-2.5 overflow-y-auto space-y-3">
          {CATEGORY_META.map((cat) => {
            const items = OBJECT_LIST.filter((d) => d.category === cat.key);
            if (items.length === 0) return null;
            return (
              <div key={cat.key} className="space-y-1.5">
                <div className="text-[11px] font-medium text-slate-400 px-0.5 flex items-center justify-between">
                  <span>{cat.label}</span>
                  <span className="text-[10px] font-mono text-slate-600">
                    {items.length}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {items.map((desc) => {
                    const needsLatex = descriptorNeedsLatex(desc);
                    const warnLatex = latexUnavailable && needsLatex;
                    return (
                      <button
                        key={desc.type}
                        type="button"
                        onClick={() => handleAddBlock(desc.type)}
                        title={
                          warnLatex
                            ? `${desc.description}（当前未检测到 LaTeX，添加后仅可编辑源码，渲染需安装 LaTeX）`
                            : desc.description
                        }
                        className={`group relative text-left px-2 py-1.5 rounded-xl border transition-all flex flex-col gap-1 ${
                          warnLatex
                            ? "bg-[#131C31]/70 border-amber-500/25 hover:border-amber-400/50 hover:bg-[#182235]"
                            : "bg-[#131C31] border-slate-400/15 hover:border-sky-400/45 hover:bg-[#182235]"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="w-6 h-6 rounded-lg flex items-center justify-center border border-white/10"
                            style={{
                              backgroundColor: `${desc.defaultColor}20`,
                              color: desc.defaultColor,
                            }}
                          >
                            <IconByName name={desc.icon} className="w-3.5 h-3.5" />
                          </span>
                          <Plus className="w-3.5 h-3.5 text-slate-500 group-hover:text-sky-400 transition-colors" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11.5px] font-medium text-slate-200 group-hover:text-white truncate">
                            {desc.displayName}
                          </div>
                          {warnLatex && (
                            <span className="inline-block mt-0.5 text-[9px] font-medium px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              需 LaTeX
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom half: Scene Outliner */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-slate-400/10 bg-[#131C31]/60">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Layers className="w-3.5 h-3.5 text-amber-400" />
            <span>场景对象</span>
          </div>
          <span className="text-[10px] font-mono text-slate-400 bg-slate-800/80 px-1.5 py-0.5 rounded">
            {objects.length}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {objects.length === 0 ? (
            <div className="text-center py-8 px-3 text-xs text-slate-500 leading-relaxed">
              当前场景还没有对象。
              <br />
              点击上方积木块即可一键创建！
            </div>
          ) : (
            objects.map((obj) => {
              const desc = objectRegistry[obj.type];
              const isSelected =
                selection.kind === "object" && selection.objectId === obj.id;
              const diagSeverity = diagByObj.get(obj.id);

              return (
                <div
                  key={obj.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => selectObject(obj.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      selectObject(obj.id);
                    }
                  }}
                  className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border cursor-pointer transition-all ${
                    isSelected
                      ? "bg-sky-500/15 border-sky-400/45 shadow-sm"
                      : "bg-transparent hover:bg-[#182235] border-transparent hover:border-slate-400/15"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 ring-2 ring-white/10"
                      style={{ backgroundColor: obj.style.color }}
                    />
                    <IconByName
                      name={desc?.icon}
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isSelected ? "text-sky-300" : "text-slate-400"
                      }`}
                    />
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-medium truncate ${
                          isSelected ? "text-white" : "text-slate-200"
                        }`}
                      >
                        {obj.name}
                      </div>
                      <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
                        <span className="truncate">
                          {desc?.displayName ?? obj.type}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className="font-mono text-slate-500 truncate">
                          {obj.varName}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    {diagSeverity === "error" && (
                      <span title="该对象存在配置错误，请点击查看属性面板">
                        <AlertCircle className="w-3.5 h-3.5 text-rose-400 mr-0.5" />
                      </span>
                    )}
                    {diagSeverity === "warning" && (
                      <span title="该对象有提示建议">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 mr-0.5" />
                      </span>
                    )}

                    {obj.type === "math_tex" && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDeriveWizard(obj.id);
                        }}
                        title="✨ 推导下一步（公式平滑变形）"
                        className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-amber-300 hover:text-amber-200 hover:bg-amber-500/15 transition-all"
                      >
                        <Sparkles className="w-3 h-3" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => handleDuplicate(e, obj.id)}
                      title="复制此对象 (Ctrl+D)"
                      className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-slate-400 hover:text-sky-300 hover:bg-slate-700/60 transition-all"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDelete(e, obj.id, obj.name)}
                      title="删除此对象 (Delete)"
                      className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 transition-all"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
};
