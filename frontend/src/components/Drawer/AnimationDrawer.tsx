import React, { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Eraser,
  Layers,
  Pause,
  Plus,
} from "lucide-react";
import {
  getActiveVisualObjectIdsAtEnd,
  objectRegistry,
  type AnimationType,
  type SceneObject,
} from "../../core";
import { getFriendlyAnimName, getFriendlyBlockName, useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import { Button, Popover, Segmented } from "../common";
import { getCompatibleAnimsForObject } from "../Storyboard/animCompat";
import { AnimArt } from "./art/AnimArt";
import { BlockArt } from "./art/BlockArt";
import { ANIM_MONO_HINT, ANIM_TABS, type AnimTabId } from "./animGroups";

/**
 * Step ② AnimationDrawer (§5.8; design-a/index.html L494-512).
 * Target picker, 4 category tabs filtered by object compatibility, Alt+click
 * parallel insertion with duplicate guard, pacing tools, and formula derive CTA.
 */
export const AnimationDrawer: React.FC = () => {
  const { lang, t } = useI18n();
  const document = useSceneStore((s) => s.document);
  const objects = document.objects;
  const timeline = document.timeline;

  const addQuickAnimationForObject = useSceneStore(
    (s) => s.addQuickAnimationForObject
  );
  const addActionToStep = useSceneStore((s) => s.addActionToStep);
  const addWaitStep = useSceneStore((s) => s.addWaitStep);
  const addClearStageStep = useSceneStore((s) => s.addClearStageStep);

  const selection = useWorkbenchStore((s) => s.selection);
  const selectObject = useWorkbenchStore((s) => s.selectObject);
  const selectAction = useWorkbenchStore((s) => s.selectAction);
  const selectStep = useWorkbenchStore((s) => s.selectStep);
  const openDeriveWizard = useWorkbenchStore((s) => s.openDeriveWizard);
  const setDrawerPanel = useWorkbenchStore((s) => s.setDrawerPanel);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const [activeTab, setActiveTab] = useState<AnimTabId>("enter");
  const [pickerOpen, setPickerOpen] = useState(false);

  // Resolve active action (for card highlight) and active target object
  const { targetObject, selectedActionType, selectedStepId } = useMemo(() => {
    let target: SceneObject | null = null;
    let actType: AnimationType | null = null;
    let stepId: string | null = null;

    if (selection.kind === "object") {
      target = objects.find((o) => o.id === selection.objectId) ?? null;
    } else if (selection.kind === "action") {
      stepId = selection.stepId;
      const step = timeline.find((st) => st.id === selection.stepId);
      if (step && step.kind === "play") {
        const act = step.actions.find((a) => a.id === selection.actionId);
        if (act) {
          actType = act.type;
          target = objects.find((o) => o.id === act.objectId) ?? null;
        }
      }
    } else if (selection.kind === "step") {
      stepId = selection.stepId;
      const step = timeline.find((st) => st.id === selection.stepId);
      if (step && step.kind === "play" && step.actions.length > 0) {
        target = objects.find((o) => o.id === step.actions[0].objectId) ?? null;
      }
    }

    return {
      targetObject: target,
      selectedActionType: actType,
      selectedStepId: stepId,
    };
  }, [selection, objects, timeline]);

  const compatibleAnims = useMemo(
    () => getCompatibleAnimsForObject(targetObject),
    [targetObject]
  );

  const compatibleSet = useMemo(
    () => new Set<AnimationType>(compatibleAnims.map((a) => a.type)),
    [compatibleAnims]
  );

  const isNonVisualTarget = Boolean(
    targetObject && objectRegistry[targetObject.type]?.isNonVisual
  );

  const activeVisualIdsAtEnd = useMemo(
    () => getActiveVisualObjectIdsAtEnd(document),
    [document]
  );

  const visibleAnimTypes: AnimationType[] = useMemo(() => {
    if (!targetObject) return [];
    if (isNonVisualTarget) {
      return compatibleSet.has("set_value") ? ["set_value"] : [];
    }
    const tab = ANIM_TABS.find((tb) => tb.id === activeTab) ?? ANIM_TABS[0];
    return tab.types.filter((type) => compatibleSet.has(type));
  }, [targetObject, isNonVisualTarget, activeTab, compatibleSet]);

  const handleApplyAnim = (
    e: React.MouseEvent,
    animType: AnimationType
  ) => {
    if (!targetObject) return;
    const friendly = getFriendlyAnimName(animType, lang);

    // §5.8: Alt+click attempts to add in parallel to the selected play step
    if (e.altKey && selectedStepId) {
      const step = timeline.find((st) => st.id === selectedStepId);
      if (step && step.kind === "play") {
        const hasDuplicate = step.actions.some(
          (a) => a.objectId === targetObject.id
        );
        if (hasDuplicate) {
          showToast(t("animDuplicateInStepToast"), "warning");
        } else {
          const actionId = addActionToStep(
            selectedStepId,
            targetObject.id,
            animType
          );
          if (actionId) {
            selectAction(selectedStepId, actionId);
            showToast(t("toastQuickAnimAdded", { label: friendly }), "success");
            return;
          }
        }
      }
    }

    // Default: append a new step at the end
    const res = addQuickAnimationForObject(targetObject.id, animType, lang);
    if (!res) {
      showToast(t("toastQuickAnimUnsupported", { label: friendly }), "warning");
      return;
    }
    selectAction(res.stepId, res.actionId);
    showToast(t("toastQuickAnimAdded", { label: friendly }), "success");
  };

  const handleAddWait = () => {
    const stepId = addWaitStep(1, lang);
    selectStep(stepId);
  };

  const handleClearStage = () => {
    const res = addClearStageStep(lang);
    if (!res.added || !res.stepId) {
      showToast(t("toastClearStageEmpty"), "info");
      return;
    }
    selectStep(res.stepId);
    showToast(t("toastClearStageAdded", { count: res.count }), "success");
  };

  return (
    <aside className="h-full bg-ms-surface rounded-ms-xl shadow-ms-1 px-[18px] pt-5 pb-4 flex flex-col select-none">
      {/* Header */}
      <div className="shrink-0">
        <h2 className="text-[18px] font-extrabold text-ms-ink leading-tight">
          {t("drawerAnimTitle")}
        </h2>
        <p className="text-[13px] text-ms-muted mt-1 leading-snug">
          {t("drawerAnimSub")}
        </p>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 -mr-0.5">
        {/* Target object chip + dropdown */}
        {targetObject ? (
          <div className="mt-3.5">
            <Popover
              open={pickerOpen}
              onOpenChange={setPickerOpen}
              align="start"
              side="bottom"
              width="100%"
              className="w-full"
              aria-label={t("drawerAnimTarget")}
              trigger={
                <button
                  type="button"
                  onClick={() => setPickerOpen((prev) => !prev)}
                  className="w-full h-[46px] rounded-ms-md bg-sky2-50 hover:bg-[#DCE9FF] px-3 flex items-center gap-2.5 text-left transition-colors"
                >
                  <span className="w-7 h-7 rounded-[8px] bg-white grid place-items-center shrink-0">
                    <BlockArt type={targetObject.type} size="xs" />
                  </span>
                  <span className="flex-1 min-w-0 leading-tight">
                    <span className="block text-[14px] font-bold text-[#24467E] truncate">
                      {targetObject.name}
                    </span>
                    <span className="block text-[11.5px] font-medium text-[#4E6A99] truncate">
                      {t("drawerAnimTarget")}
                    </span>
                  </span>
                  <ChevronDown className="w-4 h-4 text-[#4E6A99] shrink-0" />
                </button>
              }
            >
              <div className="max-h-[240px] overflow-y-auto space-y-0.5">
                {objects.map((obj) => {
                  const selected = obj.id === targetObject.id;
                  return (
                    <button
                      key={obj.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      onClick={() => {
                        selectObject(obj.id);
                        setPickerOpen(false);
                      }}
                      className={`w-full px-2.5 py-2 rounded-[10px] flex items-center gap-2 text-left text-[13px] font-semibold transition-colors ${
                        selected
                          ? "bg-primary-25 text-primary-700"
                          : "text-ms-ink hover:bg-ms-sunken"
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: obj.style.color }}
                      />
                      <span className="flex-1 truncate">{obj.name}</span>
                      <span className="text-[11px] text-ms-faint">
                        {getFriendlyBlockName(obj.type, lang)}
                      </span>
                      {selected ? (
                        <Check className="w-3.5 h-3.5 text-primary-600 shrink-0" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </Popover>
          </div>
        ) : (
          <div className="mt-3.5 rounded-ms-lg border-[1.5px] border-dashed border-ms-line-strong bg-ms-surface-2 px-3 py-5 text-center">
            <p className="text-[13px] font-medium text-ms-muted leading-relaxed">
              {t("drawerAnimNoTarget")}
            </p>
            {objects.length > 0 ? (
              <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                <Button
                  variant="soft"
                  size="sm"
                  onClick={() => selectObject(objects[0].id)}
                >
                  {objects[0].name}
                </Button>
                <Button
                  variant="line"
                  size="sm"
                  icon={<Layers className="w-3.5 h-3.5" />}
                  onClick={() => setDrawerPanel("layers")}
                >
                  {t("railLayers")}
                </Button>
              </div>
            ) : null}
          </div>
        )}

        {/* Category tabs + animation cards */}
        {targetObject ? (
          <>
            {!isNonVisualTarget ? (
              <div className="mt-3.5">
                <Segmented<AnimTabId>
                  variant="tabs"
                  aria-label={t("drawerAnimTitle")}
                  value={activeTab}
                  onChange={setActiveTab}
                  options={ANIM_TABS.map((tb) => ({
                    value: tb.id,
                    label: t(tb.labelKey),
                  }))}
                />
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-3 mt-3.5">
              {visibleAnimTypes.map((animType) => {
                const isSelected = selectedActionType === animType;
                return (
                  <button
                    key={animType}
                    type="button"
                    onClick={(e) => handleApplyAnim(e, animType)}
                    title={`${getFriendlyAnimName(animType, lang)} (${ANIM_MONO_HINT[animType]})`}
                    className={`rounded-ms-lg border-[1.5px] px-2 pt-2 pb-2.5 text-center transition-all duration-fast ease-ms active:scale-[0.975] ${
                      isSelected
                        ? "border-primary-ring bg-primary-25 shadow-[0_0_0_3px_#F1EDFF]"
                        : "border-ms-line bg-ms-surface-2 hover:bg-ms-surface hover:border-primary-ring hover:shadow-ms-1"
                    }`}
                  >
                    <div
                      className={`h-[52px] rounded-[12px] grid place-items-center ${
                        isSelected ? "bg-ms-surface" : "bg-[#F7F2EC]"
                      }`}
                    >
                      <AnimArt type={animType} />
                    </div>
                    <div className="text-[13.5px] font-bold text-ms-ink mt-2 leading-tight truncate">
                      {getFriendlyAnimName(animType, lang)}
                    </div>
                    <div className="text-[10.5px] font-mono font-medium text-ms-faint mt-0.5 truncate">
                      {ANIM_MONO_HINT[animType]}
                    </div>
                  </button>
                );
              })}
            </div>

            <p className="mt-2.5 px-0.5 text-[11.5px] text-ms-faint leading-snug">
              {t("animAltHint")}
            </p>
          </>
        ) : null}

        {/* Pacing tools */}
        <div className="text-[12px] font-bold text-ms-faint tracking-[0.5px] uppercase mt-5 mb-2 px-0.5">
          {t("rhythmTools")}
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={handleAddWait}
            className="w-full rounded-[16px] border-[1.5px] border-ms-line bg-ms-surface-2 hover:bg-ms-surface hover:border-ms-line-strong px-3 py-2.5 flex items-center gap-3 text-left transition-all"
          >
            <span className="w-[34px] h-[34px] rounded-[11px] bg-sun-50 text-[#C48A12] grid place-items-center shrink-0">
              <Pause className="w-4 h-4 fill-current" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-[14px] font-bold text-ms-ink leading-tight">
                {t("rhythmWait")}
              </span>
              <span className="block text-[12px] text-ms-muted mt-0.5 truncate">
                {t("rhythmWaitSub")}
              </span>
            </span>
            <Plus className="w-4 h-4 text-ms-faint shrink-0" />
          </button>

          <button
            type="button"
            disabled={activeVisualIdsAtEnd.length === 0}
            title={
              activeVisualIdsAtEnd.length === 0
                ? t("toastClearStageEmpty")
                : t("rhythmClearSub")
            }
            onClick={handleClearStage}
            className="w-full rounded-[16px] border-[1.5px] border-ms-line bg-ms-surface-2 hover:bg-ms-surface hover:border-ms-line-strong px-3 py-2.5 flex items-center gap-3 text-left transition-all disabled:opacity-45 disabled:pointer-events-none"
          >
            <span className="w-[34px] h-[34px] rounded-[11px] bg-peach-50 text-peach-700 grid place-items-center shrink-0">
              <Eraser className="w-4 h-4" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-[14px] font-bold text-ms-ink leading-tight">
                {t("rhythmClear")}
              </span>
              <span className="block text-[12px] text-ms-muted mt-0.5 truncate">
                {t("rhythmClearSub")}
              </span>
            </span>
            <Plus className="w-4 h-4 text-ms-faint shrink-0" />
          </button>
        </div>
      </div>

      {/* Formula Derive Next entry (math_tex target only, per §5.8) */}
      {targetObject && targetObject.type === "math_tex" ? (
        <div className="shrink-0 pt-3">
          <button
            type="button"
            onClick={() => {
              selectObject(targetObject.id);
              openDeriveWizard(targetObject.id);
            }}
            className="w-full rounded-ms-lg bg-primary-25 hover:bg-primary-50 border border-primary-ring/60 p-3 flex items-center gap-3 text-left transition-colors"
          >
            <span className="w-[38px] h-[38px] rounded-ms-sm bg-ms-surface grid place-items-center shrink-0 shadow-ms-1">
              <BlockArt type="math_tex" size="xs" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-[13.5px] font-bold text-primary-700 leading-tight truncate">
                {t("deriveEntryTitle")}
              </span>
              <span className="block text-[11.5px] text-[#5E52A8] mt-0.5 truncate">
                {t("deriveEntrySub")}
              </span>
            </span>
            <ChevronRight className="w-4 h-4 text-primary-600 shrink-0" />
          </button>
        </div>
      ) : null}
    </aside>
  );
};
