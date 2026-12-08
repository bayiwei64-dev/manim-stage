import { create } from "zustand";
import { temporal } from "zundo";
import { immer } from "zustand/middleware/immer";
import {
  animationRegistry,
  autoIsolateLatexTokens,
  createDefaultAction,
  createDefaultObject,
  getActiveVisualObjectIdsAtEnd,
  objectRegistry,
  type AnimationType,
  type MathTexObject,
  type ObjectType,
  type PlacementSpec,
  type SceneDocument,
  type SceneObject,
  type TimelineAction,
  type TimelineStep,
} from "../core";
import {
  DEFAULT_TEMPLATE_ID,
  getLocalizedTemplate,
} from "../templates";
import {
  getFriendlyAnimName,
  getLocalizedAnimationMeta,
  resolveInitialLanguage,
  type Language,
} from "../i18n/messages";
import { migrateLegacyStorage } from "./storageMigration";
import { getInitialRestoredProject } from "./useProjectsStore";

migrateLegacyStorage();

function cloneDocument(doc: SceneDocument): SceneDocument {
  return JSON.parse(JSON.stringify(doc)) as SceneDocument;
}

function makeUid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function getDefaultEntranceAnimation(type: ObjectType): AnimationType {
  return objectRegistry[type]?.defaultEntranceAnimation ?? "fade_in";
}

function isObjectNonVisual(type: ObjectType): boolean {
  const desc = objectRegistry[type] as { isNonVisual?: boolean } | undefined;
  return Boolean(desc?.isNonVisual);
}

function getInitialDocument(): SceneDocument {
  const restored = getInitialRestoredProject();
  if (restored) {
    return cloneDocument(restored.document);
  }
  const initLang = resolveInitialLanguage();
  const tpl = getLocalizedTemplate(DEFAULT_TEMPLATE_ID, initLang);
  if (tpl) {
    return cloneDocument(tpl.document);
  }
  return {
    schemaVersion: "1.0",
    meta: {
      id: "untitled-scene",
      title: initLang === "zh" ? "未命名数学动画" : "Untitled Math Animation",
      description: initLang === "zh" ? "新建空白场景" : "Blank Manim scene",
    },
    settings: {
      sceneClassName: "GeneratedScene",
      backgroundColor: "#0F172A",
      aspectRatio: "16:9",
    },
    objects: [],
    timeline: [],
  };
}

export interface AddObjectResult {
  objectId: string;
  stepId: string | null;
  actionId: string | null;
  isNonVisual: boolean;
}

export interface DeriveFormulaResult {
  newObjectId: string;
  newStepId: string;
  newActionId: string;
  isolatedTokens: string[];
}

export interface QuickAnimationResult {
  stepId: string;
  actionId: string;
}

export interface ClearStageResult {
  added: boolean;
  count: number;
  stepId: string | null;
}

export type MoveActionTarget =
  | { kind: "previous" }
  | { kind: "newAfter" }
  | { kind: "next" }
  | { kind: "step"; stepId: string }
  | "previous"
  | "next"
  | "new"
  | string;

export interface MoveActionResult {
  moved: boolean;
  reason?:
    | "not_found"
    | "no_target_play_step"
    | "target_is_wait"
    | "same_step"
    | "duplicate_object"
    | "already_solo";
  targetStepId: string | null;
  actionId: string;
}

export interface SceneStoreState {
  document: SceneDocument;

  loadDocument: (doc: SceneDocument) => void;
  loadTemplate: (templateId: string, lang?: Language) => SceneDocument | null;
  updateMeta: (patch: Partial<SceneDocument["meta"]>) => void;
  updateSettings: (patch: Partial<SceneDocument["settings"]>) => void;

  addObject: (
    type: ObjectType,
    autoAddTimelineStep?: boolean,
    lang?: Language
  ) => AddObjectResult;
  duplicateObject: (objectId: string, lang?: Language) => string | null;
  deleteObject: (objectId: string) => void;
  updateObjectMeta: (
    objectId: string,
    patch: { name?: string; varName?: string }
  ) => void;
  updateObjectStyle: (
    objectId: string,
    patch: Partial<SceneObject["style"]>
  ) => void;
  updateObjectProp: (objectId: string, key: string, value: unknown) => void;
  updateObjectPlacement: (
    objectId: string,
    placement: PlacementSpec | undefined
  ) => void;
  reorderObjects: (fromIndex: number, toIndex: number) => void;

