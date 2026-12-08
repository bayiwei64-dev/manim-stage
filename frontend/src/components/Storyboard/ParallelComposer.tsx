import React, { useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import type { AnimationType, PlayStep } from "../../core";
import { getFriendlyAnimName, useI18n } from "../../i18n";
import { useSceneStore } from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import {
  getCompatibleAnimsForObject,
  getDefaultAnimForObject,
} from "./animCompat";

export interface ParallelComposerProps {
  step: PlayStep;
  onClose: () => void;
}

export const ParallelComposer: React.FC<ParallelComposerProps> = ({
  step,
  onClose,
}) => {
  const { lang, t } = useI18n();
  const objects = useSceneStore((s) => s.document.objects);
  const addActionToStep = useSceneStore((s) => s.addActionToStep);
  const selectAction = useWorkbenchStore((s) => s.selectAction);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const usedObjIds = useMemo(
    () => new Set(step.actions.map((a) => a.objectId)),
    [step.actions]
  );

  const availableObjects = useMemo(
    () => objects.filter((o) => !usedObjIds.has(o.id)),
    [objects, usedObjIds]
  );

  const initialObj = availableObjects[0] ?? objects[0] ?? null;
  const [objectId, setObjectId] = useState<string>(initialObj?.id ?? "");
  const [animType, setAnimType] = useState<AnimationType>(
    getDefaultAnimForObject(initialObj)
  );

  const selectedObj = useMemo(
    () => objects.find((o) => o.id === objectId) ?? null,
    [objects, objectId]
  );
  const compatibleAnims = useMemo(
    () => getCompatibleAnimsForObject(selectedObj),
    [selectedObj]
  );

  const handleObjectChange = (nextId: string) => {
    setObjectId(nextId);
    const obj = objects.find((o) => o.id === nextId) ?? null;
    const compat = getCompatibleAnimsForObject(obj);
    if (!compat.some((a) => a.type === animType)) {
      setAnimType(getDefaultAnimForObject(obj));
    }
  };

  const handleConfirm = () => {
    if (!objectId) return;
    if (usedObjIds.has(objectId)) {
      showToast(t("animDuplicateInStepToast"), "warning");
      return;
    }
    const newActId = addActionToStep(step.id, objectId, animType);
    if (newActId) {
      selectAction(step.id, newActId);
    }
    onClose();
  };

  return (
    <div
      className="rounded-ms-sm bg-primary-25/80 border border-primary-ring p-2 space-y-1.5"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <select
        value={objectId}
        onChange={(e) => handleObjectChange(e.target.value)}
        aria-label={t("actionChangeTarget")}
        className="w-full rounded-lg bg-ms-surface border border-ms-line px-2 py-1 text-[11.5px] text-ms-ink outline-none focus:border-primary"
      >
        {objects.map((o) => {
          const alreadyUsed = usedObjIds.has(o.id);
          return (
            <option
              key={o.id}
              value={o.id}
              disabled={alreadyUsed}
              className="bg-white text-ms-ink"
            >
              {o.name}
              {alreadyUsed
                ? lang === "en"
                  ? " (in shot)"
                  : " (已在本幕)"
                : ""}
            </option>
          );
        })}
      </select>

      <select
        value={animType}
        onChange={(e) => setAnimType(e.target.value as AnimationType)}
        aria-label={t("actionChangeAnim")}
        className="w-full rounded-lg bg-ms-surface border border-ms-line px-2 py-1 text-[11.5px] text-ms-ink outline-none focus:border-primary"
      >
        {compatibleAnims.map((a) => (
          <option key={a.type} value={a.type} className="bg-white text-ms-ink">
            {getFriendlyAnimName(a.type, lang)}
          </option>
        ))}
      </select>

      <div className="flex items-center justify-end gap-1 pt-0.5">
        <button
          type="button"
          onClick={onClose}
          aria-label={t("cancelRenderBtn")}
          className="w-6 h-6 rounded-md bg-ms-surface hover:bg-ms-sunken border border-ms-line text-ms-muted flex items-center justify-center transition-colors"
        >
          <X className="w-3 h-3" />
        </button>
        <button
          type="button"
          disabled={!objectId || usedObjIds.has(objectId)}
          onClick={handleConfirm}
          aria-label={t("timelineJoinParallel")}
          className="h-6 px-2 rounded-md bg-primary hover:bg-primary-600 text-white text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-45 transition-colors"
        >
          <Check className="w-3 h-3" />
          {t("timelineJoinParallel")}
        </button>
      </div>
    </div>
  );
};
