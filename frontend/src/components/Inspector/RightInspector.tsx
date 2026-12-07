import React, { useMemo } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Box,
  Clock,
  Info,
  Settings2,
  Sliders,
  Sparkles,
  Trash2,
  Zap,
} from "lucide-react";
import {
  ANIMATION_LIST,
  animationRegistry,
  autoIsolateLatexTokens,
  objectRegistry,
  type AnimationType,
  type CompileResult,
  type EasingType,
  type InspectorFieldSpec,
  type MathTexObject,
  type SceneObject,
} from "../../core";
import {
  getLocalizedAnimationMeta,
  getLocalizedDiagnostic,
  getLocalizedEasingLabel,
  getLocalizedObjectMeta,
  useI18n,
} from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { IconByName } from "../common/IconByName";
import { ColorField } from "./ColorField";
import { DynamicField } from "./DynamicField";
import { FormulaDeriveWizard } from "./FormulaDeriveWizard";
import { PlacementEditor } from "./PlacementEditor";

interface RightInspectorProps {
  compiled: CompileResult;
  width?: number;
}

const EASING_LIST: EasingType[] = [
  "smooth",
  "linear",
  "rush_into",
  "rush_from",
  "there_and_back",
];

function shouldShowObjectField(
  obj: SceneObject,
  field: InspectorFieldSpec
): boolean {
  const props = obj.props as unknown as Record<string, unknown>;
  if (obj.type === "line") {
    const isTangent = props.mode === "tangent";
    if (isTangent && (field.key === "start" || field.key === "end")) {
      return false;
    }
    if (
      !isTangent &&
      (field.key === "axesId" ||
        field.key === "functionPlotId" ||
        field.key === "trackerId" ||
        field.key === "tangentLength")
    ) {
      return false;
    }
    if (field.key === "dashLength" && !props.dashed) {
      return false;
    }
  }

  if (obj.type === "dot") {
    const hasAxes = typeof props.axesId === "string" && props.axesId.trim().length > 0;
    const hasCurveTracker =
      hasAxes &&
      typeof props.functionPlotId === "string" &&
      props.functionPlotId.trim().length > 0 &&
      typeof props.trackerId === "string" &&
      props.trackerId.trim().length > 0;

    if (
      !hasAxes &&
      (field.key === "dataCoords" ||
        field.key === "functionPlotId" ||
        field.key === "trackerId")
    ) {
      return false;
    }
    if (hasCurveTracker && field.key === "dataCoords") {
      return false;
    }
  }

  if (obj.type === "area") {
    const hasTracker =
      typeof props.trackerId === "string" && props.trackerId.trim().length > 0;
    if (hasTracker && field.key === "xMax") {
      return false;
    }
  }

  return true;
}

