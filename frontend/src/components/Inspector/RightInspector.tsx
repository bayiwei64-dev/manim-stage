import React from "react";
import {
  AlertCircle,
  AlertTriangle,
  Box,
  Clock,
  Settings2,
  Sliders,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  ANIMATION_LIST,
  animationRegistry,
  objectRegistry,
  type AnimationType,
  type CompileResult,
  type EasingType,
} from "../../core";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { IconByName } from "../common/IconByName";
import { ColorField } from "./ColorField";
import { DynamicField } from "./DynamicField";
import { PlacementEditor } from "./PlacementEditor";

interface RightInspectorProps {
  compiled: CompileResult;
}

const EASING_OPTIONS: Array<{ value: EasingType; label: string }> = [
  { value: "smooth", label: "自然缓动 (smooth)" },
  { value: "linear", label: "匀速运动 (linear)" },
  { value: "rush_into", label: "加速进入 (rush_into)" },
  { value: "rush_from", label: "先快后慢 (rush_from)" },
  { value: "there_and_back", label: "往返弹回 (there_and_back)" },
];

const ASPECT_OPTIONS: Array<{
  value: "16:9" | "9:16" | "1:1";
  label: string;
  desc: string;
}> = [
  { value: "16:9", label: "横屏 16:9", desc: "B站 / 课堂宽屏" },
  { value: "9:16", label: "竖屏 9:16", desc: "抖音 / 短视频" },
  { value: "1:1", label: "方屏 1:1", desc: "公众号 / 封面" },
];

