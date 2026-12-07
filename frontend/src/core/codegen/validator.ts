import type {
  AnimationType,
  Diagnostic,
  SceneDocument,
  SceneObject,
} from "../ir/types";
import {
  animationRegistry,
  getBoundTrackerId,
  isObjectNonVisual,
  objectRegistry,
} from "../registry";
import { sanitizeMathExpression } from "./exprSanitizer";
import { PYTHON_KEYWORDS } from "./pyFormat";

export interface ValidationResult {
  diagnostics: Diagnostic[];
  topOrder: SceneObject[];
  lazyObjects: SceneObject[];
  hasCycle: boolean;
}

type LifecycleState = "UNBORN" | "ACTIVE" | "REPLACED" | "EXITED";

const ALWAYS_REDRAW_FREEZING_ANIMATIONS = new Set<AnimationType>([
  "fade_in",
  "fade_out",
  "create",
  "write",
  "grow_from_center",
]);

function hasUnbalancedLatexBraces(latex: string): boolean {
  let depth = 0;
  for (let i = 0; i < latex.length; i += 1) {
    const ch = latex[i];
    if (ch === "\\") {
      i += 1;
      continue;
    }
    if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth < 0) {
        return true;
      }
    }
  }
  return depth !== 0;
}

function topologicalSortSubset(
  subset: SceneObject[],
  getDeps: (obj: SceneObject) => string[],
): { ordered: SceneObject[]; cycleNodes: SceneObject[] } {
  const indexMap = new Map<string, number>();
  const subsetMap = new Map<string, SceneObject>();
  subset.forEach((obj, idx) => {
    indexMap.set(obj.id, idx);
    subsetMap.set(obj.id, obj);
  });

  const inDegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();

  for (const obj of subset) {
    inDegree.set(obj.id, 0);
    dependents.set(obj.id, []);
  }

  for (const obj of subset) {
    const uniqueDeps = new Set(getDeps(obj));
    for (const depId of uniqueDeps) {
      if (depId === obj.id || !subsetMap.has(depId)) {
        continue;
      }
      dependents.get(depId)!.push(obj.id);
      inDegree.set(obj.id, (inDegree.get(obj.id) ?? 0) + 1);
    }
  }

  const ready: SceneObject[] = subset.filter((obj) => (inDegree.get(obj.id) ?? 0) === 0);
  const ordered: SceneObject[] = [];

  while (ready.length > 0) {
    ready.sort((a, b) => (indexMap.get(a.id) ?? 0) - (indexMap.get(b.id) ?? 0));
    const current = ready.shift()!;
    ordered.push(current);

    for (const nextId of dependents.get(current.id) ?? []) {
      const deg = (inDegree.get(nextId) ?? 1) - 1;
      inDegree.set(nextId, deg);
      if (deg === 0) {
        ready.push(subsetMap.get(nextId)!);
      }
    }
  }

  if (ordered.length === subset.length) {
    return { ordered, cycleNodes: [] };
  }

  const emittedIds = new Set(ordered.map((o) => o.id));
  const cycleNodes = subset.filter((o) => !emittedIds.has(o.id));
  return {
    ordered: [...ordered, ...cycleNodes],
    cycleNodes,
  };
}

/**
 * Computes the final lifecycle state of all objects after running all enabled timeline steps.
 */