export const RightInspector: React.FC<RightInspectorProps> = ({
  compiled,
  width,
}) => {
  const { lang, t } = useI18n();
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
  const deriveNextFormulaStep = useSceneStore((s) => s.deriveNextFormulaStep);
  const addQuickAnimationForObject = useSceneStore(
    (s) => s.addQuickAnimationForObject
  );

  const {
    selection,
    activeInspectorTab,
    setActiveInspectorTab,
    selectObject,
    selectAction,
    deriveTargetObjectId,
    openDeriveWizard,
    showToast,
  } = useWorkbenchStore();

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

  const linkedMorphPartner = useMemo<MathTexObject | null>(() => {
    if (!selectedObject || selectedObject.type !== "math_tex") return null;
    for (const step of document.timeline) {
      if (step.kind !== "play") continue;
      for (const act of step.actions) {
        if (act.type !== "transform_matching_tex") continue;
        const toId =
          typeof act.params?.toObjectId === "string"
            ? act.params.toObjectId
            : "";
        if (act.objectId === selectedObject.id && toId) {
          const partner = document.objects.find(
            (o) => o.id === toId && o.type === "math_tex"
          );
          if (partner) return partner as MathTexObject;
        }
        if (toId === selectedObject.id && act.objectId) {
          const partner = document.objects.find(
            (o) => o.id === act.objectId && o.type === "math_tex"
          );
          if (partner) return partner as MathTexObject;
        }
      }
    }
    return null;
  }, [selectedObject, document.timeline, document.objects]);

  const relevantDiagnostics = compiled.diagnostics.filter((d) => {
    if (activeInspectorTab === "object" && selectedObject) {
      return d.nodeId === selectedObject.id;
    }
    if (activeInspectorTab === "animation") {
      if (selectedAction) {
        return (
          d.actionId === selectedAction.id || d.stepId === selectedStep?.id
        );
      }
      if (selectedStep) {
        return d.stepId === selectedStep.id;
      }
    }
    return false;
  });

  const handleConfirmDerive = (sourceObj: MathTexObject, newLatex: string) => {
    const res = deriveNextFormulaStep(sourceObj.id, newLatex, lang);
    if (!res) {
      showToast(t("toastDeriveFailed"), "error");
      return;
    }
    openDeriveWizard(null);
    selectObject(res.newObjectId);
    showToast(
      t("toastDerivedFormula", { count: res.isolatedTokens.length }),
      "success"
    );
  };

  const handleSmartMatchIsolate = (
    obj: MathTexObject,
    partner: MathTexObject
  ) => {
    const tokens = autoIsolateLatexTokens(obj.props.latex, partner.props.latex);
    if (tokens.length === 0) {
      showToast(t("toastSmartMatchEmpty"), "info");
      return;
    }
    updateObjectProp(obj.id, "substringsToIsolate", tokens);
    updateObjectProp(partner.id, "substringsToIsolate", tokens);
    showToast(
      t("toastSmartMatched", {
        count: tokens.length,
        a: obj.name,
        b: partner.name,
      }),
      "success"
    );
  };

  const handleQuickAddAnim = (
    objectId: string,
    animType: AnimationType,
    label: string
  ) => {
    const res = addQuickAnimationForObject(objectId, animType, lang);
    if (!res) {
      showToast(t("toastQuickAnimUnsupported", { label }), "warning");
      return;
    }
    selectAction(res.stepId, res.actionId);
    showToast(t("toastQuickAnimAdded", { label }), "success");
  };

  const isDeriveOpen =
    selectedObject?.type === "math_tex" &&
    deriveTargetObjectId === selectedObject.id;

  const aspectOptions: Array<{
    value: "16:9" | "9:16" | "1:1";
    label: string;
    desc: string;
  }> = [
    { value: "16:9", label: t("aspect169"), desc: t("aspect169Desc") },
    { value: "9:16", label: t("aspect916"), desc: t("aspect916Desc") },
    { value: "1:1", label: t("aspect11"), desc: t("aspect11Desc") },
  ];

  return (
    <aside
      style={{ width: width ? `${width}px` : undefined }}
      className="w-[332px] shrink-0 bg-[#0F172A] border-l border-slate-400/15 flex flex-col overflow-hidden"
    >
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
          {t("tabObject")}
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
          {t("tabAnimation")}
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
          {t("tabScene")}
        </button>
      </div>

      {/* Inspector Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Inline Diagnostics */}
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
                <span className="leading-relaxed">
                  {getLocalizedDiagnostic(diag, lang)}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* TAB 1: OBJECT INSPECTOR */}
        {activeInspectorTab === "object" &&
          (selectedObject ? (
            (() => {
              const desc = objectRegistry[selectedObject.type];
              const objMeta = getLocalizedObjectMeta(desc, lang);
              const isNonVisual = Boolean(
                (desc as { isNonVisual?: boolean } | undefined)?.isNonVisual
              );

              const isDotBoundToAxes =
                selectedObject.type === "dot" &&
                Boolean(
                  (selectedObject.props as { axesId?: string }).axesId &&
                    document.objects.some(
                      (o) =>
                        o.id ===
                          (selectedObject.props as { axesId?: string }).axesId &&
                        o.type === "axes"
                    )
                );

              const visibleFields = desc.inspectorFields.filter((f) =>
                shouldShowObjectField(selectedObject, f)
              );

              const quickAnimButtons: Array<{
                label: string;
                animType: AnimationType;
              }> = [
                {
                  label: t("quickAppear"),
                  animType: desc?.defaultEntranceAnimation ?? "fade_in",
                },
                { label: t("quickIndicate"), animType: "indicate" },
                { label: t("quickMove"), animType: "move_to" },
                { label: t("quickScale"), animType: "scale" },
                { label: t("quickColor"), animType: "set_color" },
                { label: t("quickExit"), animType: "fade_out" },
              ];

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
                      <div className="text-xs font-semibold text-slate-100 truncate flex items-center gap-1.5">
                        <span>{objMeta.displayName || selectedObject.type}</span>
                        {isNonVisual && (
                          <span className="text-[9px] font-medium px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-200 border border-purple-400/35">
                            {t("nonVisualBadge")}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {objMeta.description}
                      </div>
                    </div>
                  </div>

                  {/* Non-Visual ValueTracker explainer */}
                  {isNonVisual && (
                    <div className="rounded-xl bg-purple-500/10 border border-purple-400/25 p-3 flex items-start gap-2 text-[11px] text-purple-200 leading-relaxed">
                      <Info className="w-4 h-4 text-purple-300 shrink-0 mt-0.5" />
                      <span>{t("valueTrackerNote")}</span>
                    </div>
                  )}

                  {/* 1-Click Formula Derivation CTA / Inline Wizard for MathTex */}
                  {selectedObject.type === "math_tex" &&
                    (isDeriveOpen ? (
                      <FormulaDeriveWizard
                        sourceObject={selectedObject as MathTexObject}
                        onConfirm={(newLatex) =>
                          handleConfirmDerive(
                            selectedObject as MathTexObject,
                            newLatex
                          )
                        }
                        onCancel={() => openDeriveWizard(null)}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => openDeriveWizard(selectedObject.id)}
                        className="w-full text-left rounded-xl p-3 border border-sky-400/35 bg-gradient-to-r from-sky-500/15 via-blue-500/10 to-amber-400/15 hover:from-sky-500/25 hover:to-amber-400/25 transition-all group shadow-md shadow-sky-500/5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-100 group-hover:text-white">
                            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                            {t("deriveCtaTitle")}
                          </span>
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 border border-amber-400/35 shrink-0">
                            {t("deriveCtaBadge")}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300/90 mt-1 leading-relaxed">
                          {t("deriveCtaDesc")}
                        </p>
                      </button>
                    ))}

                  {/* Basic Meta: Name & Python varName */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] text-slate-400 block">
                        {t("displayNameLabel")}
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
                        {t("pyVarNameLabel")}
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
                      <span>{t("corePropsTitle")}</span>
                    </div>
                    {visibleFields.map((field) => {
                      const smartMatchFn =
                        selectedObject.type === "math_tex" &&
                        field.key === "substringsToIsolate" &&
                        linkedMorphPartner
                          ? () =>
                              handleSmartMatchIsolate(
                                selectedObject as MathTexObject,
                                linkedMorphPartner
                              )
                          : undefined;

                      return (
                        <DynamicField
                          key={field.key}
                          field={field}
                          value={
                            (
                              selectedObject.props as unknown as Record<
                                string,
                                unknown
                              >
                            )[field.key]
                          }
                          onChange={(val) => {
                            updateObjectProp(selectedObject.id, field.key, val);
                            if (
                              selectedObject.type === "dot" &&
                              field.key === "axesId" &&
                              val &&
                              !(selectedObject.props as { dataCoords?: unknown })
                                .dataCoords
                            ) {
                              updateObjectProp(selectedObject.id, "dataCoords", [
                                0, 0,
                              ]);
                            }
                            if (
                              selectedObject.type === "line" &&
                              field.key === "mode" &&
                              val === "tangent"
                            ) {
                              const lineProps = selectedObject.props as unknown as Record<string, unknown>;
                              if (!lineProps.axesId) {
                                const ax = document.objects.find((o) => o.type === "axes");
                                if (ax) updateObjectProp(selectedObject.id, "axesId", ax.id);
                              }
                              if (!lineProps.functionPlotId) {
                                const plot = document.objects.find((o) => o.type === "function_plot");
                                if (plot) updateObjectProp(selectedObject.id, "functionPlotId", plot.id);
                              }
                              if (!lineProps.trackerId) {
                                const tr = document.objects.find((o) => o.type === "value_tracker");
                                if (tr) updateObjectProp(selectedObject.id, "trackerId", tr.id);
                              }
                            }
                          }}
                          allObjects={document.objects}
                          excludeObjectId={selectedObject.id}
                          onSmartMatch={smartMatchFn}
                        />
                      );
                    })}
                  </div>

                  {/* Style Section: Hidden for non-visual objects like ValueTracker */}
                  {!isNonVisual && (
                    <div className="space-y-3 rounded-xl bg-[#131C31]/75 border border-slate-400/15 p-3">
                      <div className="text-xs font-semibold text-slate-200">
                        {t("styleTitle")}
                      </div>
                      <ColorField
                        value={selectedObject.style.color}
                        onChange={(hex) =>
                          updateObjectStyle(selectedObject.id, { color: hex })
                        }
                      />
                      <div className="space-y-1 pt-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-400">
                            {t("opacityLabel")}
                          </span>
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
                  )}

                  {/* Placement Layout Editor (hidden for non-visual objects) */}
                  {!isNonVisual &&
                    desc.supportsPlacement &&
                    (isDotBoundToAxes ? (
                      <div className="rounded-xl bg-sky-500/10 border border-sky-400/25 p-3 flex items-start gap-2 text-[11px] text-sky-200 leading-relaxed">
                        <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                        <span>{t("dotBoundToAxesNote")}</span>
                      </div>
                    ) : (
                      <PlacementEditor
                        placement={selectedObject.placement}
                        currentObjectId={selectedObject.id}
                        allObjects={document.objects}
                        aspectRatio={document.settings.aspectRatio}
                        onChange={(next) =>
                          updateObjectPlacement(selectedObject.id, next)
                        }
                      />
                    ))}

                  {/* Quick-Add Animation Action Bar */}
                  {isNonVisual ? (
                    <button
                      type="button"
                      onClick={() =>
                        handleQuickAddAnim(
                          selectedObject.id,
                          "set_value",
                          getLocalizedAnimationMeta(
                            animationRegistry.set_value,
                            lang
                          ).displayName
                        )
                      }
                      className="w-full py-2.5 px-3 rounded-xl text-xs font-semibold bg-purple-500/20 hover:bg-purple-500/30 text-purple-100 border border-purple-400/40 transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Zap className="w-3.5 h-3.5 text-amber-300" />
                      {t("quickSetValue")}
                    </button>
                  ) : (
                    <div className="space-y-2.5 rounded-xl bg-[#131C31]/85 border border-slate-400/15 p-3">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                          <Zap className="w-3.5 h-3.5 text-amber-400" />
                          {t("quickAnimateTitle")}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {t("quickAnimateHint")}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {quickAnimButtons.map((btn) => (
                          <button
                            key={btn.animType}
                            type="button"
                            onClick={() =>
                              handleQuickAddAnim(
                                selectedObject.id,
                                btn.animType,
                                btn.label
                              )
                            }
                            className="py-1.5 px-2 rounded-lg text-[11px] font-medium bg-[#0B1120] hover:bg-sky-500/20 text-slate-200 hover:text-sky-200 border border-slate-400/15 hover:border-sky-400/40 transition-colors"
                          >
                            + {btn.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()
          ) : (
            <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center space-y-2">
              <Box className="w-7 h-7 text-slate-500 mx-auto" />
              <div className="text-xs font-medium text-slate-300">
                {t("noObjectSelectedTitle")}
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {t("noObjectSelectedDesc")}
              </p>
              {document.objects.length > 0 && (
                <button
                  type="button"
                  onClick={() => selectObject(document.objects[0].id)}
                  className="mt-1 px-3 py-1.5 rounded-lg text-xs bg-sky-500/15 text-sky-300 border border-sky-400/30 hover:bg-sky-500/25 transition-colors"
                >
                  {t("selectFirstObjectBtn")}
                </button>
              )}
            </div>
          ))}

        {/* TAB 2: ANIMATION / STEP INSPECTOR */}
        {activeInspectorTab === "animation" &&
          (selectedAction && selectedStep && selectedStep.kind === "play" ? (
            (() => {
              const animDesc = animationRegistry[selectedAction.type];
              const animMeta = getLocalizedAnimationMeta(animDesc, lang);
              const targetObj = document.objects.find(
                (o) => o.id === selectedAction.objectId
              );
              const targetIsNonVisual = Boolean(
                targetObj &&
                  (objectRegistry[targetObj.type] as { isNonVisual?: boolean })
                    ?.isNonVisual
              );

              // Strict compatibility: value_tracker ONLY allows set_value; visual objects NEVER allow set_value
              const compatibleAnimations = ANIMATION_LIST.filter((a) => {
                if (targetIsNonVisual) {
                  return a.type === "set_value";
                }
                if (a.type === "set_value") return false;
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
                          {animMeta.displayName || selectedAction.type}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {animMeta.description}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        deleteAction(selectedStep.id, selectedAction.id)
                      }
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Target Object Picker */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-200 block">
                      {t("animTargetLabel")}
                    </label>
                    <select
                      value={selectedAction.objectId}
                      onChange={(e) => {
                        const nextObjId = e.target.value;
                        const nextObj = document.objects.find(
                          (o) => o.id === nextObjId
                        );
                        const nextNonVisual = Boolean(
                          nextObj &&
                            (
                              objectRegistry[nextObj.type] as {
                                isNonVisual?: boolean;
                              }
                            )?.isNonVisual
                        );
                        if (nextNonVisual && selectedAction.type !== "set_value") {
                          updateAction(selectedStep.id, selectedAction.id, {
                            objectId: nextObjId,
                            type: "set_value",
                          });
                        } else if (
                          !nextNonVisual &&
                          selectedAction.type === "set_value"
                        ) {
                          updateAction(selectedStep.id, selectedAction.id, {
                            objectId: nextObjId,
                            type: "fade_in",
                          });
                        } else {
                          updateAction(selectedStep.id, selectedAction.id, {
                            objectId: nextObjId,
                          });
                        }
                      }}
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
                      {t("animTypeLabel")}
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
                      {compatibleAnimations.map((a) => {
                        const meta = getLocalizedAnimationMeta(a, lang);
                        return (
                          <option
                            key={a.type}
                            value={a.type}
                            className="bg-[#131C31]"
                          >
                            {meta.displayName} ({a.type})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {/* Duration & Easing */}
                  <div className="space-y-3 rounded-xl bg-[#131C31]/75 border border-slate-400/15 p-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300">
                          {t("animDurationLabel")}
                        </span>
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
                        {t("animEasingLabel")}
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
                        {EASING_LIST.map((eVal) => (
                          <option
                            key={eVal}
                            value={eVal}
                            className="bg-[#131C31]"
                          >
                            {getLocalizedEasingLabel(eVal, lang)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Dynamic Animation Params */}
                  {animDesc && animDesc.inspectorFields.length > 0 && (
                    <div className="space-y-3.5 rounded-xl bg-[#131C31]/75 border border-slate-400/15 p-3">
                      <div className="text-xs font-semibold text-slate-200">
                        {t("animCustomParamsTitle")}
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
                    {t("waitCardTitle")}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {t("waitCardDesc")}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-200 block">
                  {t("waitLabelInput")}
                </label>
                <input
                  type="text"
                  value={selectedStep.label ?? ""}
                  onChange={(e) =>
                    updateStep(selectedStep.id, { label: e.target.value })
                  }
                  placeholder={t("waitLabelPlaceholder")}
                  className="w-full rounded-lg bg-[#0B1120] border border-slate-400/20 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-400"
                />
              </div>

              <div className="space-y-2 rounded-xl bg-[#131C31]/75 border border-slate-400/15 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">{t("waitDurationLabel")}</span>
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
                {t("noAnimSelectedTitle")}
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {t("noAnimSelectedDesc")}
              </p>
            </div>
          ))}

        {/* TAB 3: SCENE SETTINGS */}
        {activeInspectorTab === "scene" && (
          <div className="space-y-4">
            <div className="space-y-3 rounded-xl bg-[#131C31]/75 border border-slate-400/15 p-3">
              <div className="text-xs font-semibold text-slate-200">
                {t("sceneBasicTitle")}
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-slate-400 block">
                  {t("sceneTitleField")}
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
                  {t("sceneDescField")}
                </label>
                <textarea
                  rows={2}
                  value={document.meta.description ?? ""}
                  onChange={(e) => updateMeta({ description: e.target.value })}
                  placeholder={t("sceneDescPlaceholder")}
                  className="w-full rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2.5 py-1.5 text-xs text-slate-100 outline-none resize-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-slate-400 block">
                  {t("sceneClassField")}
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
                {t("sceneAspectBgTitle")}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {aspectOptions.map((opt) => (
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
                  {t("sceneBgColorLabel")}
                </label>
                <ColorField
                  value={document.settings.backgroundColor}
                  onChange={(hex) => updateSettings({ backgroundColor: hex })}
                />
              </div>

              <div className="space-y-1 pt-1">
                <label className="text-[11px] text-slate-400 block">
                  {t("sceneDefaultFontLabel")}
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
                  placeholder={t("sceneFontPlaceholder")}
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