export const RightInspector: React.FC<RightInspectorProps> = ({ compiled }) => {
  const document = useSceneStore((s) => s.document);
  const updateMeta = useSceneStore((s) => s.updateMeta);
  const updateSettings = useSceneStore((s) => s.updateSettings);
  const updateObjectMeta = useSceneStore((s) => s.updateObjectMeta);
  const updateObjectStyle = useSceneStore((s) => s.updateObjectStyle);
  const updateObjectProp = useSceneStore((s) => s.updateObjectProp);
  const updateObjectPlacement = useSceneStore((s) => s.updateObjectPlacement);
  const updateStep = useSceneStore((s) => s.updateStep);
  const updateAction = useSceneStore((s) => s.updateAction);
  const updateActionParam = useSceneStore((s) => s.updateActionParam);
  const deleteAction = useSceneStore((s) => s.deleteAction);

  const {
    selection,
    activeInspectorTab,
    setActiveInspectorTab,
    selectObject,
  } = useWorkbenchStore();

  // Resolve currently selected object / action / step
  const selectedObject =
    selection.kind === "object"
      ? document.objects.find((o) => o.id === selection.objectId) ?? null
      : null;

  const selectedStep =
    selection.kind === "action" || selection.kind === "step"
      ? document.timeline.find((st) => st.id === selection.stepId) ?? null
      : null;

  const selectedAction =
    selection.kind === "action" && selectedStep && selectedStep.kind === "play"
      ? selectedStep.actions.find((a) => a.id === selection.actionId) ?? null
      : null;

  const relevantDiagnostics = compiled.diagnostics.filter((d) => {
    if (activeInspectorTab === "object" && selectedObject) {
      return d.nodeId === selectedObject.id;
    }
    if (activeInspectorTab === "animation") {
      if (selectedAction) {
        return d.actionId === selectedAction.id || d.stepId === selectedStep?.id;
      }
      if (selectedStep) {
        return d.stepId === selectedStep.id;
      }
    }
    return false;
  });

  return (
    <aside className="w-[328px] shrink-0 bg-[#0F172A] border-l border-slate-400/15 flex flex-col overflow-hidden">
      {/* Inspector 3-Tab Header */}
      <div className="h-11 shrink-0 px-2.5 border-b border-slate-400/15 bg-[#131C31]/70 flex items-center gap-1">
        <button
          type="button"
          onClick={() => setActiveInspectorTab("object")}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
            activeInspectorTab === "object"
              ? "bg-sky-500/15 text-sky-300 border border-sky-400/30"
              : "text-slate-400 hover:text-slate-200 border border-transparent"
          }`}
        >
          <Box className="w-3.5 h-3.5" />
          对象属性
        </button>
        <button
          type="button"
          onClick={() => setActiveInspectorTab("animation")}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
            activeInspectorTab === "animation"
              ? "bg-sky-500/15 text-sky-300 border border-sky-400/30"
              : "text-slate-400 hover:text-slate-200 border border-transparent"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          动画属性
        </button>
        <button
          type="button"
          onClick={() => setActiveInspectorTab("scene")}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
            activeInspectorTab === "scene"
              ? "bg-sky-500/15 text-sky-300 border border-sky-400/30"
              : "text-slate-400 hover:text-slate-200 border border-transparent"
          }`}
        >
          <Settings2 className="w-3.5 h-3.5" />
          场景设置
        </button>
      </div>

      {/* Inspector Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Inline Diagnostics for Selected Item */}
        {relevantDiagnostics.length > 0 && (
          <div className="space-y-1.5">
            {relevantDiagnostics.map((diag, idx) => (
              <div
                key={`${diag.code}_${idx}`}
                className={`rounded-xl border px-3 py-2 text-xs flex items-start gap-2 ${
                  diag.severity === "error"
                    ? "bg-rose-500/10 border-rose-500/35 text-rose-200"
                    : "bg-amber-500/10 border-amber-500/35 text-amber-200"
                }`}
              >
                {diag.severity === "error" ? (
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                )}
                <span className="leading-relaxed">{diag.message}</span>
              </div>
            ))}
          </div>
        )}

        {/* TAB 1: OBJECT INSPECTOR */}
        {activeInspectorTab === "object" &&
          (selectedObject ? (
            (() => {
              const desc = objectRegistry[selectedObject.type];
              return (
                <div className="space-y-4">
                  {/* Object Header Pill */}
                  <div className="rounded-xl bg-[#131C31] border border-slate-400/15 p-3 flex items-center gap-2.5">
                    <span
                      className="w-8 h-8 rounded-lg flex items-center justify-center border border-white/10 shrink-0"
                      style={{
                        backgroundColor: `${selectedObject.style.color}22`,
                        color: selectedObject.style.color,
                      }}
                    >
                      <IconByName name={desc?.icon} className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-100 truncate">
                        {desc?.displayName ?? selectedObject.type}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {desc?.description}
                      </div>
                    </div>
                  </div>

                  {/* Basic Meta: Name & Python varName */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] text-slate-400 block">
                        显示名称
                      </label>
                      <input
                        type="text"
                        value={selectedObject.name}
                        onChange={(e) =>
                          updateObjectMeta(selectedObject.id, {
                            name: e.target.value,
                          })
                        }
                        className="w-full rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2.5 py-1.5 text-xs text-slate-100 outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-slate-400 block">
                        Python 变量名
                      </label>
                      <input
                        type="text"
                        value={selectedObject.varName}
                        spellCheck={false}
                        onChange={(e) =>
                          updateObjectMeta(selectedObject.id, {
                            varName: e.target.value,
                          })
                        }
                        className="w-full rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2.5 py-1.5 text-xs font-mono text-sky-200 outline-none"
                      />
                    </div>
                  </div>

                  {/* Dynamic Registry Props */}
                  <div className="space-y-3.5 rounded-xl bg-[#131C31]/75 border border-slate-400/15 p-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                      <Sliders className="w-3.5 h-3.5 text-sky-400" />
                      <span>核心内容与尺寸</span>
                    </div>
                    {desc.inspectorFields.map((field) => (
                      <DynamicField
                        key={field.key}
                        field={field}
                        value={
                          (selectedObject.props as unknown as Record<string, unknown>)[
                            field.key
                          ]
                        }
                        onChange={(val) =>
                          updateObjectProp(selectedObject.id, field.key, val)
                        }
                        allObjects={document.objects}
                        excludeObjectId={selectedObject.id}
                      />
                    ))}
                  </div>

                  {/* Style Section: Color + Opacity */}
                  <div className="space-y-3 rounded-xl bg-[#131C31]/75 border border-slate-400/15 p-3">
                    <div className="text-xs font-semibold text-slate-200">
                      外观颜色与透明度
                    </div>
                    <ColorField
                      value={selectedObject.style.color}
                      onChange={(hex) =>
                        updateObjectStyle(selectedObject.id, { color: hex })
                      }
                    />
                    <div className="space-y-1 pt-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">整体不透明度</span>
                        <span className="font-mono text-slate-200">
                          {Math.round(selectedObject.style.opacity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={selectedObject.style.opacity}
                        onChange={(e) =>
                          updateObjectStyle(selectedObject.id, {
                            opacity: Number(e.target.value),
                          })
                        }
                        className="w-full studio-slider"
                      />
                    </div>
                  </div>

                  {/* Placement Layout Editor */}
                  {desc.supportsPlacement && (
                    <PlacementEditor
                      placement={selectedObject.placement}
                      currentObjectId={selectedObject.id}
                      allObjects={document.objects}
                      onChange={(next) =>
                        updateObjectPlacement(selectedObject.id, next)
                      }
                    />
                  )}
                </div>
              );
            })()
          ) : (
            <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center space-y-2">
              <Box className="w-7 h-7 text-slate-500 mx-auto" />
              <div className="text-xs font-medium text-slate-300">
                未选中任何场景对象
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                在左侧「场景对象」列表中点击任意积木，或点击舞台示意图中的元素即可在此调整属性。
              </p>
              {document.objects.length > 0 && (
                <button
                  type="button"
                  onClick={() => selectObject(document.objects[0].id)}
                  className="mt-1 px-3 py-1.5 rounded-lg text-xs bg-sky-500/15 text-sky-300 border border-sky-400/30 hover:bg-sky-500/25 transition-colors"
                >
                  选中第一个对象
                </button>
              )}
            </div>
          ))}

        {/* TAB 2: ANIMATION / STEP INSPECTOR */}
        {activeInspectorTab === "animation" &&
          (selectedAction && selectedStep && selectedStep.kind === "play" ? (
            (() => {
              const animDesc = animationRegistry[selectedAction.type];
              const targetObj = document.objects.find(
                (o) => o.id === selectedAction.objectId
              );
              const compatibleAnimations = ANIMATION_LIST.filter((a) => {
                if (!targetObj || !a.allowedObjectTypes) return true;
                return a.allowedObjectTypes.includes(targetObj.type);
              });

              return (
                <div className="space-y-4">
                  <div className="rounded-xl bg-[#131C31] border border-slate-400/15 p-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-400/25 flex items-center justify-center text-sky-300 shrink-0">
                        <IconByName name={animDesc?.icon} className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-100 truncate">
                          {animDesc?.displayName ?? selectedAction.type}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {animDesc?.description}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        deleteAction(selectedStep.id, selectedAction.id)
                      }
                      title="删除此动画项"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Target Object Picker */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-200 block">
                      作用对象
                    </label>
                    <select
                      value={selectedAction.objectId}
                      onChange={(e) =>
                        updateAction(selectedStep.id, selectedAction.id, {
                          objectId: e.target.value,
                        })
                      }
                      className="w-full rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2.5 py-1.5 text-xs text-slate-100 outline-none"
                    >
                      {document.objects.map((o) => (
                        <option key={o.id} value={o.id} className="bg-[#131C31]">
                          {o.name} ({o.varName})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Animation Type Picker */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-200 block">
                      动画类型
                    </label>
                    <select
                      value={selectedAction.type}
                      onChange={(e) =>
                        updateAction(selectedStep.id, selectedAction.id, {
                          type: e.target.value as AnimationType,
                        })
                      }
                      className="w-full rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2.5 py-1.5 text-xs text-slate-100 outline-none"
                    >
                      {compatibleAnimations.map((a) => (
                        <option key={a.type} value={a.type} className="bg-[#131C31]">
                          {a.displayName} ({a.type})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Duration & Easing */}
                  <div className="space-y-3 rounded-xl bg-[#131C31]/75 border border-slate-400/15 p-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300">动画时长 (秒)</span>
                        <span className="font-mono text-sky-300">
                          {selectedAction.runTime.toFixed(1)}s
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.2}
                        max={6.0}
                        step={0.1}
                        value={selectedAction.runTime}
                        onChange={(e) =>
                          updateAction(selectedStep.id, selectedAction.id, {
                            runTime: Number(e.target.value),
                          })
                        }
                        className="w-full studio-slider"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs text-slate-300 block">
                        速度曲线（缓动）
                      </label>
                      <select
                        value={selectedAction.easing}
                        onChange={(e) =>
                          updateAction(selectedStep.id, selectedAction.id, {
                            easing: e.target.value as EasingType,
                          })
                        }
                        className="w-full rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2.5 py-1.5 text-xs text-slate-100 outline-none"
                      >
                        {EASING_OPTIONS.map((opt) => (
                          <option
                            key={opt.value}
                            value={opt.value}
                            className="bg-[#131C31]"
                          >
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Dynamic Animation Params */}
                  {animDesc && animDesc.inspectorFields.length > 0 && (
                    <div className="space-y-3.5 rounded-xl bg-[#131C31]/75 border border-slate-400/15 p-3">
                      <div className="text-xs font-semibold text-slate-200">
                        动画专属参数
                      </div>
                      {animDesc.inspectorFields.map((field) => (
                        <DynamicField
                          key={field.key}
                          field={field}
                          value={selectedAction.params[field.key]}
                          onChange={(val) =>
                            updateActionParam(
                              selectedStep.id,
                              selectedAction.id,
                              field.key,
                              val
                            )
                          }
                          allObjects={document.objects}
                          excludeObjectId={selectedAction.objectId}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })()
          ) : selectedStep && selectedStep.kind === "wait" ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#131C31] border border-slate-400/15 p-3 flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-400/25 flex items-center justify-center text-amber-300">
                  <Clock className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-slate-100">
                    停顿留白步骤 (Wait)
                  </div>
                  <div className="text-[11px] text-slate-400">
                    让观众有时间消化当前画面与公式
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-200 block">
                  步骤备注名
                </label>
                <input
                  type="text"
                  value={selectedStep.label ?? ""}
                  onChange={(e) =>
                    updateStep(selectedStep.id, { label: e.target.value })
                  }
                  placeholder="例如：停顿讲解"
                  className="w-full rounded-lg bg-[#0B1120] border border-slate-400/20 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-400"
                />
              </div>

              <div className="space-y-2 rounded-xl bg-[#131C31]/75 border border-slate-400/15 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">停顿时长</span>
                  <span className="font-mono text-amber-300">
                    {selectedStep.duration.toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={8}
                  step={0.1}
                  value={selectedStep.duration}
                  onChange={(e) =>
                    updateStep(selectedStep.id, {
                      duration: Number(e.target.value),
                    })
                  }
                  className="w-full studio-slider"
                />
                <div className="flex gap-1.5 pt-1">
                  {[0.5, 1.0, 1.5, 2.0, 3.0].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => updateStep(selectedStep.id, { duration: sec })}
                      className={`flex-1 py-1 rounded-md text-[11px] font-mono border transition-colors ${
                        selectedStep.duration === sec
                          ? "bg-amber-500/20 text-amber-200 border-amber-400/40"
                          : "bg-[#0B1120] text-slate-300 border-slate-400/15 hover:bg-[#182235]"
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center space-y-2">
              <Sparkles className="w-7 h-7 text-slate-500 mx-auto" />
              <div className="text-xs font-medium text-slate-300">
                未选中时间轴动画项
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                在底部「时间轴」中点击任意动画标签或停顿卡片，即可调整动画类型、时长、缓动曲线与目标参数。
              </p>
            </div>
          ))}

        {/* TAB 3: SCENE SETTINGS */}
        {activeInspectorTab === "scene" && (
          <div className="space-y-4">
            <div className="space-y-3 rounded-xl bg-[#131C31]/75 border border-slate-400/15 p-3">
              <div className="text-xs font-semibold text-slate-200">
                场景基础信息
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-slate-400 block">
                  动画标题
                </label>
                <input
                  type="text"
                  value={document.meta.title}
                  onChange={(e) => updateMeta({ title: e.target.value })}
                  className="w-full rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2.5 py-1.5 text-xs text-slate-100 outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-slate-400 block">
                  场景说明（可选）
                </label>
                <textarea
                  rows={2}
                  value={document.meta.description ?? ""}
                  onChange={(e) => updateMeta({ description: e.target.value })}
                  placeholder="写一段简短的教学场景介绍..."
                  className="w-full rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2.5 py-1.5 text-xs text-slate-100 outline-none resize-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-slate-400 block">
                  Manim Scene 类名（Python 标识符）
                </label>
                <input
                  type="text"
                  value={document.settings.sceneClassName}
                  spellCheck={false}
                  onChange={(e) =>
                    updateSettings({ sceneClassName: e.target.value })
                  }
                  className="w-full rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2.5 py-1.5 text-xs font-mono text-sky-200 outline-none"
                />
              </div>
            </div>

            <div className="space-y-3 rounded-xl bg-[#131C31]/75 border border-slate-400/15 p-3">
              <div className="text-xs font-semibold text-slate-200">
                画布比例与背景
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {ASPECT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateSettings({ aspectRatio: opt.value })}
                    className={`p-2 rounded-lg border text-center transition-colors ${
                      document.settings.aspectRatio === opt.value
                        ? "bg-sky-500/20 border-sky-400/50 text-sky-200"
                        : "bg-[#0B1120] border-slate-400/15 text-slate-300 hover:bg-[#182235]"
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {opt.desc}
                    </div>
                  </button>
                ))}
              </div>

              <div className="space-y-1.5 pt-1">
                <label className="text-[11px] text-slate-400 block">
                  舞台背景色
                </label>
                <ColorField
                  value={document.settings.backgroundColor}
                  onChange={(hex) => updateSettings({ backgroundColor: hex })}
                />
              </div>

              <div className="space-y-1 pt-1">
                <label className="text-[11px] text-slate-400 block">
                  默认中文字体（可选，留空使用系统字体）
                </label>
                <input
                  type="text"
                  value={document.settings.defaultFont ?? ""}
                  onChange={(e) =>
                    updateSettings({
                      defaultFont: e.target.value.trim()
                        ? e.target.value
                        : undefined,
                    })
                  }
                  placeholder="例如 Microsoft YaHei 或 Noto Sans SC"
                  className="w-full rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2.5 py-1.5 text-xs text-slate-100 outline-none"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
