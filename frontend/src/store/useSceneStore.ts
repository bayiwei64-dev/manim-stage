import { create } from "zustand";
import { temporal } from "zundo";
import { immer } from "zustand/middleware/immer";
import {
  createDefaultAction,
  createDefaultObject,
  objectRegistry,
  type AnimationType,
  type ObjectType,
  type PlacementSpec,
  type SceneDocument,
  type SceneObject,
  type TimelineAction,
} from "../core";
import { DEFAULT_TEMPLATE_ID, getTemplateById } from "../templates";

function cloneDocument(doc: SceneDocument): SceneDocument {
  return JSON.parse(JSON.stringify(doc)) as SceneDocument;
}

function makeUid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function getDefaultEntranceAnimation(type: ObjectType): AnimationType {
  return objectRegistry[type]?.defaultEntranceAnimation ?? "fade_in";
}

function getInitialDocument(): SceneDocument {
  const tpl = getTemplateById(DEFAULT_TEMPLATE_ID);
  if (tpl) {
    return cloneDocument(tpl.document);
  }
  return {
    schemaVersion: "1.0",
    meta: {
      id: "untitled-scene",
      title: "未命名数学动画",
      description: "新建空白场景",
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
}

export interface SceneStoreState {
  document: SceneDocument;

  loadDocument: (doc: SceneDocument) => void;
  loadTemplate: (templateId: string) => SceneDocument | null;
  updateMeta: (patch: Partial<SceneDocument["meta"]>) => void;
  updateSettings: (patch: Partial<SceneDocument["settings"]>) => void;

  addObject: (type: ObjectType, autoAddTimelineStep?: boolean) => AddObjectResult;
  duplicateObject: (objectId: string) => string | null;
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

  addPlayStep: (initial?: {
    objectId: string;
    type: AnimationType;
  }) => { stepId: string; actionId: string | null };
  addWaitStep: (duration?: number) => string;
  updateStep: (
    stepId: string,
    patch: { label?: string; disabled?: boolean; duration?: number }
  ) => void;
  deleteStep: (stepId: string) => void;
  moveStep: (stepId: string, direction: "up" | "down") => void;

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

      loadTemplate: (templateId) => {
        const tpl = getTemplateById(templateId);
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

      addObject: (type, autoAddTimelineStep = true) => {
        const existing = get().document.objects;
        const created = createDefaultObject(type, existing);
        let stepId: string | null = null;
        let actionId: string | null = null;

        set((state) => {
          state.document.objects.push(created);
          if (autoAddTimelineStep) {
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
              label: `出现 · ${created.name}`,
              actions: [action],
            });
            stepId = newStepId;
            actionId = action.id;
          }
        });

        return { objectId: created.id, stepId, actionId };
      },

      duplicateObject: (objectId) => {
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
          copy.name = `${original.name} 副本`;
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

          // Fix dangling placement references on remaining objects
          for (const obj of state.document.objects) {
            if (
              obj.placement &&
              obj.placement.mode === "next_to" &&
              obj.placement.targetId === objectId
            ) {
              obj.placement = { mode: "coordinates", x: 0, y: 0 };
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
          (obj.props as Record<string, unknown>)[key] = value;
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

      addPlayStep: (initial) => {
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
            const animType = getDefaultEntranceAnimation(fallbackObj.type);
            const act = createDefaultAction(animType, fallbackObj.id, objects);
            actions.push(act);
            actionId = act.id;
          }
          state.document.timeline.push({
            id: stepId,
            kind: "play",
            label: `步骤 ${state.document.timeline.length + 1}`,
            actions,
          });
        });
        return { stepId, actionId };
      },

      addWaitStep: (duration = 1.0) => {
        const stepId = makeUid("wait");
        set((state) => {
          state.document.timeline.push({
            id: stepId,
            kind: "wait",
            label: "停顿留白",
            duration,
          });
        });
        return stepId;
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
            // Re-seed default params for the newly selected animation type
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
    })),
    {
      limit: 60,
      partialize: (state) => ({ document: state.document }),
    }
  )
);
