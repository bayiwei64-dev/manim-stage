import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronRight,
  Minus,
  MoreHorizontal,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  animationRegistry,
  checkMoveActionToPrevious,
  objectRegistry,
  type EasingType,
  type PlayStep,
  type TimelineAction,
} from "../../core";
import {
  getFriendlyAnimName,
  getFriendlyEasingLabel,
  getLocalizedEasingLabel,
  useI18n,
} from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import {
  Button,
  Chip,
  IconButton,
  MenuItem,
  Popover,
  Toggle,
} from "../common";
import { DynamicField } from "../Inspector/DynamicField";
import { getCompatibleAnimsForObject } from "../Storyboard/animCompat";
import { FloatingCard } from "./FloatingCard";
import { EASING_LIST } from "./inspectorLogic";

export interface ActionCardProps {
  step: PlayStep;
  action: TimelineAction;
  shotNumber: number;
  width: number;
  maxHeight: number;
  tail: "left" | "right" | "bottom" | "none";
  tailOffset: number;
  onClose: () => void;
  style?: React.CSSProperties;
  className?: string;
}

const DURATION_PRESETS = [0.5, 1, 2] as const;
const PRIMARY_RHYTHMS: EasingType[] = ["linear", "smooth", "rush_from"];
const EXTRA_RHYTHMS: EasingType[] = ["rush_into", "there_and_back"];