  addPlayStep: (
    initial?: { objectId: string; type: AnimationType },
    lang?: Language
  ) => { stepId: string; actionId: string | null };
  addWaitStep: (duration?: number, lang?: Language) => string;
  addClearStageStep: (lang?: Language) => ClearStageResult;
  updateStep: (
    stepId: string,
    patch: { label?: string; disabled?: boolean; duration?: number }
  ) => void;
  deleteStep: (stepId: string) => void;
  moveStep: (stepId: string, direction: "up" | "down") => void;
  reorderSteps: (fromIndex: number, toIndex: number) => void;
  duplicateStep: (stepId: string, lang?: Language) => string | null;

  addActionToStep: (
    stepId: string,
    objectId: string,
    type: AnimationType
  ) => string | null;
  updateAction: (
    stepId: string,
    actionId: string,
    patch: Partial<Pick<TimelineAction, "objectId" | "type" | "runTime" | "easing">>
  ) => void;
  updateActionParam: (
    stepId: string,
    actionId: string,
    key: string,
    value: unknown
  ) => void;
  deleteAction: (stepId: string, actionId: string) => void;
  moveActionToStep: (
    fromStepId: string,
    actionId: string,
    target: MoveActionTarget,
    lang?: Language
  ) => MoveActionResult;

  deriveNextFormulaStep: (
    sourceObjId: string,
    newLatex: string,
    lang?: Language
  ) => DeriveFormulaResult | null;
  addQuickAnimationForObject: (
    objectId: string,
    animType: AnimationType,
    lang?: Language
  ) => QuickAnimationResult | null;
}

