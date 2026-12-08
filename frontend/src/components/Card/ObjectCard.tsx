import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronRight,
  Film,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  objectRegistry,
  type Diagnostic,
  type InspectorFieldSpec,
  type MathTexObject,
  type SceneObject,
} from "../../core";
import {
  getFriendlyAnimName,
  getFriendlyBlockName,
  getLocalizedDiagnostic,
  useI18n,
} from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { Button, IconButton, IconByName } from "../common";
import { ColorField } from "../Inspector/ColorField";
import { DynamicField } from "../Inspector/DynamicField";
import { FormulaDeriveWizard } from "../Inspector/FormulaDeriveWizard";
import { PlacementEditor } from "../Inspector/PlacementEditor";
import { getBasicPropKeys, OBJECT_VISUAL_BADGES } from "./basicFields";
import { FloatingCard } from "./FloatingCard";
import {
  findLinkedMorphPartner,
  shouldShowObjectField,
  useDeriveConfirm,
  useSmartMatch,
} from "./inspectorLogic";

export interface ObjectCardProps {
  object: SceneObject;
  diagnostics: Diagnostic[];
  width: number;
  maxHeight: number;
  tail: "left" | "right" | "bottom" | "none";
  tailOffset: number;
  /** Incremented when user clicks "Show me where" on ErrorCard to highlight & focus offending field */
  focusErrorNonce?: number;
  hasRenderErrorOnObject?: boolean;
  onClose: () => void;
  style?: React.CSSProperties;
  className?: string;
}

