import type {
  AnimationType,
  Diagnostic,
  SceneDocument,
  SceneObject,
} from "../../ir/types";
import {
  animationRegistry,
  getBoundTrackerId,
  isObjectNonVisual,
} from "../../registry";
import type { LifecycleState } from "./types";

/**
 * Manim pauses `always_redraw` updaters while entrance/exit animations wrap a mobject
 * in a temporary animation state. Combining these with `tracker.animate.set_value(...)`
 * in the same `self.play(...)` silently freezes the redrawn object, so we warn upfront.
 */
const ALWAYS_REDRAW_FREEZING_ANIMATIONS = new Set<AnimationType>([
  "fade_in",
  "fade_out",
  "create",
  "write",
  "grow_from_center",
]);

/**
 * Computes the final lifecycle state of all objects after running all enabled timeline steps.
 */
export function simulateFinalLifecycle(
  doc: SceneDocument,
): Map<string, LifecycleState> {
  const objectMap = new Map<string, SceneObject>();
  const lifecycle = new Map<string, LifecycleState>();

  for (const obj of doc.objects) {
    if (!objectMap.has(obj.id)) {
      objectMap.set(obj.id, obj);
    }
    lifecycle.set(obj.id, isObjectNonVisual(obj) ? "ACTIVE" : "UNBORN");
  }

  for (const step of doc.timeline) {
    if (step.disabled || step.kind !== "play") {
      continue;
    }

    const pendingTransitions: Array<{ id: string; next: LifecycleState }> = [];

    for (const action of step.actions) {
      const obj = objectMap.get(action.objectId);
      const animDesc = animationRegistry[action.type];
      if (!obj || !animDesc) {
        continue;
      }

      if (action.type === "transform_matching_tex") {
        const toObjectId =
          typeof action.params.toObjectId === "string"
            ? action.params.toObjectId
            : "";
        const toObj = toObjectId ? objectMap.get(toObjectId) : undefined;
        if (toObj && toObj.type === "math_tex" && toObj.id !== obj.id) {
          pendingTransitions.push({ id: toObj.id, next: "ACTIVE" });
        }
      }

      const curState = lifecycle.get(obj.id) ?? "UNBORN";
      if (curState !== "REPLACED") {
        if (animDesc.lifecycleEffect === "enter") {
          pendingTransitions.push({ id: obj.id, next: "ACTIVE" });
        } else if (animDesc.lifecycleEffect === "morph_replace") {
          pendingTransitions.push({ id: obj.id, next: "REPLACED" });
        } else if (animDesc.lifecycleEffect === "exit") {
          pendingTransitions.push({ id: obj.id, next: "EXITED" });
        } else if (curState === "UNBORN" && !isObjectNonVisual(obj)) {
          pendingTransitions.push({ id: obj.id, next: "ACTIVE" });
        }
      }
    }

    for (const transition of pendingTransitions) {
      lifecycle.set(transition.id, transition.next);
    }
  }

  return lifecycle;
}

/**
 * Returns all object IDs that remain ACTIVE on stage at the end of the timeline,
 * strictly excluding non-visual controllers (`ValueTracker`), so One-Click Clear Stage
 * never emits `FadeOut(t)`.
 */
export function getActiveVisualObjectIdsAtEnd(doc: SceneDocument): string[] {
  const lifecycle = simulateFinalLifecycle(doc);
  const result: string[] = [];
  const seen = new Set<string>();

  for (const obj of doc.objects) {
    if (seen.has(obj.id)) {
      continue;
    }
    seen.add(obj.id);
    if (isObjectNonVisual(obj)) {
      continue;
    }
    if (lifecycle.get(obj.id) === "ACTIVE") {
      result.push(obj.id);
    }
  }

  return result;
}

/**
 * Runs the timeline lifecycle state machine (`UNBORN -> ACTIVE -> REPLACED | EXITED`)
 * and validates action compatibility, parallel conflicts, `TransformMatchingTex` targets,
 * and `always_redraw` updater freeze hazards.
 */