export const useSceneStore = create<SceneStoreState>()(
  temporal(
    immer((set, get) => ({
      document: getInitialDocument(),

      loadDocument: (doc) => {
        set((state) => {
          state.document = cloneDocument(doc);
        });
      },

      loadTemplate: (templateId, lang = resolveInitialLanguage()) => {
        const tpl = getLocalizedTemplate(templateId, lang);
        if (!tpl) return null;
        const cloned = cloneDocument(tpl.document);
        set((state) => {
          state.document = cloned;
        });
        return cloned;
      },

      updateMeta: (patch) => {
        set((state) => {
          Object.assign(state.document.meta, patch);
        });
      },

      updateSettings: (patch) => {
        set((state) => {
          Object.assign(state.document.settings, patch);
        });
      },

      addObject: (type, autoAddTimelineStep = true, lang = "zh") => {
        const existing = get().document.objects;
        const created = createDefaultObject(type, existing, lang);
        const nonVisual = isObjectNonVisual(type);
        let stepId: string | null = null;
        let actionId: string | null = null;

        set((state) => {
          state.document.objects.push(created);
          // Non-visual controllers (e.g. ValueTracker) are active immediately and must NEVER get a FadeIn/Create step
          if (autoAddTimelineStep && !nonVisual) {
            const animType = getDefaultEntranceAnimation(type);
            const action = createDefaultAction(
              animType,
              created.id,
              state.document.objects as SceneObject[]
            );
            const newStepId = makeUid("step");
            state.document.timeline.push({
              id: newStepId,
              kind: "play",
              label:
                lang === "en"
                  ? `Appear · ${created.name}`
                  : `出现 · ${created.name}`,
              actions: [action],
            });
            stepId = newStepId;
            actionId = action.id;
          }
        });

        return { objectId: created.id, stepId, actionId, isNonVisual: nonVisual };
      },

      duplicateObject: (objectId, lang = "zh") => {
        let newId: string | null = null;
        set((state) => {
          const idx = state.document.objects.findIndex((o) => o.id === objectId);
          if (idx === -1) return;
          const original = state.document.objects[idx];
          const copy = JSON.parse(JSON.stringify(original)) as SceneObject;
          const usedVars = new Set(state.document.objects.map((o) => o.varName));
          let suffix = 2;
          while (usedVars.has(`${original.varName}_${suffix}`)) {
            suffix += 1;
          }
          copy.id = makeUid("obj");
          copy.name =
            lang === "en" ? `${original.name} Copy` : `${original.name} 副本`;
          copy.varName = `${original.varName}_${suffix}`;
          if (copy.placement && copy.placement.mode === "coordinates") {
            copy.placement.x = Number((copy.placement.x + 0.6).toFixed(2));
            copy.placement.y = Number((copy.placement.y - 0.4).toFixed(2));
          }
          state.document.objects.splice(idx + 1, 0, copy);
          newId = copy.id;
        });
        return newId;
      },

      deleteObject: (objectId) => {
        set((state) => {
          state.document.objects = state.document.objects.filter(
            (o) => o.id !== objectId
          );

          // Fix dangling placement & object references across all 14 object types
          for (const obj of state.document.objects) {
            if (
              obj.placement &&
              obj.placement.mode === "next_to" &&
              obj.placement.targetId === objectId
            ) {
              obj.placement = { mode: "coordinates", x: 0, y: 0 };
            }

            const props = obj.props as unknown as Record<string, unknown>;
            if (obj.type === "function_plot" && props.axesId === objectId) {
              props.axesId = "";
            }
            if (obj.type === "surrounding_rectangle" && props.targetId === objectId) {
              props.targetId = "";
            }
            if (obj.type === "brace" && props.targetId === objectId) {
              props.targetId = "";
            }
            if (obj.type === "dot") {
              if (props.axesId === objectId) {
                props.axesId = "";
                props.functionPlotId = "";
                props.trackerId = "";
                props.dataCoords = undefined;
                if (!obj.placement) {
                  obj.placement = { mode: "coordinates", x: 0, y: 0 };
                }
              }
              if (props.functionPlotId === objectId) {
                props.functionPlotId = "";
              }
              if (props.trackerId === objectId) {
                props.trackerId = "";
              }
            }
            if (obj.type === "line") {
              if (props.axesId === objectId) {
                props.axesId = "";
              }
              if (props.functionPlotId === objectId) {
                props.functionPlotId = "";
              }
              if (props.trackerId === objectId) {
                props.trackerId = "";
              }
            }
            if (obj.type === "area") {
              if (props.axesId === objectId) {
                props.axesId = "";
              }
              if (props.functionPlotId === objectId) {
                props.functionPlotId = "";
              }
              if (props.trackerId === objectId) {
                props.trackerId = "";
              }
            }
          }

          // Remove timeline actions referencing the deleted object; drop empty PlaySteps
          state.document.timeline = state.document.timeline
            .map((step) => {
              if (step.kind !== "play") return step;
              const remainingActions = step.actions.filter((act) => {
                if (act.objectId === objectId) return false;
                if (
                  act.type === "transform_matching_tex" &&
                  act.params?.toObjectId === objectId
                ) {
                  return false;
                }
                return true;
              });
              return { ...step, actions: remainingActions };
            })
            .filter((step) => step.kind !== "play" || step.actions.length > 0);
        });
      },

      updateObjectMeta: (objectId, patch) => {
        set((state) => {
          const obj = state.document.objects.find((o) => o.id === objectId);
          if (!obj) return;
          if (patch.name !== undefined) obj.name = patch.name;
          if (patch.varName !== undefined) obj.varName = patch.varName;
        });
      },

      updateObjectStyle: (objectId, patch) => {
        set((state) => {
          const obj = state.document.objects.find((o) => o.id === objectId);
          if (!obj) return;
          Object.assign(obj.style, patch);
        });
      },

      updateObjectProp: (objectId, key, value) => {
        set((state) => {
          const obj = state.document.objects.find((o) => o.id === objectId);
          if (!obj) return;
          (obj.props as unknown as Record<string, unknown>)[key] = value;
        });
      },

      updateObjectPlacement: (objectId, placement) => {
        set((state) => {
          const obj = state.document.objects.find((o) => o.id === objectId);
          if (!obj) return;
          obj.placement = placement;
        });
      },

      reorderObjects: (fromIndex, toIndex) => {
        set((state) => {
          const list = state.document.objects;
          if (
            fromIndex < 0 ||
            toIndex < 0 ||
            fromIndex >= list.length ||
            toIndex >= list.length ||
            fromIndex === toIndex
          ) {
            return;
          }
          const [moved] = list.splice(fromIndex, 1);
          list.splice(toIndex, 0, moved);
        });
      },

      addPlayStep: (initial, lang = "zh") => {
        const stepId = makeUid("step");
        let actionId: string | null = null;
        set((state) => {
          const actions: TimelineAction[] = [];
          const objects = state.document.objects as SceneObject[];
          if (initial) {
            const act = createDefaultAction(initial.type, initial.objectId, objects);
            actions.push(act);
            actionId = act.id;
          } else if (objects.length > 0) {
            const fallbackObj = objects[objects.length - 1];
            const animType = isObjectNonVisual(fallbackObj.type)
              ? "set_value"
              : getDefaultEntranceAnimation(fallbackObj.type);
            const act = createDefaultAction(animType, fallbackObj.id, objects);
            actions.push(act);
            actionId = act.id;
          }
          const num = state.document.timeline.length + 1;
          state.document.timeline.push({
            id: stepId,
            kind: "play",
            label: lang === "en" ? `Step ${num}` : `步骤 ${num}`,
            actions,
          });
        });
        return { stepId, actionId };
      },

      addWaitStep: (duration = 1.0, lang = "zh") => {
        const stepId = makeUid("wait");
        set((state) => {
          state.document.timeline.push({
            id: stepId,
            kind: "wait",
            label: lang === "en" ? "Pause" : "停顿留白",
            duration,
          });
        });
        return stepId;
      },

      addClearStageStep: (lang = "zh") => {
        const activeIds = getActiveVisualObjectIdsAtEnd(get().document);
        if (activeIds.length === 0) {
          return { added: false, count: 0, stepId: null };
        }
        const stepId = makeUid("step");
        set((state) => {
          const actions: TimelineAction[] = activeIds.map((objId) => ({
            id: makeUid("act"),
            objectId: objId,
            type: "fade_out",
            runTime: 0.7,
            easing: "smooth",
            params: { shift: "NONE", shiftDistance: 0.5 },
          }));
          state.document.timeline.push({
            id: stepId,
            kind: "play",
            label: lang === "en" ? "Clear Stage" : "清场退场",
            actions,
          });
        });
        return { added: true, count: activeIds.length, stepId };
      },

      updateStep: (stepId, patch) => {
        set((state) => {
          const step = state.document.timeline.find((s) => s.id === stepId);
          if (!step) return;
          if (patch.label !== undefined) step.label = patch.label;
          if (patch.disabled !== undefined) step.disabled = patch.disabled;
          if (step.kind === "wait" && patch.duration !== undefined) {
            step.duration = Math.max(0.1, Math.min(30, patch.duration));
          }
        });
      },

      deleteStep: (stepId) => {
        set((state) => {
          state.document.timeline = state.document.timeline.filter(
            (s) => s.id !== stepId
          );
        });
      },

      moveStep: (stepId, direction) => {
        set((state) => {
          const idx = state.document.timeline.findIndex((s) => s.id === stepId);
          if (idx === -1) return;
          const targetIdx = direction === "up" ? idx - 1 : idx + 1;
          if (targetIdx < 0 || targetIdx >= state.document.timeline.length) return;
          const [moved] = state.document.timeline.splice(idx, 1);
          state.document.timeline.splice(targetIdx, 0, moved);
        });
      },

      reorderSteps: (fromIndex, toIndex) => {
        set((state) => {
          const list = state.document.timeline;
          if (
            fromIndex < 0 ||
            toIndex < 0 ||
            fromIndex >= list.length ||
            toIndex >= list.length ||
            fromIndex === toIndex
          ) {
            return;
          }
          const [moved] = list.splice(fromIndex, 1);
          list.splice(toIndex, 0, moved);
        });
      },

      duplicateStep: (stepId, lang = "zh") => {
        let newStepId: string | null = null;
        set((state) => {
          const idx = state.document.timeline.findIndex((s) => s.id === stepId);
          if (idx === -1) return;
          const original = state.document.timeline[idx];
          const copy = JSON.parse(JSON.stringify(original)) as TimelineStep;
          copy.id = makeUid(copy.kind === "wait" ? "wait" : "step");
          if (copy.label) {
            copy.label =
              lang === "en" ? `${copy.label} Copy` : `${copy.label} 副本`;
          }
          if (copy.kind === "play") {
            copy.actions = copy.actions.map((act) => ({
              ...act,
              id: makeUid("act"),
            }));
          }
          state.document.timeline.splice(idx + 1, 0, copy);
          newStepId = copy.id;
        });
        return newStepId;
      },

      addActionToStep: (stepId, objectId, type) => {
        let actionId: string | null = null;
        set((state) => {
          const step = state.document.timeline.find((s) => s.id === stepId);
          if (!step || step.kind !== "play") return;
          const act = createDefaultAction(
            type,
            objectId,
            state.document.objects as SceneObject[]
          );
          step.actions.push(act);
          actionId = act.id;
        });
        return actionId;
      },

      updateAction: (stepId, actionId, patch) => {
        set((state) => {
          const step = state.document.timeline.find((s) => s.id === stepId);
          if (!step || step.kind !== "play") return;
          const action = step.actions.find((a) => a.id === actionId);
          if (!action) return;

          if (patch.type !== undefined && patch.type !== action.type) {
            const fresh = createDefaultAction(
              patch.type,
              patch.objectId ?? action.objectId,
              state.document.objects as SceneObject[]
            );
            action.type = patch.type;
            action.params = fresh.params;
            if (patch.runTime === undefined) {
              action.runTime = fresh.runTime;
            }
          }
          if (patch.objectId !== undefined) action.objectId = patch.objectId;
          if (patch.runTime !== undefined) {
            action.runTime = Math.max(0.1, Math.min(30, patch.runTime));
          }
          if (patch.easing !== undefined) action.easing = patch.easing;
        });
      },

      updateActionParam: (stepId, actionId, key, value) => {
        set((state) => {
          const step = state.document.timeline.find((s) => s.id === stepId);
          if (!step || step.kind !== "play") return;
          const action = step.actions.find((a) => a.id === actionId);
          if (!action) return;
          action.params[key] = value;
        });
      },

      deleteAction: (stepId, actionId) => {
        set((state) => {
          const step = state.document.timeline.find((s) => s.id === stepId);
          if (!step || step.kind !== "play") return;
          step.actions = step.actions.filter((a) => a.id !== actionId);
        });
      },

      moveActionToStep: (fromStepId, actionId, target, lang = "zh") => {
        const doc = get().document;
        const fromIdx = doc.timeline.findIndex((s) => s.id === fromStepId);
        if (fromIdx === -1) {
          return { moved: false, reason: "not_found", targetStepId: null, actionId };
        }
        const fromStep = doc.timeline[fromIdx];
        if (fromStep.kind !== "play") {
          return { moved: false, reason: "not_found", targetStepId: null, actionId };
        }
        const actIdx = fromStep.actions.findIndex((a) => a.id === actionId);
        if (actIdx === -1) {
          return { moved: false, reason: "not_found", targetStepId: null, actionId };
        }
        const sourceAction = fromStep.actions[actIdx];

        const isPrevious =
          target === "previous" ||
          (typeof target === "object" && target.kind === "previous");
        const isNext =
          target === "next" ||
          (typeof target === "object" && target.kind === "next");
        const isNewAfter =
          target === "new" ||
          (typeof target === "object" && target.kind === "newAfter");
        const explicitStepId =
          typeof target === "object" && target.kind === "step"
            ? target.stepId
            : typeof target === "string" &&
                target !== "previous" &&
                target !== "next" &&
                target !== "new"
              ? target
              : null;

        if (isNewAfter) {
          if (fromStep.actions.length <= 1) {
            return {
              moved: false,
              reason: "already_solo",
              targetStepId: fromStepId,
              actionId,
            };
          }
          const newStepId = makeUid("step");
          const obj = doc.objects.find((o) => o.id === sourceAction.objectId);
          const animLabel = getFriendlyAnimName(sourceAction.type, lang);
          const stepLabel = obj ? `${animLabel} · ${obj.name}` : animLabel;

          set((state) => {
            const srcStep = state.document.timeline[fromIdx];
            if (!srcStep || srcStep.kind !== "play") return;
            const idxInSrc = srcStep.actions.findIndex((a) => a.id === actionId);
            if (idxInSrc === -1) return;
            const [movedAction] = srcStep.actions.splice(idxInSrc, 1);
            state.document.timeline.splice(fromIdx + 1, 0, {
              id: newStepId,
              kind: "play",
              label: stepLabel,
              actions: [movedAction],
            });
          });

          return { moved: true, targetStepId: newStepId, actionId };
        }

        let resolvedTargetStepId: string | null = null;

        if (isPrevious) {
          for (let i = fromIdx - 1; i >= 0; i -= 1) {
            const candidate = doc.timeline[i];
            if (candidate.kind === "play") {
              resolvedTargetStepId = candidate.id;
              break;
            }
          }
          if (!resolvedTargetStepId) {
            return {
              moved: false,
              reason: "no_target_play_step",
              targetStepId: null,
              actionId,
            };
          }
        } else if (isNext) {
          for (let i = fromIdx + 1; i < doc.timeline.length; i += 1) {
            const candidate = doc.timeline[i];
            if (candidate.kind === "play") {
              resolvedTargetStepId = candidate.id;
              break;
            }
          }
          if (!resolvedTargetStepId) {
            return {
              moved: false,
              reason: "no_target_play_step",
              targetStepId: null,
              actionId,
            };
          }
        } else if (explicitStepId) {
          if (explicitStepId === fromStepId) {
            return {
              moved: false,
              reason: "same_step",
              targetStepId: fromStepId,
              actionId,
            };
          }
          const candidate = doc.timeline.find((s) => s.id === explicitStepId);
          if (!candidate) {
            return {
              moved: false,
              reason: "not_found",
              targetStepId: null,
              actionId,
            };
          }
          if (candidate.kind === "wait") {
            return {
              moved: false,
              reason: "target_is_wait",
              targetStepId: null,
              actionId,
            };
          }
          resolvedTargetStepId = candidate.id;
        } else {
          return { moved: false, reason: "not_found", targetStepId: null, actionId };
        }

        const dstCandidate = doc.timeline.find((s) => s.id === resolvedTargetStepId);
        if (!dstCandidate || dstCandidate.kind !== "play") {
          return {
            moved: false,
            reason: "no_target_play_step",
            targetStepId: null,
            actionId,
          };
        }

        if (dstCandidate.actions.some((a) => a.objectId === sourceAction.objectId)) {
          return {
            moved: false,
            reason: "duplicate_object",
            targetStepId: dstCandidate.id,
            actionId,
          };
        }

        set((state) => {
          const srcStep = state.document.timeline.find((s) => s.id === fromStepId);
          const dstStep = state.document.timeline.find(
            (s) => s.id === resolvedTargetStepId
          );
          if (!srcStep || srcStep.kind !== "play" || !dstStep || dstStep.kind !== "play") {
            return;
          }
          const idxInSrc = srcStep.actions.findIndex((a) => a.id === actionId);
          if (idxInSrc === -1) return;
          const [movedAction] = srcStep.actions.splice(idxInSrc, 1);
          dstStep.actions.push(movedAction);
          if (srcStep.actions.length === 0) {
            state.document.timeline = state.document.timeline.filter(
              (s) => s.id !== fromStepId
            );
          }
        });

        return { moved: true, targetStepId: resolvedTargetStepId, actionId };
      },

      deriveNextFormulaStep: (sourceObjId, newLatex, lang = "zh") => {
        const trimmedLatex = newLatex.trim();
        if (!trimmedLatex) return null;

        let result: DeriveFormulaResult | null = null;
        set((state) => {
          const sourceIdx = state.document.objects.findIndex(
            (o) => o.id === sourceObjId && o.type === "math_tex"
          );
          if (sourceIdx === -1) return;

          const source = state.document.objects[sourceIdx] as MathTexObject;
          const autoTokens = autoIsolateLatexTokens(
            source.props.latex,
            trimmedLatex
          );
          const mergedSet = new Set<string>([
            ...autoTokens,
            ...source.props.substringsToIsolate,
          ]);
          const mergedTokens = Array.from(mergedSet).filter(
            (tok) => tok.trim().length > 0
          );

          source.props.substringsToIsolate = mergedTokens;

          const usedVars = new Set(state.document.objects.map((o) => o.varName));
          const usedNames = new Set(state.document.objects.map((o) => o.name));
          const baseVar = source.varName.replace(/_\d+$/, "");
          let varNum = 2;
          while (usedVars.has(`${baseVar}_${varNum}`)) {
            varNum += 1;
          }
          const cleanBaseName = source.name.replace(
            /\s*·\s*(推导|Step)\s*\d*$/i,
            ""
          );
          let stepLabelNum = 1;
          const buildName = (n: number) =>
            lang === "en"
              ? `${cleanBaseName} · Step ${n}`
              : `${cleanBaseName} · 推导 ${n}`;
          let candidateName = buildName(stepLabelNum);
          while (usedNames.has(candidateName)) {
            stepLabelNum += 1;
            candidateName = buildName(stepLabelNum);
          }

          const newObj: MathTexObject = {
            id: makeUid("eq"),
            name: candidateName,
            varName: `${baseVar}_${varNum}`,
            type: "math_tex",
            placement: source.placement
              ? (JSON.parse(JSON.stringify(source.placement)) as PlacementSpec)
              : { mode: "coordinates", x: 0, y: 0 },
            style: { ...source.style },
            props: {
              latex: trimmedLatex,
              fontSize: source.props.fontSize,
              substringsToIsolate: [...mergedTokens],
            },
          };

          state.document.objects.splice(sourceIdx + 1, 0, newObj);

          let insertAfterIdx = -1;
          for (let i = 0; i < state.document.timeline.length; i++) {
            const st = state.document.timeline[i];
            if (st.kind !== "play") continue;
            const hitsSource = st.actions.some(
              (a) =>
                a.objectId === sourceObjId ||
                (a.type === "transform_matching_tex" &&
                  a.params?.toObjectId === sourceObjId)
            );
            if (hitsSource) {
              insertAfterIdx = i;
            }
          }

          const newStepId = makeUid("step");
          const newActionId = makeUid("act");
          const morphAction: TimelineAction = {
            id: newActionId,
            objectId: sourceObjId,
            type: "transform_matching_tex",
            runTime: 1.4,
            easing: "smooth",
            params: { toObjectId: newObj.id },
          };

          const morphStep: TimelineStep = {
            id: newStepId,
            kind: "play",
            label:
              lang === "en"
                ? `Morph · ${newObj.name}`
                : `公式变形 · ${newObj.name}`,
            actions: [morphAction],
          };

          if (insertAfterIdx >= 0) {
            state.document.timeline.splice(insertAfterIdx + 1, 0, morphStep);
          } else {
            state.document.timeline.push(morphStep);
          }

          result = {
            newObjectId: newObj.id,
            newStepId,
            newActionId,
            isolatedTokens: mergedTokens,
          };
        });

        return result;
      },

      addQuickAnimationForObject: (objectId, animType, lang = "zh") => {
        let result: QuickAnimationResult | null = null;
        set((state) => {
          const obj = state.document.objects.find((o) => o.id === objectId);
          if (!obj) return;
          const nonVisual = isObjectNonVisual(obj.type);
          if (nonVisual && animType !== "set_value") return;
          if (!nonVisual && animType === "set_value") return;

          const animDesc = animationRegistry[animType];
          if (
            animDesc?.allowedObjectTypes &&
            !animDesc.allowedObjectTypes.includes(obj.type)
          ) {
            return;
          }
          const action = createDefaultAction(
            animType,
            objectId,
            state.document.objects as SceneObject[]
          );
          const stepId = makeUid("step");
          const { displayName } = getLocalizedAnimationMeta(animDesc, lang);
          state.document.timeline.push({
            id: stepId,
            kind: "play",
            label: `${displayName || animType} · ${obj.name}`,
            actions: [action],
          });
          result = { stepId, actionId: action.id };
        });
        return result;
      },
    })),
    {
      limit: 60,
      partialize: (state) => ({ document: state.document }),
    }
  )
);

// Coalesced drag undo helpers
let pausedDragSnapshot: { document: SceneDocument } | null = null;

export function pauseUndo(): void {
  const temporalState = useSceneStore.temporal.getState();
  if (temporalState.isTracking) {
    pausedDragSnapshot = {
      document: cloneDocument(useSceneStore.getState().document),
    };
    temporalState.pause();
  }
}

export function resumeUndo(): void {
  const temporalState = useSceneStore.temporal.getState();
  const snapshot = pausedDragSnapshot;
  pausedDragSnapshot = null;

  if (!temporalState.isTracking) {
    temporalState.resume();
    if (snapshot) {
      const currentDoc = useSceneStore.getState().document;
      if (JSON.stringify(snapshot.document) !== JSON.stringify(currentDoc)) {
        const prevPast = temporalState.pastStates;
        const nextPast =
          prevPast.length >= 60
            ? [...prevPast.slice(prevPast.length - 59), snapshot]
            : [...prevPast, snapshot];
        useSceneStore.temporal.setState({
          pastStates: nextPast,
          futureStates: [],
        });
      }
    }
  }
}