export const ObjectCard: React.FC<ObjectCardProps> = ({
  object,
  diagnostics,
  width,
  maxHeight,
  tail,
  tailOffset,
  focusErrorNonce = 0,
  hasRenderErrorOnObject = false,
  onClose,
  style,
  className,
}) => {
  const { lang, t } = useI18n();
  const document = useSceneStore((s) => s.document);
  const updateObjectMeta = useSceneStore((s) => s.updateObjectMeta);
  const updateObjectStyle = useSceneStore((s) => s.updateObjectStyle);
  const updateObjectProp = useSceneStore((s) => s.updateObjectProp);
  const updateObjectPlacement = useSceneStore((s) => s.updateObjectPlacement);
  const deleteObject = useSceneStore((s) => s.deleteObject);
  const addQuickAnimationForObject = useSceneStore(
    (s) => s.addQuickAnimationForObject
  );

  const deriveTargetObjectId = useWorkbenchStore((s) => s.deriveTargetObjectId);
  const openDeriveWizard = useWorkbenchStore((s) => s.openDeriveWizard);
  const setActiveStep = useWorkbenchStore((s) => s.setActiveStep);
  const selectAction = useWorkbenchStore((s) => s.selectAction);
  const selectSettings = useWorkbenchStore((s) => s.selectSettings);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const handleConfirmDerive = useDeriveConfirm();
  const handleSmartMatch = useSmartMatch();

  const [moreOpen, setMoreOpen] = useState(false);
  const latexInputRef = useRef<HTMLTextAreaElement | null>(null);

  // Reset accordion when switching selected object
  useEffect(() => {
    setMoreOpen(false);
  }, [object.id]);

  // Scroll & focus LaTeX textarea when located from ErrorCard
  useEffect(() => {
    if (focusErrorNonce > 0 && object.type === "math_tex") {
      requestAnimationFrame(() => {
        const el = latexInputRef.current;
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          el.focus();
        }
      });
    }
  }, [focusErrorNonce, object.type]);

  const descriptor = objectRegistry[object.type];
  const isNonVisual = Boolean(descriptor?.isNonVisual);
  const badge = OBJECT_VISUAL_BADGES[object.type];

  // Find first shot number where this object enters + all linked timeline actions
  const { firstShotNum, linkedActions } = useMemo(() => {
    let shotIdx = 0;
    let firstShot: number | null = null;
    const actions: Array<{
      stepId: string;
      shotNum: number;
      actionId: string;
      type: SceneObject extends never ? never : string;
      runTime: number;
    }> = [];

    for (const step of document.timeline) {
      if (step.kind !== "play") continue;
      shotIdx += 1;
      for (const act of step.actions) {
        const matches =
          act.objectId === object.id ||
          (typeof act.params?.toObjectId === "string" &&
            act.params.toObjectId === object.id);
        if (matches) {
          if (firstShot === null) firstShot = shotIdx;
          actions.push({
            stepId: step.id,
            shotNum: shotIdx,
            actionId: act.id,
            type: act.type,
            runTime: act.runTime,
          });
        }
      }
    }
    return { firstShotNum: firstShot, linkedActions: actions };
  }, [document.timeline, object.id]);

  const objectDiags = useMemo(
    () => diagnostics.filter((d) => d.nodeId === object.id),
    [diagnostics, object.id]
  );

  const linkedPartner = useMemo(
    () => findLinkedMorphPartner(object, document),
    [object, document]
  );

  const basicKeys = useMemo(() => new Set(getBasicPropKeys(object)), [object]);
  const allVisibleFields = useMemo<InspectorFieldSpec[]>(
    () =>
      (descriptor?.inspectorFields ?? []).filter((f) =>
        shouldShowObjectField(object, f)
      ),
    [descriptor, object]
  );

  const basicFields = useMemo(
    () => allVisibleFields.filter((f) => basicKeys.has(f.key)),
    [allVisibleFields, basicKeys]
  );

  const extraFields = useMemo(
    () =>
      allVisibleFields.filter(
        (f) => !basicKeys.has(f.key) && f.key !== "substringsToIsolate"
      ),
    [allVisibleFields, basicKeys]
  );

  const isolateField = useMemo(
    () =>
      object.type === "math_tex"
        ? allVisibleFields.find((f) => f.key === "substringsToIsolate") ?? null
        : null,
    [allVisibleFields, object.type]
  );

  const trackers = useMemo(
    () => document.objects.filter((o) => o.type === "value_tracker"),
    [document.objects]
  );

  const friendlyType = getFriendlyBlockName(object.type, lang);
  const subtitle = firstShotNum
    ? `${friendlyType} · ${t("cardEntersInShot", { n: firstShotNum })}`
    : friendlyType;

  const propsRecord = object.props as unknown as Record<string, unknown>;

  const handleDeleteWithUndo = () => {
    const name = object.name;
    deleteObject(object.id);
    selectSettings();
    showToast(t("toastDeletedUndo", { name }), "info", {
      label: t("toastUndoAction"),
      onClick: () => {
        useSceneStore.temporal.getState().undo();
      },
    });
  };

  const handleMakeTrackerMove = () => {
    const res = addQuickAnimationForObject(object.id, "set_value", lang);
    if (res) {
      selectAction(res.stepId, res.actionId);
      setActiveStep(2, "user");
      showToast(
        t("toastQuickAnimAdded", {
          label: getFriendlyAnimName("set_value", lang),
        }),
        "success"
      );
    }
  };

  const isDeriving =
    deriveTargetObjectId === object.id && object.type === "math_tex";

  return (
    <FloatingCard
      title={object.name}
      subtitle={subtitle}
      icon={<IconByName name={badge.iconName} className="w-[18px] h-[18px]" />}
      iconTileClass={`${badge.tileBgClass} ${badge.tileTextClass}`}
      width={width}
      maxHeight={maxHeight}
      tail={tail}
      tailOffset={tailOffset}
      onClose={onClose}
      style={style}
      className={className}
    >
      {/* Inline Formula Derivation Wizard when active */}
      {isDeriving ? (
        <FormulaDeriveWizard
          sourceObject={object as MathTexObject}
          onConfirm={(newLatex) =>
            handleConfirmDerive(object as MathTexObject, newLatex)
          }
          onCancel={() => openDeriveWizard(null)}
        />
      ) : (
        <>
          {/* Inline Diagnostics Strip */}
          {objectDiags.length > 0 && (
            <div className="space-y-1.5">
              {objectDiags.map((d, idx) => (
                <div
                  key={`${d.code}_${idx}`}
                  className={`flex items-start gap-2 px-2.5 py-2 rounded-ms-sm text-[11.5px] leading-snug border ${
                    d.severity === "error"
                      ? "bg-rose2-50 text-rose2-700 border-rose2/35"
                      : "bg-sun-50 text-sun-800 border-sun/45"
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{getLocalizedDiagnostic(d, lang)}</span>
                </div>
              ))}
            </div>
          )}

          {/* Friendly non-visual note for ValueTracker */}
          {object.type === "value_tracker" && (
            <div className="rounded-ms-sm bg-sun-50 border border-sun/35 px-3 py-2 text-[11.5px] text-sun-800 leading-relaxed">
              {t("cardTrackerNote")}
            </div>
          )}

          {/* Compact Color Swatch Row (all visual objects) */}
          {!isNonVisual && (
            <div className="space-y-1.5">
              <div className="text-[12px] font-bold text-ms-ink">
                {t("cardColor")}
              </div>
              <ColorField
                value={object.style.color}
                onChange={(hex) => updateObjectStyle(object.id, { color: hex })}
                compact
                ariaLabel={t("cardColor")}
              />
            </div>
          )}

          {/* Bespoke Area Basic Layout matching step1.png */}
          {object.type === "area" ? (
            <div className="space-y-3">
              {/* Opacity slider with live % */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[12px] font-bold text-ms-ink">
                    {t("cardOpacity")}
                  </label>
                  <span className="text-[12px] font-bold tabular-nums text-primary-600">
                    {Math.round((object.props.opacity ?? 0.35) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={0.95}
                  step={0.05}
                  value={object.props.opacity ?? 0.35}
                  onChange={(e) =>
                    updateObjectProp(object.id, "opacity", Number(e.target.value))
                  }
                  aria-label={t("cardOpacity")}
                  className="w-full ms-slider"
                />
              </div>

              {/* Area range: From x / To x */}
              <div className="space-y-1.5">
                <div className="text-[12px] font-bold text-ms-ink">
                  {t("cardAreaRange")}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <span className="text-[11px] font-medium text-ms-muted block">
                      {t("cardFromX")}
                    </span>
                    <input
                      type="number"
                      step={0.1}
                      value={object.props.xMin}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (!Number.isNaN(v)) {
                          updateObjectProp(object.id, "xMin", v);
                        }
                      }}
                      className="w-full rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus:border-primary focus:bg-ms-surface px-2.5 py-1.5 text-xs font-mono tabular-nums text-ms-ink outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] font-medium text-ms-muted block">
                      {t("cardToX")}
                    </span>
                    <input
                      type="number"
                      step={0.1}
                      disabled={Boolean(object.props.trackerId)}
                      value={object.props.xMax}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (!Number.isNaN(v)) {
                          updateObjectProp(object.id, "xMax", v);
                        }
                      }}
                      title={
                        object.props.trackerId
                          ? lang === "en"
                            ? "Driven by selected slider"
                            : "由下方滑块自动驱动"
                          : undefined
                      }
                      className="w-full rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus:border-primary focus:bg-ms-surface px-2.5 py-1.5 text-xs font-mono tabular-nums text-ms-ink outline-none disabled:opacity-50"
                    />
                  </div>
                </div>
              </div>

              {/* Follow a slider (ValueTracker picker) */}
              <div className="space-y-1.5">
                <label className="text-[12px] font-bold text-ms-ink block">
                  {t("cardFollowSlider")}
                </label>
                <select
                  value={object.props.trackerId ?? ""}
                  onChange={(e) =>
                    updateObjectProp(object.id, "trackerId", e.target.value)
                  }
                  className="w-full rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus:border-primary focus:bg-ms-surface px-2.5 py-1.5 text-[12.5px] text-ms-ink outline-none"
                >
                  <option value="" className="bg-white text-ms-muted">
                    {t("objectRefEmptyOptional")}
                  </option>
                  {trackers.map((tr) => (
                    <option
                      key={tr.id}
                      value={tr.id}
                      className="bg-white text-ms-ink"
                    >
                      {tr.name} ({tr.props.initialValue})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            /* Curated Basic Fields for all other 13 ObjectTypes */
            <div className="space-y-3">
              {basicFields.map((field) => (
                <DynamicField
                  key={field.key}
                  field={field}
                  value={propsRecord[field.key]}
                  onChange={(val) => updateObjectProp(object.id, field.key, val)}
                  allObjects={document.objects}
                  excludeObjectId={object.id}
                  compact
                  hasError={
                    hasRenderErrorOnObject &&
                    (field.type === "latex" || field.type === "expression")
                  }
                  latexInputRef={
                    field.type === "latex" ? latexInputRef : undefined
                  }
                />
              ))}
            </div>
          )}

          {/* Quick Actions Bar */}
          <div className="flex items-center gap-1.5 pt-1">
            {object.type === "value_tracker" ? (
              <Button
                variant="primary"
                size="sm"
                onClick={handleMakeTrackerMove}
                className="flex-1"
                icon={<Film className="w-3.5 h-3.5" />}
              >
                {t("cardMakeItMove")}
              </Button>
            ) : object.type === "math_tex" ? (
              <>
                <Button
                  variant="soft"
                  size="sm"
                  onClick={() => openDeriveWizard(object.id)}
                  className="flex-1"
                  icon={<Sparkles className="w-3.5 h-3.5" />}
                >
                  {t("cardDerive")}
                </Button>
                <Button
                  variant="line"
                  size="sm"
                  onClick={() => setActiveStep(2, "user")}
                  icon={<Plus className="w-3.5 h-3.5" />}
                >
                  {t("railAnimate")}
                </Button>
              </>
            ) : (
              <Button
                variant="soft"
                size="sm"
                onClick={() => setActiveStep(2, "user")}
                className="flex-1"
              >
                {t("cardAddAnim")}
              </Button>
            )}

            <IconButton
              label={t("outlinerDeleteTooltip")}
              size="sm"
              tone="danger"
              onClick={handleDeleteWithUndo}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </IconButton>
          </div>

          {/* Expandable "More settings >" Accordion */}
          <div className="pt-1 border-t border-ms-line/80">
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              className="w-full flex items-center justify-between py-1 text-[12.5px] font-bold text-primary-600 hover:text-primary-700 transition-colors"
            >
              <span>{t("cardMoreSettings")}</span>
              <ChevronRight
                className={`w-4 h-4 transition-transform duration-150 ${
                  moreOpen ? "rotate-90" : ""
                }`}
              />
            </button>

            {moreOpen && (
              <div className="mt-2.5 space-y-4 pb-1">
                {/* 1. Position (PlacementEditor) */}
                {descriptor?.supportsPlacement && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-ms-faint">
                      {t("cardSectionPosition")}
                    </div>
                    <PlacementEditor
                      placement={object.placement}
                      currentObjectId={object.id}
                      allObjects={document.objects}
                      aspectRatio={document.settings.aspectRatio}
                      onChange={(next) => updateObjectPlacement(object.id, next)}
                    />
                  </div>
                )}

                {/* 2. Style (Full color + opacity) */}
                {!isNonVisual && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-ms-faint">
                      {t("cardSectionStyle")}
                    </div>
                    <ColorField
                      value={object.style.color}
                      onChange={(hex) =>
                        updateObjectStyle(object.id, { color: hex })
                      }
                    />
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11.5px]">
                        <span className="font-medium text-ms-muted">
                          {t("opacityLabel")}
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-primary-600">
                          {Math.round(object.style.opacity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.05}
                        max={1}
                        step={0.05}
                        value={object.style.opacity}
                        onChange={(e) =>
                          updateObjectStyle(object.id, {
                            opacity: Number(e.target.value),
                          })
                        }
                        className="w-full ms-slider"
                      />
                    </div>
                  </div>
                )}

                {/* 3. All remaining properties */}
                {extraFields.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-ms-faint">
                      {t("cardSectionAll")}
                    </div>
                    {extraFields.map((field) => (
                      <DynamicField
                        key={field.key}
                        field={field}
                        value={propsRecord[field.key]}
                        onChange={(val) =>
                          updateObjectProp(object.id, field.key, val)
                        }
                        allObjects={document.objects}
                        excludeObjectId={object.id}
                      />
                    ))}
                  </div>
                )}

                {/* 4. Linked Animations */}
                {linkedActions.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-ms-faint">
                      {t("cardSectionAnims")}
                    </div>
                    <div className="space-y-1">
                      {linkedActions.map((la) => (
                        <button
                          key={la.actionId}
                          type="button"
                          onClick={() => {
                            selectAction(la.stepId, la.actionId);
                            setActiveStep(2, "user");
                          }}
                          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-ms-sm bg-ms-sunken hover:bg-primary-25 border border-ms-line hover:border-primary-ring text-left transition-colors"
                        >
                          <span className="text-[12px] font-semibold text-ms-ink truncate">
                            {t("storyboardShotN", { n: la.shotNum })} ·{" "}
                            {getFriendlyAnimName(la.type as never, lang)}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-ms-muted shrink-0 ml-2">
                            {la.runTime.toFixed(1)}s
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* 5. Advanced: name, varName, substringsToIsolate + Smart Match */}
                <div className="space-y-2.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-ms-faint">
                    {t("cardSectionAdvanced")}
                  </div>
                  <div className="space-y-1">
                    <label className="text-[12px] font-bold text-ms-ink block">
                      {t("displayNameLabel")}
                    </label>
                    <input
                      type="text"
                      value={object.name}
                      onChange={(e) =>
                        updateObjectMeta(object.id, { name: e.target.value })
                      }
                      className="w-full rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus:border-primary focus:bg-ms-surface px-2.5 py-1.5 text-xs text-ms-ink outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[12px] font-bold text-ms-ink block">
                      {t("pyVarNameLabel")}
                    </label>
                    <input
                      type="text"
                      value={object.varName}
                      onChange={(e) =>
                        updateObjectMeta(object.id, { varName: e.target.value })
                      }
                      spellCheck={false}
                      className="w-full rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus:border-primary focus:bg-ms-surface px-2.5 py-1.5 text-xs font-mono text-ms-ink outline-none"
                    />
                  </div>

                  {isolateField && object.type === "math_tex" && (
                    <DynamicField
                      field={isolateField}
                      value={object.props.substringsToIsolate}
                      onChange={(val) =>
                        updateObjectProp(object.id, "substringsToIsolate", val)
                      }
                      allObjects={document.objects}
                      excludeObjectId={object.id}
                      onSmartMatch={
                        linkedPartner
                          ? () => handleSmartMatch(object, linkedPartner)
                          : undefined
                      }
                    />
                  )}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </FloatingCard>
  );
};