export function validateTimeline(
  doc: SceneDocument,
  objectMap: Map<string, SceneObject>,
  diagnostics: Diagnostic[],
): void {
  const lifecycle = new Map<string, LifecycleState>();
  for (const obj of doc.objects) {
    // Non-visual controllers (e.g. ValueTracker) are ACTIVE immediately without an entrance step.
    lifecycle.set(obj.id, isObjectNonVisual(obj) ? "ACTIVE" : "UNBORN");
  }

  for (const step of doc.timeline) {
    if (step.disabled) {
      continue;
    }

    if (step.kind === "wait") {
      if (!(step.duration > 0)) {
        diagnostics.push({
          severity: "error",
          code: "INVALID_WAIT_DURATION",
          stepId: step.id,
          message: `停顿步骤「${step.label || step.id}」的时长必须大于 0 秒。`,
          messageEn: `Wait step "${step.label || step.id}" duration must be greater than 0.`,
        });
      }
      continue;
    }

    if (step.actions.length === 0) {
      diagnostics.push({
        severity: "warning",
        code: "EMPTY_PLAY_STEP",
        stepId: step.id,
        message: `动画步骤「${step.label || step.id}」未包含任何动画，编译时将自动跳过。`,
        messageEn: `Play step "${step.label || step.id}" has no actions and will be skipped.`,
      });
      continue;
    }

    const stepAnimatedIds = new Set<string>();
    const stepTransformTargets = new Set<string>();
    const stepAnimatedTrackerIds = new Set<string>();
    for (const act of step.actions) {
      if (act.type === "set_value") {
        stepAnimatedTrackerIds.add(act.objectId);
      }
    }

    const pendingTransitions: Array<{ id: string; next: LifecycleState }> = [];

    for (const action of step.actions) {
      if (!(action.runTime > 0)) {
        diagnostics.push({
          severity: "error",
          code: "INVALID_RUN_TIME",
          stepId: step.id,
          actionId: action.id,
          nodeId: action.objectId,
          message: `动画时长必须大于 0 秒。`,
          messageEn: `Animation runTime must be greater than 0 seconds.`,
        });
      }

      const obj = objectMap.get(action.objectId);
      if (!obj) {
        diagnostics.push({
          severity: "error",
          code: "DANGLING_ACTION_OBJECT",
          stepId: step.id,
          actionId: action.id,
          message: `步骤「${step.label || step.id}」引用了不存在的对象（可能已被删除）。`,
          messageEn: `Step "${step.label || step.id}" references a deleted or missing object.`,
        });
        continue;
      }

      const animDesc = animationRegistry[action.type];
      if (!animDesc) {
        diagnostics.push({
          severity: "error",
          code: "UNKNOWN_ANIMATION_TYPE",
          stepId: step.id,
          actionId: action.id,
          nodeId: obj.id,
          message: `未知的动画类型 "${String(action.type)}"。`,
          messageEn: `Unknown animation type "${String(action.type)}".`,
        });
        continue;
      }

      if (stepAnimatedIds.has(action.objectId)) {
        diagnostics.push({
          severity: "error",
          code: "DUPLICATE_OBJECT_IN_STEP",
          stepId: step.id,
          actionId: action.id,
          nodeId: obj.id,
          message: `同一步骤中不能对「${obj.name}」同时执行多个动画，请拆分为两个步骤。`,
          messageEn: `Cannot animate "${obj.name}" twice in the same Play step — split into separate steps.`,
        });
      } else {
        stepAnimatedIds.add(action.objectId);
      }

      // Block visual animations on non-visual objects (e.g. ValueTracker)
      if (isObjectNonVisual(obj) && action.type !== "set_value") {
        diagnostics.push({
          severity: "error",
          code: "NON_VISUAL_ANIMATION_ERROR",
          stepId: step.id,
          actionId: action.id,
          nodeId: obj.id,
          message: `「${obj.name}」是非可视化参数控制器（ValueTracker），仅支持「参数变化 (set_value)」，不支持「${animDesc.displayName}」。`,
          messageEn: `"${obj.name}" is a non-visual ValueTracker and only supports "Animate Value (set_value)", not "${animDesc.displayNameEn}".`,
        });
      } else if (
        animDesc.allowedObjectTypes &&
        !animDesc.allowedObjectTypes.includes(obj.type)
      ) {
        const expectedZh =
          action.type === "set_value"
            ? "参数追踪器（ValueTracker）"
            : "数学公式（MathTex）";
        const expectedEn =
          action.type === "set_value" ? "ValueTracker" : "MathTex";
        diagnostics.push({
          severity: "error",
          code: "INCOMPATIBLE_ANIMATION_OBJECT",
          stepId: step.id,
          actionId: action.id,
          nodeId: obj.id,
          message: `「${animDesc.displayName}」仅支持${expectedZh}对象，不能应用于「${obj.name}」。`,
          messageEn: `"${animDesc.displayNameEn}" only applies to ${expectedEn} objects, not "${obj.name}".`,
        });
      }

      const boundTrackerId = getBoundTrackerId(obj);
      if (
        boundTrackerId &&
        stepAnimatedTrackerIds.has(boundTrackerId) &&
        ALWAYS_REDRAW_FREEZING_ANIMATIONS.has(action.type)
      ) {
        const trackerObj = objectMap.get(boundTrackerId);
        diagnostics.push({
          severity: "warning",
          code: "ALWAYS_REDRAW_TRACKER_CONFLICT",
          stepId: step.id,
          actionId: action.id,
          nodeId: obj.id,
          message: `Manim 在执行「${animDesc.displayName}」期间会暂停 always_redraw 更新器，因此同一步骤中对「${obj.name}」执行「${animDesc.displayName}」与对「${trackerObj?.name ?? boundTrackerId}」执行参数变化会冲突。建议先让「${obj.name}」入场，再在下一步改变参数。`,
          messageEn: `Manim freezes always_redraw updaters during ${animDesc.displayNameEn}. Separate "${obj.name}" entrance/exit and "${trackerObj?.name ?? boundTrackerId}" set_value into different steps.`,
        });
      }

      const curState = lifecycle.get(obj.id) ?? "UNBORN";

      if (action.type === "transform_matching_tex") {
        const toObjectId =
          typeof action.params.toObjectId === "string"
            ? action.params.toObjectId
            : "";

        if (!toObjectId) {
          diagnostics.push({
            severity: "error",
            code: "MISSING_TRANSFORM_TARGET",
            stepId: step.id,
            actionId: action.id,
            nodeId: obj.id,
            message: `「${obj.name}」的公式平滑变形缺少目标公式（toObjectId）。`,
            messageEn: `TransformMatchingTex on "${obj.name}" is missing a target formula (toObjectId).`,
          });
        } else if (toObjectId === obj.id) {
          diagnostics.push({
            severity: "error",
            code: "SELF_TRANSFORM_TARGET",
            stepId: step.id,
            actionId: action.id,
            nodeId: obj.id,
            message: `公式「${obj.name}」不能向自身执行 TransformMatchingTex 变形。`,
            messageEn: `Formula "${obj.name}" cannot transform into itself.`,
          });
        } else {
          const toObj = objectMap.get(toObjectId);
          if (!toObj) {
            diagnostics.push({
              severity: "error",
              code: "DANGLING_TRANSFORM_TARGET",
              stepId: step.id,
              actionId: action.id,
              nodeId: obj.id,
              message: `公式变形的目标对象不存在（可能已被删除）。`,
              messageEn: `TransformMatchingTex target object does not exist.`,
            });
          } else if (toObj.type !== "math_tex") {
            diagnostics.push({
              severity: "error",
              code: "INVALID_TRANSFORM_TARGET_TYPE",
              stepId: step.id,
              actionId: action.id,
              nodeId: obj.id,
              message: `公式变形的目标「${toObj.name}」必须是数学公式（MathTex）类型。`,
              messageEn: `TransformMatchingTex target "${toObj.name}" must be a MathTex object.`,
            });
          } else {
            if (
              stepAnimatedIds.has(toObjectId) ||
              stepTransformTargets.has(toObjectId)
            ) {
              diagnostics.push({
                severity: "error",
                code: "CONFLICTING_TRANSFORM_TARGET",
                stepId: step.id,
                actionId: action.id,
                nodeId: toObj.id,
                message: `同一步骤中对目标公式「${toObj.name}」存在并发动画冲突。`,
                messageEn: `Parallel animation conflict targeting formula "${toObj.name}" in the same step.`,
              });
            }
            stepTransformTargets.add(toObjectId);

            const toState = lifecycle.get(toObjectId) ?? "UNBORN";
            if (toState === "REPLACED") {
              diagnostics.push({
                severity: "error",
                code: "USE_AFTER_REPLACE",
                stepId: step.id,
                actionId: action.id,
                nodeId: toObj.id,
                message: `目标公式「${toObj.name}」此前已被替换，不能再次作为变形目标。`,
                messageEn: `Target formula "${toObj.name}" was already replaced earlier and cannot be reused.`,
              });
            } else if (toState === "ACTIVE") {
              diagnostics.push({
                severity: "warning",
                code: "TRANSFORM_TARGET_ALREADY_ACTIVE",
                stepId: step.id,
                actionId: action.id,
                nodeId: toObj.id,
                message: `目标公式「${toObj.name}」已在舞台中，TransformMatchingTex 通常用于变形到尚未出场的新公式。`,
                messageEn: `Target formula "${toObj.name}" is already on stage; TransformMatchingTex normally morphs into an unshown formula.`,
              });
            }

            if (
              obj.type === "math_tex" &&
              obj.props.latex.trim() !== toObj.props.latex.trim()
            ) {
              const fromSet = new Set(
                (obj.props.substringsToIsolate ?? [])
                  .map((s) => s.trim())
                  .filter(Boolean),
              );
              const hasSharedToken = (toObj.props.substringsToIsolate ?? []).some(
                (s) => fromSet.has(s.trim()),
              );
              if (!hasSharedToken) {
                diagnostics.push({
                  severity: "warning",
                  code: "EMPTY_TRANSFORM_MATCH_ISOLATION",
                  stepId: step.id,
                  actionId: action.id,
                  nodeId: obj.id,
                  message: `公式变形「${obj.name} → ${toObj.name}」暂无共享的隔离符号（substrings_to_isolate），Manim 将退化为淡入淡出。建议使用「智能匹配 (Smart Match)」以获得平滑符号飞跃效果。`,
                  messageEn: `TransformMatchingTex ("${obj.name}" -> "${toObj.name}") has no shared substrings_to_isolate tokens, so Manim will fade instead of morphing symbols. Click Smart Match to isolate matching tokens.`,
                });
              }
            }

            pendingTransitions.push({ id: toObjectId, next: "ACTIVE" });
          }
        }
      }

      // Check source lifecycle state (skip visual lifecycle warnings for non-visual ValueTracker)
      if (!isObjectNonVisual(obj)) {
        if (curState === "REPLACED") {
          diagnostics.push({
            severity: "error",
            code: "USE_AFTER_REPLACE",
            stepId: step.id,
            actionId: action.id,
            nodeId: obj.id,
            message: `对象「${obj.name}」已被 TransformMatchingTex 替换离场，不能再对其执行「${animDesc.displayName}」。`,
            messageEn: `"${obj.name}" was replaced by TransformMatchingTex and can no longer run "${animDesc.displayNameEn}".`,
          });
        } else if (curState === "EXITED" && animDesc.lifecycleEffect !== "enter") {
          diagnostics.push({
            severity: "warning",
            code: "USE_AFTER_EXIT",
            stepId: step.id,
            actionId: action.id,
            nodeId: obj.id,
            message: `对象「${obj.name}」已淡出离场，再执行「${animDesc.displayName}」可能不会显示预期效果。`,
            messageEn: `"${obj.name}" already exited the stage; "${animDesc.displayNameEn}" may not be visible.`,
          });
        } else if (curState === "UNBORN" && animDesc.lifecycleEffect !== "enter") {
          if (action.type === "transform_matching_tex") {
            diagnostics.push({
              severity: "warning",
              code: "TRANSFORM_UNBORN_SOURCE",
              stepId: step.id,
              actionId: action.id,
              nodeId: obj.id,
              message: `公式「${obj.name}」尚未入场即执行公式变形，建议先添加 Write/FadeIn 入场步骤。`,
              messageEn: `Formula "${obj.name}" has not entered the stage yet; add Write/FadeIn before transforming.`,
            });
          } else if (animDesc.lifecycleEffect === "exit") {
            diagnostics.push({
              severity: "warning",
              code: "EXIT_UNBORN_OBJECT",
              stepId: step.id,
              actionId: action.id,
              nodeId: obj.id,
              message: `对象「${obj.name}」尚未入场却执行了淡出离场。`,
              messageEn: `"${obj.name}" has not entered the stage yet but has a FadeOut animation.`,
            });
          } else {
            diagnostics.push({
              severity: "warning",
              code: "ANIMATE_UNBORN_OBJECT",
              stepId: step.id,
              actionId: action.id,
              nodeId: obj.id,
              message: `对象「${obj.name}」尚未入场，建议先添加入场动画再执行「${animDesc.displayName}」。`,
              messageEn: `"${obj.name}" has not entered yet; consider adding an entrance animation before "${animDesc.displayNameEn}".`,
            });
          }
        } else if (curState === "ACTIVE" && animDesc.lifecycleEffect === "enter") {
          diagnostics.push({
            severity: "warning",
            code: "DUPLICATE_ENTRANCE",
            stepId: step.id,
            actionId: action.id,
            nodeId: obj.id,
            message: `对象「${obj.name}」已在舞台中，重复执行入场动画可能导致画面闪烁。`,
            messageEn: `"${obj.name}" is already on stage; repeating an entrance animation may flicker.`,
          });
        }
      }

      // Check surrounding_rectangle & brace target lifecycle
      if (
        (obj.type === "surrounding_rectangle" || obj.type === "brace") &&
        obj.props.targetId
      ) {
        const targetState = lifecycle.get(obj.props.targetId);
        if (targetState === "REPLACED") {
          const targetObj = objectMap.get(obj.props.targetId);
          diagnostics.push({
            severity: "warning",
            code:
              obj.type === "brace"
                ? "BRACE_REPLACED_TARGET"
                : "SURROUNDING_REPLACED_TARGET",
            stepId: step.id,
            actionId: action.id,
            nodeId: obj.id,
            message: `标注对象「${obj.name}」指向的「${targetObj?.name ?? obj.props.targetId}」已被公式变形替换，建议改选变形后的新公式。`,
            messageEn: `Annotation "${obj.name}" targets "${targetObj?.name ?? obj.props.targetId}", which was replaced by a formula morph.`,
          });
        }
      }

      if (action.type === "scale") {
        const factor = action.params.factor;
        if (typeof factor === "number" && !(factor > 0)) {
          diagnostics.push({
            severity: "error",
            code: "INVALID_SCALE_FACTOR",
            stepId: step.id,
            actionId: action.id,
            nodeId: obj.id,
            message: `缩放动画的倍数必须大于 0。`,
            messageEn: `Scale animation factor must be greater than 0.`,
          });
        }
      }

      // Queue lifecycle transition for source object
      if (!isObjectNonVisual(obj) && curState !== "REPLACED") {
        if (animDesc.lifecycleEffect === "enter") {
          pendingTransitions.push({ id: obj.id, next: "ACTIVE" });
        } else if (animDesc.lifecycleEffect === "morph_replace") {
          pendingTransitions.push({ id: obj.id, next: "REPLACED" });
        } else if (animDesc.lifecycleEffect === "exit") {
          pendingTransitions.push({ id: obj.id, next: "EXITED" });
        } else if (curState === "UNBORN") {
          pendingTransitions.push({ id: obj.id, next: "ACTIVE" });
        }
      }
    }

    for (const transition of pendingTransitions) {
      lifecycle.set(transition.id, transition.next);
    }
  }
}