function EasingCurveSvg({ easing }: { easing: EasingType }) {
  const path =
    easing === "linear"
      ? "M 2 12 L 18 2"
      : easing === "smooth"
      ? "M 2 12 C 8 12, 12 2, 18 2"
      : easing === "rush_from"
      ? "M 2 12 C 4 3, 10 2, 18 2"
      : easing === "rush_into"
      ? "M 2 12 C 10 12, 16 10, 18 2"
      : "M 2 12 C 6 2, 14 2, 18 12";
  return (
    <svg
      width="20"
      height="14"
      viewBox="0 0 20 14"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d={path}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export const ActionCard: React.FC<ActionCardProps> = ({
  step,
  action,
  shotNumber,
  width,
  maxHeight,
  tail,
  tailOffset,
  onClose,
  style,
  className,
}) => {
  const { lang, t } = useI18n();
  const document = useSceneStore((s) => s.document);
  const updateAction = useSceneStore((s) => s.updateAction);
  const updateActionParam = useSceneStore((s) => s.updateActionParam);
  const deleteAction = useSceneStore((s) => s.deleteAction);
  const moveActionToStep = useSceneStore((s) => s.moveActionToStep);

  const isPlayground = useWorkbenchStore((s) => s.isPlayground);
  const renderStatus = useWorkbenchStore((s) => s.renderStatus);
  const selectAction = useWorkbenchStore((s) => s.selectAction);
  const selectStep = useWorkbenchStore((s) => s.selectStep);
  const renderStepPreview = useWorkbenchStore((s) => s.renderStepPreview);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const [moreOpen, setMoreOpen] = useState(false);
  const [extraRhythmOpen, setExtraRhythmOpen] = useState(false);
  const moreRhythmBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setMoreOpen(false);
    setExtraRhythmOpen(false);
  }, [action.id]);

  const targetObj = useMemo(
    () => document.objects.find((o) => o.id === action.objectId) ?? null,
    [document.objects, action.objectId]
  );

  const animDesc = animationRegistry[action.type];
  const compatibleAnims = useMemo(
    () => getCompatibleAnimsForObject(targetObj),
    [targetObj]
  );

  const movePrevCheck = useMemo(
    () => checkMoveActionToPrevious(document, step.id, action.id),
    [document, step.id, action.id]
  );

  const isParallelNow = step.actions.length > 1;
  const togetherDisabled = !isParallelNow && !movePrevCheck.canMove;
  const togetherDisabledTip =
    !isParallelNow && movePrevCheck.reason === "duplicate_object"
      ? t("actionPrevDuplicateTip")
      : !isParallelNow && movePrevCheck.reason === "no_earlier_play_step"
      ? lang === "en"
        ? "This is already the first shot"
        : "这已经是第 1 幕了"
      : undefined;

  const isRendering = renderStatus === "queued" || renderStatus === "running";
  const canStepPreview = !isPlayground && !isRendering && !step.disabled;

  const friendlyAnim = getFriendlyAnimName(action.type, lang);
  const title = targetObj
    ? `${targetObj.name} · ${friendlyAnim}`
    : friendlyAnim;

  const otherCount = Math.max(0, step.actions.length - 1);
  const subtitle =
    otherCount > 0
      ? t("actionCardSub", { n: shotNumber, k: otherCount })
      : t("actionCardSubSolo", { n: shotNumber });

  const stepDuration = (delta: number) => {
    const next = Math.round(
      Math.max(0.1, Math.min(30, action.runTime + delta)) * 10
    ) / 10;
    updateAction(step.id, action.id, { runTime: next });
  };

  const handleToggleTogether = (wantParallel: boolean) => {
    if (wantParallel && !isParallelNow) {
      const res = moveActionToStep(step.id, action.id, { kind: "previous" }, lang);
      if (res.moved && res.targetStepId) {
        selectAction(res.targetStepId, res.actionId);
      } else if (res.reason === "duplicate_object") {
        showToast(t("actionPrevDuplicateTip"), "warning");
      }
    } else if (!wantParallel && isParallelNow) {
      const res = moveActionToStep(step.id, action.id, { kind: "newAfter" }, lang);
      if (res.moved && res.targetStepId) {
        selectAction(res.targetStepId, res.actionId);
      }
    }
  };

  const handleTargetChange = (nextObjectId: string) => {
    const nextObj = document.objects.find((o) => o.id === nextObjectId) ?? null;
    const isNextNonVisual = Boolean(
      nextObj && objectRegistry[nextObj.type]?.isNonVisual
    );
    if (isNextNonVisual && action.type !== "set_value") {
      updateAction(step.id, action.id, {
        objectId: nextObjectId,
        type: "set_value",
      });
    } else if (!isNextNonVisual && action.type === "set_value") {
      updateAction(step.id, action.id, {
        objectId: nextObjectId,
        type: "fade_in",
      });
    } else {
      updateAction(step.id, action.id, { objectId: nextObjectId });
    }
  };

  const handleDelete = () => {
    deleteAction(step.id, action.id);
    selectStep(step.id);
  };

  const isExtraRhythmActive = EXTRA_RHYTHMS.includes(action.easing);

  return (
    <FloatingCard
      title={title}
      subtitle={subtitle}
      icon={<Sparkles className="w-[18px] h-[18px]" />}
      iconTileClass="bg-sky2-50 text-sky2-700"
      width={width}
      maxHeight={maxHeight}
      tail={tail}
      tailOffset={tailOffset}
      onClose={onClose}
      style={style}
      className={className}
    >
      {/* 1. Duration stepper + quick chips */}
      <div className="space-y-1.5">
        <div className="text-[12px] font-bold text-ms-ink">
          {t("actionDuration")}
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="inline-flex items-center rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line overflow-hidden">
            <button
              type="button"
              onClick={() => stepDuration(-0.1)}
              aria-label={lang === "en" ? "Decrease duration" : "减少时长"}
              className="w-8 h-8 flex items-center justify-center text-ms-muted hover:text-ms-ink hover:bg-primary-25 transition-colors"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <div className="px-2 flex items-center gap-0.5">
              <input
                type="number"
                min={0.1}
                max={30}
                step={0.1}
                value={action.runTime}
                aria-label={t("actionDuration")}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (!Number.isNaN(v) && v >= 0.1) {
                    updateAction(step.id, action.id, { runTime: v });
                  }
                }}
                className="w-11 bg-transparent text-center text-[13px] font-bold font-mono tabular-nums text-ms-ink outline-none"
              />
              <span className="text-[11.5px] text-ms-muted">
                {lang === "en" ? "s" : "秒"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => stepDuration(0.1)}
              aria-label={lang === "en" ? "Increase duration" : "增加时长"}
              className="w-8 h-8 flex items-center justify-center text-ms-muted hover:text-ms-ink hover:bg-primary-25 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1 ml-auto">
            {DURATION_PRESETS.map((preset) => (
              <Chip
                key={preset}
                active={Math.abs(action.runTime - preset) < 0.01}
                onClick={() =>
                  updateAction(step.id, action.id, { runTime: preset })
                }
              >
                {preset}
              </Chip>
            ))}
          </div>
        </div>
      </div>

      {/* 2. Friendly Rhythm / Pace chips + More popover */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-bold text-ms-ink">
            {t("actionRhythm")}
          </span>
          <Popover
            open={extraRhythmOpen}
            onClose={() => setExtraRhythmOpen(false)}
            placement="bottom-end"
            width={172}
            panelClassName="p-1.5"
            trigger={
              <button
                ref={moreRhythmBtnRef}
                type="button"
                onClick={() => setExtraRhythmOpen((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold transition-colors ${
                  isExtraRhythmActive
                    ? "bg-primary-50 text-primary-700 border border-primary-ring"
                    : "text-ms-muted hover:text-primary-600 hover:bg-primary-25"
                }`}
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
                {isExtraRhythmActive
                  ? getFriendlyEasingLabel(action.easing, lang)
                  : t("actionMoreRhythm")}
              </button>
            }
          >
            {EXTRA_RHYTHMS.map((easing) => (
              <MenuItem
                key={easing}
                icon={<EasingCurveSvg easing={easing} />}
                active={action.easing === easing}
                onClick={() => {
                  updateAction(step.id, action.id, { easing });
                  setExtraRhythmOpen(false);
                }}
              >
                {getFriendlyEasingLabel(easing, lang)}
              </MenuItem>
            ))}
          </Popover>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {PRIMARY_RHYTHMS.map((easing) => {
            const active = action.easing === easing;
            return (
              <button
                key={easing}
                type="button"
                onClick={() => updateAction(step.id, action.id, { easing })}
                className={`flex flex-col items-center justify-center gap-1 py-2 px-1.5 rounded-ms-sm border-[1.5px] transition-all ${
                  active
                    ? "bg-primary-50 border-primary text-primary-700 font-bold shadow-sm"
                    : "bg-ms-sunken border-ms-line text-ms-muted hover:bg-primary-25 hover:text-ms-ink font-semibold"
                }`}
              >
                <EasingCurveSvg easing={easing} />
                <span className="text-[11.5px] leading-tight">
                  {getFriendlyEasingLabel(easing, lang)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Parallel toggle: Play with previous animation */}
      <div
        title={togetherDisabledTip}
        className={`flex items-center justify-between gap-3 rounded-ms-sm px-3 py-2.5 border ${
          isParallelNow
            ? "bg-primary-25/70 border-primary-ring"
            : "bg-ms-sunken border-ms-line"
        } ${togetherDisabled ? "opacity-60" : ""}`}
      >
        <div className="min-w-0">
          <div className="text-[12.5px] font-bold text-ms-ink leading-snug">
            {t("actionTogether")}
          </div>
          <div className="text-[11px] text-ms-muted leading-snug mt-0.5">
            {togetherDisabledTip ?? t("actionTogetherSub")}
          </div>
        </div>
        <Toggle
          checked={isParallelNow}
          disabled={togetherDisabled}
          aria-label={t("actionTogether")}
          onChange={handleToggleTogether}
        />
      </div>

      {/* 4. Quick Action Bar: Preview shot + Delete */}
      <div className="flex items-center gap-2">
        <Button
          variant="soft"
          size="sm"
          disabled={!canStepPreview}
          title={
            isPlayground
              ? t("stagePlaygroundBanner")
              : step.disabled
              ? t("shotBadgeSkipped")
              : t("actionPreviewShot")
          }
          onClick={() => void renderStepPreview(step.id)}
          icon={<Play className="w-3.5 h-3.5 fill-current" />}
          className="flex-1"
        >
          {t("actionPreviewShot")}
        </Button>

        <IconButton
          label={t("shotMenuDelete")}
          size="sm"
          tone="danger"
          onClick={handleDelete}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </IconButton>
      </div>

      {/* 5. Expandable "More settings >" Accordion */}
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
          <div className="mt-2.5 space-y-3 pb-1">
            {/* Change animation type */}
            <div className="space-y-1">
              <label className="text-[12px] font-bold text-ms-ink block">
                {t("actionChangeAnim")}
              </label>
              <select
                value={action.type}
                onChange={(e) =>
                  updateAction(step.id, action.id, {
                    type: e.target.value as TimelineAction["type"],
                  })
                }
                className="w-full rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus:border-primary focus:bg-ms-surface px-2.5 py-1.5 text-xs text-ms-ink outline-none"
              >
                {compatibleAnims.map((a) => (
                  <option
                    key={a.type}
                    value={a.type}
                    className="bg-white text-ms-ink"
                  >
                    {getFriendlyAnimName(a.type, lang)}
                  </option>
                ))}
              </select>
            </div>

            {/* Change target object */}
            <div className="space-y-1">
              <label className="text-[12px] font-bold text-ms-ink block">
                {t("actionChangeTarget")}
              </label>
              <select
                value={action.objectId}
                onChange={(e) => handleTargetChange(e.target.value)}
                className="w-full rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus:border-primary focus:bg-ms-surface px-2.5 py-1.5 text-xs text-ms-ink outline-none"
              >
                {document.objects.map((o) => (
                  <option
                    key={o.id}
                    value={o.id}
                    className="bg-white text-ms-ink"
                  >
                    {o.name} ({o.varName})
                  </option>
                ))}
              </select>
            </div>

            {/* Full easing curve selector */}
            <div className="space-y-1">
              <label className="text-[12px] font-bold text-ms-ink block">
                {t("actionEasingCurve")}
              </label>
              <select
                value={action.easing}
                onChange={(e) =>
                  updateAction(step.id, action.id, {
                    easing: e.target.value as EasingType,
                  })
                }
                className="w-full rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus:border-primary focus:bg-ms-surface px-2.5 py-1.5 text-xs text-ms-ink outline-none"
              >
                {EASING_LIST.map((ea) => (
                  <option key={ea} value={ea} className="bg-white text-ms-ink">
                    {getLocalizedEasingLabel(ea, lang)}
                  </option>
                ))}
              </select>
            </div>

            {/* Animation-specific custom params */}
            {(animDesc?.inspectorFields ?? []).map((field) => (
              <DynamicField
                key={field.key}
                field={field}
                value={action.params[field.key]}
                onChange={(val) =>
                  updateActionParam(step.id, action.id, field.key, val)
                }
                allObjects={document.objects}
                excludeObjectId={action.objectId}
              />
            ))}
          </div>
        )}
      </div>
    </FloatingCard>
  );
};