function simulateFinalLifecycle(doc: SceneDocument): Map<string, LifecycleState> {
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
          typeof action.params.toObjectId === "string" ? action.params.toObjectId : "";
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
 * Performs comprehensive static validation on a SceneDocument:
 * - Settings & identifier validation
 * - Object props, expression safety, and reference integrity (including ValueTracker/Area/Dynamic Dot/Tangent)
 * - Topological dependency sorting & cycle detection
 * - Timeline lifecycle state machine (`UNBORN -> ACTIVE -> REPLACED | EXITED`) & always_redraw conflict checks
 */
export function validateScene(doc: SceneDocument): ValidationResult {
  const diagnostics: Diagnostic[] = [];

  // 1. Validate sceneClassName
  const clsName = doc.settings.sceneClassName.trim();
  if (!clsName || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(clsName)) {
    diagnostics.push({
      severity: "error",
      code: "INVALID_SCENE_CLASS_NAME",
      message: `场景类名 "${doc.settings.sceneClassName}" 不是有效的 Python 标识符（应仅包含字母、数字和下划线且不以数字开头）。`,
      messageEn: `Scene class name "${doc.settings.sceneClassName}" is not a valid Python identifier.`,
    });
  } else if (PYTHON_KEYWORDS.has(clsName) || clsName === "Scene") {
    diagnostics.push({
      severity: "warning",
      code: "RESERVED_SCENE_CLASS_NAME",
      message: `场景类名 "${clsName}" 与 Python 关键字或 Manim 基类冲突，导出时将自动重命名。`,
      messageEn: `Scene class name "${clsName}" conflicts with a Python keyword or Manim base class and will be renamed automatically.`,
    });
  }

  // 2. Build object lookup & detect duplicate IDs
  const objectMap = new Map<string, SceneObject>();
  for (const obj of doc.objects) {
    if (objectMap.has(obj.id)) {
      diagnostics.push({
        severity: "error",
        code: "DUPLICATE_OBJECT_ID",
        nodeId: obj.id,
        message: `存在重复的对象 ID "${obj.id}"（对象「${obj.name}」）。`,
        messageEn: `Duplicate object ID "${obj.id}" on "${obj.name}".`,
      });
    } else {
      objectMap.set(obj.id, obj);
    }
  }

  // 3. Per-object static checks
  const topCandidates: SceneObject[] = [];
  const lazyCandidates: SceneObject[] = [];

  for (const obj of doc.objects) {
    const descriptor = objectRegistry[obj.type];
    if (!descriptor) {
      diagnostics.push({
        severity: "error",
        code: "UNKNOWN_OBJECT_TYPE",
        nodeId: obj.id,
        message: `未知的对象类型 "${String(obj.type)}"。`,
        messageEn: `Unknown object type "${String(obj.type)}".`,
      });
      continue;
    }

    if (descriptor.emitTiming === "lazy") {
      lazyCandidates.push(obj);
    } else {
      topCandidates.push(obj);
    }

    // Placement reference validation
    if (obj.placement?.mode === "next_to") {
      const targetId = obj.placement.targetId;
      if (!targetId) {
        diagnostics.push({
          severity: "error",
          code: "DANGLING_PLACEMENT_REF",
          nodeId: obj.id,
          message: `对象「${obj.name}」启用了相对定位 (next_to)，但尚未选择参考对象。`,
          messageEn: `"${obj.name}" uses relative placement (next_to) without a target object.`,
        });
      } else if (targetId === obj.id) {
        diagnostics.push({
          severity: "error",
          code: "SELF_PLACEMENT_REF",
          nodeId: obj.id,
          message: `对象「${obj.name}」不能将自身设为相对定位参考对象。`,
          messageEn: `"${obj.name}" cannot use itself as a next_to target.`,
        });
      } else {
        const target = objectMap.get(targetId);
        if (!target) {
          diagnostics.push({
            severity: "error",
            code: "DANGLING_PLACEMENT_REF",
            nodeId: obj.id,
            message: `对象「${obj.name}」的相对定位参考对象不存在（可能已被删除）。`,
            messageEn: `The next_to target of "${obj.name}" does not exist (it may have been deleted).`,
          });
        } else if (isObjectNonVisual(target)) {
          diagnostics.push({
            severity: "error",
            code: "NON_VISUAL_TARGET_ERROR",
            nodeId: obj.id,
            message: `对象「${obj.name}」不能相对非可视化控制器「${target.name}」定位。`,
            messageEn: `"${obj.name}" cannot be placed next_to non-visual controller "${target.name}".`,
          });
        } else if (
          descriptor.emitTiming === "top" &&
          objectRegistry[target.type]?.emitTiming === "lazy"
        ) {
          diagnostics.push({
            severity: "error",
            code: "TOP_DEPENDS_ON_LAZY",
            nodeId: obj.id,
            message: `对象「${obj.name}」不能相对延迟创建的对象「${target.name}」进行初始定位。`,
            messageEn: `"${obj.name}" cannot use lazily created object "${target.name}" as initial next_to target.`,
          });
        }
      }
    }

    // Type-specific checks
    switch (obj.type) {
      case "math_tex": {
        if (!obj.props.latex.trim()) {
          diagnostics.push({
            severity: "error",
            code: "EMPTY_LATEX",
            nodeId: obj.id,
            message: `数学公式「${obj.name}」的 LaTeX 内容不能为空。`,
            messageEn: `LaTeX content for "${obj.name}" cannot be empty.`,
          });
        } else if (hasUnbalancedLatexBraces(obj.props.latex)) {
          diagnostics.push({
            severity: "warning",
            code: "UNBALANCED_LATEX_BRACES",
            nodeId: obj.id,
            message: `数学公式「${obj.name}」中的花括号 "{" 与 "}" 数量不匹配，可能导致 LaTeX 编译报错。`,
            messageEn: `Unbalanced curly braces "{" / "}" in MathTex "${obj.name}" may cause a LaTeX compile error.`,
          });
        }
        break;
      }
      case "text": {
        if (!obj.props.content.trim()) {
          diagnostics.push({
            severity: "warning",
            code: "EMPTY_TEXT",
            nodeId: obj.id,
            message: `文字对象「${obj.name}」的内容为空。`,
            messageEn: `Text object "${obj.name}" has empty content.`,
          });
        }
        break;
      }
      case "axes": {
        const [xMin, xMax, xStep] = obj.props.xRange;
        const [yMin, yMax, yStep] = obj.props.yRange;
        if (!(xMin < xMax) || !(xStep > 0)) {
          diagnostics.push({
            severity: "error",
            code: "INVALID_AXES_RANGE",
            nodeId: obj.id,
            message: `坐标系「${obj.name}」的 X 轴范围无效（要求 最小值 < 最大值 且 步长 > 0）。`,
            messageEn: `Invalid X range on Axes "${obj.name}" (requires min < max and step > 0).`,
          });
        }
        if (!(yMin < yMax) || !(yStep > 0)) {
          diagnostics.push({
            severity: "error",
            code: "INVALID_AXES_RANGE",
            nodeId: obj.id,
            message: `坐标系「${obj.name}」的 Y 轴范围无效（要求 最小值 < 最大值 且 步长 > 0）。`,
            messageEn: `Invalid Y range on Axes "${obj.name}" (requires min < max and step > 0).`,
          });
        }
        break;
      }
      case "function_plot": {
        const axesId = obj.props.axesId;
        if (!axesId) {
          diagnostics.push({
            severity: "error",
            code: "DANGLING_AXES_REF",
            nodeId: obj.id,
            message: `函数曲线「${obj.name}」尚未关联任何二维坐标系，请先添加一个坐标系并绑定。`,
            messageEn: `Function Plot "${obj.name}" is not linked to any 2D Axes.`,
          });
        } else {
          const target = objectMap.get(axesId);
          if (!target) {
            diagnostics.push({
              severity: "error",
              code: "DANGLING_AXES_REF",
              nodeId: obj.id,
              message: `函数曲线「${obj.name}」关联的坐标系不存在（可能已被删除）。`,
              messageEn: `The Axes linked by Function Plot "${obj.name}" does not exist.`,
            });
          } else if (target.type !== "axes") {
            diagnostics.push({
              severity: "error",
              code: "INVALID_AXES_REF_TYPE",
              nodeId: obj.id,
              message: `函数曲线「${obj.name}」只能关联二维坐标系，不能关联「${target.name}」。`,
              messageEn: `Function Plot "${obj.name}" must reference a 2D Axes, not "${target.name}".`,
            });
          }
        }

        const sanitized = sanitizeMathExpression(obj.props.expression);
        if (!sanitized.ok) {
          diagnostics.push({
            severity: "error",
            code: "INVALID_EXPRESSION",
            nodeId: obj.id,
            message: `函数曲线「${obj.name}」表达式有误：${sanitized.error}`,
            messageEn: `Invalid expression on "${obj.name}": ${sanitized.errorEn ?? sanitized.error}`,
          });
        }

        if (obj.props.xRange && !(obj.props.xRange[0] < obj.props.xRange[1])) {
          diagnostics.push({
            severity: "error",
            code: "INVALID_PLOT_RANGE",
            nodeId: obj.id,
            message: `函数曲线「${obj.name}」的定义域范围无效（要求起点小于终点）。`,
            messageEn: `Invalid domain xRange on "${obj.name}" (start must be less than end).`,
          });
        }
        break;
      }
      case "value_tracker": {
        if (!(obj.props.min < obj.props.max) || !(obj.props.step > 0)) {
          diagnostics.push({
            severity: "error",
            code: "INVALID_TRACKER_RANGE",
            nodeId: obj.id,
            message: `参数追踪器「${obj.name}」范围无效（要求 最小值 < 最大值 且 步长 > 0）。`,
            messageEn: `Invalid range on ValueTracker "${obj.name}" (requires min < max and step > 0).`,
          });
        }
        break;
      }
      case "area": {
        const axesId = obj.props.axesId?.trim();
        const plotId = obj.props.functionPlotId?.trim();
        const trackerId = obj.props.trackerId?.trim();

        const axesTarget = axesId ? objectMap.get(axesId) : undefined;
        if (!axesId || !axesTarget) {
          diagnostics.push({
            severity: "error",
            code: "DANGLING_AXES_REF",
            nodeId: obj.id,
            message: `面积阴影「${obj.name}」未关联有效的二维坐标系。`,
            messageEn: `Area "${obj.name}" requires a valid 2D Axes reference.`,
          });
        } else if (axesTarget.type !== "axes") {
          diagnostics.push({
            severity: "error",
            code: "INVALID_AXES_REF_TYPE",
            nodeId: obj.id,
            message: `面积阴影「${obj.name}」只能关联二维坐标系，不能关联「${axesTarget.name}」。`,
            messageEn: `Area "${obj.name}" must link to an Axes, not "${axesTarget.name}".`,
          });
        }

        const plotTarget = plotId ? objectMap.get(plotId) : undefined;
        if (!plotId || !plotTarget) {
          diagnostics.push({
            severity: "error",
            code: "DANGLING_PLOT_REF",
            nodeId: obj.id,
            message: `面积阴影「${obj.name}」未关联有效的函数曲线。`,
            messageEn: `Area "${obj.name}" requires a valid Function Plot reference.`,
          });
        } else if (plotTarget.type !== "function_plot") {
          diagnostics.push({
            severity: "error",
            code: "INVALID_PLOT_REF_TYPE",
            nodeId: obj.id,
            message: `面积阴影「${obj.name}」只能关联函数曲线，不能关联「${plotTarget.name}」。`,
            messageEn: `Area "${obj.name}" must link to a Function Plot, not "${plotTarget.name}".`,
          });
        }

        if (trackerId) {
          const trackerTarget = objectMap.get(trackerId);
          if (!trackerTarget) {
            diagnostics.push({
              severity: "error",
              code: "DANGLING_TRACKER_REF",
              nodeId: obj.id,
              message: `面积阴影「${obj.name}」关联的参数追踪器不存在（可能已被删除）。`,
              messageEn: `The ValueTracker linked by Area "${obj.name}" does not exist.`,
            });
          } else if (trackerTarget.type !== "value_tracker") {
            diagnostics.push({
              severity: "error",
              code: "INVALID_TRACKER_REF_TYPE",
              nodeId: obj.id,
              message: `面积阴影「${obj.name}」只能绑定参数追踪器，不能绑定「${trackerTarget.name}」。`,
              messageEn: `Area "${obj.name}" must link to a ValueTracker, not "${trackerTarget.name}".`,
            });
          }
        } else if (obj.props.xMin === obj.props.xMax) {
          diagnostics.push({
            severity: "warning",
            code: "ZERO_WIDTH_AREA",
            nodeId: obj.id,
            message: `静态面积阴影「${obj.name}」的 xMin 与 xMax 相等，面积宽度为 0。`,
            messageEn: `Static Area "${obj.name}" has xMin == xMax (zero width).`,
          });
        }
        break;
      }
      case "arrow": {
        if (
          obj.props.start[0] === obj.props.end[0] &&
          obj.props.start[1] === obj.props.end[1]
        ) {
          diagnostics.push({
            severity: "warning",
            code: "ZERO_LENGTH_ARROW",
            nodeId: obj.id,
            message: `箭头「${obj.name}」的起点与终点重合，渲染结果可能不可见。`,
            messageEn: `Arrow "${obj.name}" has identical start and end points.`,
          });
        }
        break;
      }
      case "surrounding_rectangle": {
        const targetId = obj.props.targetId;
        if (!targetId) {
          diagnostics.push({
            severity: "error",
            code: "DANGLING_TARGET_REF",
            nodeId: obj.id,
            message: `高亮框「${obj.name}」尚未选择框选目标对象。`,
            messageEn: `Highlight Box "${obj.name}" has no target object selected.`,
          });
        } else if (targetId === obj.id) {
          diagnostics.push({
            severity: "error",
            code: "SELF_REFERENCE",
            nodeId: obj.id,
            message: `高亮框「${obj.name}」不能框选自身。`,
            messageEn: `Highlight Box "${obj.name}" cannot target itself.`,
          });
        } else {
          const targetObj = objectMap.get(targetId);
          if (!targetObj) {
            diagnostics.push({
              severity: "error",
              code: "DANGLING_TARGET_REF",
              nodeId: obj.id,
              message: `高亮框「${obj.name}」指向的目标对象不存在（可能已被删除）。`,
              messageEn: `The target object of Highlight Box "${obj.name}" does not exist.`,
            });
          } else if (isObjectNonVisual(targetObj)) {
            diagnostics.push({
              severity: "error",
              code: "NON_VISUAL_TARGET_ERROR",
              nodeId: obj.id,
              message: `高亮框「${obj.name}」不能框选非可视化控制器「${targetObj.name}」。`,
              messageEn: `Highlight Box "${obj.name}" cannot wrap non-visual controller "${targetObj.name}".`,
            });
          }
        }
        break;
      }
      case "dot": {
        const axesId = obj.props.axesId?.trim();
        const plotId = obj.props.functionPlotId?.trim();
        const trackerId = obj.props.trackerId?.trim();

        if (axesId) {
          const target = objectMap.get(axesId);
          if (!target) {
            diagnostics.push({
              severity: "error",
              code: "DANGLING_AXES_REF",
              nodeId: obj.id,
              message: `标记点「${obj.name}」绑定的坐标系不存在（可能已被删除）。`,
              messageEn: `The Axes linked by Dot "${obj.name}" does not exist.`,
            });
          } else if (target.type !== "axes") {
            diagnostics.push({
              severity: "error",
              code: "INVALID_AXES_REF_TYPE",
              nodeId: obj.id,
              message: `标记点「${obj.name}」只能绑定到二维坐标系，不能绑定到「${target.name}」。`,
              messageEn: `Dot "${obj.name}" can only link to a 2D Axes, not "${target.name}".`,
            });
          }
        }

        if (plotId) {
          const plotTarget = objectMap.get(plotId);
          if (!plotTarget) {
            diagnostics.push({
              severity: "error",
              code: "DANGLING_PLOT_REF",
              nodeId: obj.id,
              message: `标记点「${obj.name}」绑定的函数曲线不存在（可能已被删除）。`,
              messageEn: `The Function Plot linked by Dot "${obj.name}" does not exist.`,
            });
          } else if (plotTarget.type !== "function_plot") {
            diagnostics.push({
              severity: "error",
              code: "INVALID_PLOT_REF_TYPE",
              nodeId: obj.id,
              message: `标记点「${obj.name}」的曲线联动只能选择函数曲线，不能选择「${plotTarget.name}」。`,
              messageEn: `Dot "${obj.name}" must link to a Function Plot, not "${plotTarget.name}".`,
            });
          }
        }

        if (trackerId) {
          const trackerTarget = objectMap.get(trackerId);
          if (!trackerTarget) {
            diagnostics.push({
              severity: "error",
              code: "DANGLING_TRACKER_REF",
              nodeId: obj.id,
              message: `标记点「${obj.name}」绑定的参数追踪器不存在（可能已被删除）。`,
              messageEn: `The ValueTracker linked by Dot "${obj.name}" does not exist.`,
            });
          } else if (trackerTarget.type !== "value_tracker") {
            diagnostics.push({
              severity: "error",
              code: "INVALID_TRACKER_REF_TYPE",
              nodeId: obj.id,
              message: `标记点「${obj.name}」只能绑定参数追踪器，不能绑定「${trackerTarget.name}」。`,
              messageEn: `Dot "${obj.name}" must link to a ValueTracker, not "${trackerTarget.name}".`,
            });
          }
        }

        if ((plotId || trackerId) && !(axesId && plotId && trackerId)) {
          diagnostics.push({
            severity: "warning",
            code: "INCOMPLETE_DYNAMIC_DOT",
            nodeId: obj.id,
            message: `标记点「${obj.name}」启用曲线动态联动需同时绑定「坐标系」「函数曲线」和「参数追踪器」。`,
            messageEn: `Dynamic curve Dot "${obj.name}" requires Axes, Function Plot, and ValueTracker to all be linked.`,
          });
        }
        break;
      }
      case "line": {
        if (obj.props.mode === "tangent") {
          const axesId = obj.props.axesId?.trim();
          const plotId = obj.props.functionPlotId?.trim();
          const trackerId = obj.props.trackerId?.trim();

          const axesTarget = axesId ? objectMap.get(axesId) : undefined;
          if (!axesId || !axesTarget) {
            diagnostics.push({
              severity: "error",
              code: "DANGLING_AXES_REF",
              nodeId: obj.id,
              message: `动态切线「${obj.name}」未关联有效的二维坐标系。`,
              messageEn: `Dynamic tangent Line "${obj.name}" requires a valid 2D Axes.`,
            });
          } else if (axesTarget.type !== "axes") {
            diagnostics.push({
              severity: "error",
              code: "INVALID_AXES_REF_TYPE",
              nodeId: obj.id,
              message: `动态切线「${obj.name}」只能关联二维坐标系，不能关联「${axesTarget.name}」。`,
              messageEn: `Dynamic tangent Line "${obj.name}" must link to a 2D Axes, not "${axesTarget.name}".`,
            });
          }

          const plotTarget = plotId ? objectMap.get(plotId) : undefined;
          if (!plotId || !plotTarget) {
            diagnostics.push({
              severity: "error",
              code: "DANGLING_PLOT_REF",
              nodeId: obj.id,
              message: `动态切线「${obj.name}」未关联有效的函数曲线。`,
              messageEn: `Dynamic tangent Line "${obj.name}" requires a valid Function Plot.`,
            });
          } else if (plotTarget.type !== "function_plot") {
            diagnostics.push({
              severity: "error",
              code: "INVALID_PLOT_REF_TYPE",
              nodeId: obj.id,
              message: `动态切线「${obj.name}」只能关联函数曲线，不能关联「${plotTarget.name}」。`,
              messageEn: `Dynamic tangent Line "${obj.name}" must link to a Function Plot, not "${plotTarget.name}".`,
            });
          }

          const trackerTarget = trackerId ? objectMap.get(trackerId) : undefined;
          if (!trackerId || !trackerTarget) {
            diagnostics.push({
              severity: "error",
              code: "DANGLING_TRACKER_REF",
              nodeId: obj.id,
              message: `动态切线「${obj.name}」未关联有效的参数追踪器。`,
              messageEn: `Dynamic tangent Line "${obj.name}" requires a valid ValueTracker.`,
            });
          } else if (trackerTarget.type !== "value_tracker") {
            diagnostics.push({
              severity: "error",
              code: "INVALID_TRACKER_REF_TYPE",
              nodeId: obj.id,
              message: `动态切线「${obj.name}」只能绑定参数追踪器，不能绑定「${trackerTarget.name}」。`,
              messageEn: `Dynamic tangent Line "${obj.name}" must link to a ValueTracker, not "${trackerTarget.name}".`,
            });
          }
        } else if (
          obj.props.start[0] === obj.props.end[0] &&
          obj.props.start[1] === obj.props.end[1]
        ) {
          diagnostics.push({
            severity: "warning",
            code: "ZERO_LENGTH_LINE",
            nodeId: obj.id,
            message: `线段「${obj.name}」的起点与终点重合，渲染结果可能不可见。`,
            messageEn: `Line "${obj.name}" has identical start and end points.`,
          });
        }
        break;
      }
      case "brace": {
        const targetId = obj.props.targetId;
        if (!targetId) {
          diagnostics.push({
            severity: "error",
            code: "DANGLING_TARGET_REF",
            nodeId: obj.id,
            message: `大括号标注「${obj.name}」尚未选择标注目标对象。`,
            messageEn: `Brace "${obj.name}" has no target object selected.`,
          });
        } else if (targetId === obj.id) {
          diagnostics.push({
            severity: "error",
            code: "SELF_REFERENCE",
            nodeId: obj.id,
            message: `大括号标注「${obj.name}」不能标注自身。`,
            messageEn: `Brace "${obj.name}" cannot target itself.`,
          });
        } else {
          const targetObj = objectMap.get(targetId);
          if (!targetObj) {
            diagnostics.push({
              severity: "error",
              code: "DANGLING_TARGET_REF",
              nodeId: obj.id,
              message: `大括号标注「${obj.name}」指向的目标对象不存在（可能已被删除）。`,
              messageEn: `The target object of Brace "${obj.name}" does not exist.`,
            });
          } else if (isObjectNonVisual(targetObj)) {
            diagnostics.push({
              severity: "error",
              code: "NON_VISUAL_TARGET_ERROR",
              nodeId: obj.id,
              message: `大括号标注「${obj.name}」不能标注非可视化控制器「${targetObj.name}」。`,
              messageEn: `Brace "${obj.name}" cannot annotate non-visual controller "${targetObj.name}".`,
            });
          }
        }
        if (
          obj.props.labelIsLatex &&
          obj.props.label.trim() &&
          hasUnbalancedLatexBraces(obj.props.label)
        ) {
          diagnostics.push({
            severity: "warning",
            code: "UNBALANCED_LATEX_BRACES",
            nodeId: obj.id,
            message: `大括号标注「${obj.name}」的 LaTeX 文本中花括号不匹配，可能导致编译报错。`,
            messageEn: `Unbalanced curly braces in Brace "${obj.name}" LaTeX label.`,
          });
        }
        break;
      }
      case "number_line": {
        const [xMin, xMax, xStep] = obj.props.xRange;
        if (!(xMin < xMax) || !(xStep > 0)) {
          diagnostics.push({
            severity: "error",
            code: "INVALID_NUMBER_LINE_RANGE",
            nodeId: obj.id,
            message: `数轴「${obj.name}」的数值范围无效（要求 最小值 < 最大值 且 步长 > 0）。`,
            messageEn: `Invalid range on NumberLine "${obj.name}" (requires min < max and step > 0).`,
          });
        }
        break;
      }
      default:
        break;
    }
  }

  // 4. Topological sort & cycle detection for top objects and lazy objects
  const topSort = topologicalSortSubset(topCandidates, (obj) =>
    objectRegistry[obj.type].getDependencies(obj),
  );
  const lazySort = topologicalSortSubset(lazyCandidates, (obj) =>
    objectRegistry[obj.type].getDependencies(obj),
  );

  const hasCycle = topSort.cycleNodes.length > 0 || lazySort.cycleNodes.length > 0;
  for (const node of [...topSort.cycleNodes, ...lazySort.cycleNodes]) {
    diagnostics.push({
      severity: "error",
      code: "DEPENDENCY_CYCLE",
      nodeId: node.id,
      message: `对象「${node.name}」存在循环依赖关系，请检查相对定位 (next_to) 或引用目标。`,
      messageEn: `Dependency cycle detected involving "${node.name}". Check next_to or linked object references.`,
    });
  }

  // 5. Timeline & Lifecycle state machine
  const lifecycle = new Map<string, LifecycleState>();
  for (const obj of doc.objects) {
    // Non-visual controllers (e.g. ValueTracker) are ACTIVE immediately without an entrance step!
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
          action.type === "set_value" ? "参数追踪器（ValueTracker）" : "数学公式（MathTex）";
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

      // Detect always_redraw + ValueTracker parallel updater freeze conflict!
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
          typeof action.params.toObjectId === "string" ? action.params.toObjectId : "";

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
            if (stepAnimatedIds.has(toObjectId) || stepTransformTargets.has(toObjectId)) {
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

  return {
    diagnostics,
    topOrder: topSort.ordered,
    lazyObjects: lazySort.ordered,
    hasCycle,
  };
}
