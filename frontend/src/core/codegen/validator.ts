import type {
  Diagnostic,
  SceneDocument,
  SceneObject,
} from "../ir/types";
import { animationRegistry, objectRegistry } from "../registry";
import { sanitizeMathExpression } from "./exprSanitizer";
import { PYTHON_KEYWORDS } from "./pyFormat";

export interface ValidationResult {
  diagnostics: Diagnostic[];
  topOrder: SceneObject[];
  lazyObjects: SceneObject[];
  hasCycle: boolean;
}

type LifecycleState = "UNBORN" | "ACTIVE" | "REPLACED" | "EXITED";

function hasUnbalancedLatexBraces(latex: string): boolean {
  let depth = 0;
  for (let i = 0; i < latex.length; i += 1) {
    const ch = latex[i];
    if (ch === "\\") {
      // Skip escaped character such as \{ or \}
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

  // Kahn's algorithm picking lowest original index first for deterministic output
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
 * Performs comprehensive static validation on a SceneDocument:
 * - Settings & identifier validation
 * - Object props, expression safety, and reference integrity
 * - Topological dependency sorting & cycle detection
 * - Timeline lifecycle state machine (`UNBORN -> ACTIVE -> REPLACED | EXITED`)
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
    });
  } else if (PYTHON_KEYWORDS.has(clsName) || clsName === "Scene") {
    diagnostics.push({
      severity: "warning",
      code: "RESERVED_SCENE_CLASS_NAME",
      message: `场景类名 "${clsName}" 与 Python 关键字或 Manim 基类冲突，导出时将自动重命名。`,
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
        });
      } else if (targetId === obj.id) {
        diagnostics.push({
          severity: "error",
          code: "SELF_PLACEMENT_REF",
          nodeId: obj.id,
          message: `对象「${obj.name}」不能将自身设为相对定位参考对象。`,
        });
      } else {
        const target = objectMap.get(targetId);
        if (!target) {
          diagnostics.push({
            severity: "error",
            code: "DANGLING_PLACEMENT_REF",
            nodeId: obj.id,
            message: `对象「${obj.name}」的相对定位参考对象不存在（可能已被删除）。`,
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
          });
        } else if (hasUnbalancedLatexBraces(obj.props.latex)) {
          diagnostics.push({
            severity: "warning",
            code: "UNBALANCED_LATEX_BRACES",
            nodeId: obj.id,
            message: `数学公式「${obj.name}」中的花括号 "{" 与 "}" 数量不匹配，可能导致 LaTeX 编译报错。`,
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
          });
        }
        if (!(yMin < yMax) || !(yStep > 0)) {
          diagnostics.push({
            severity: "error",
            code: "INVALID_AXES_RANGE",
            nodeId: obj.id,
            message: `坐标系「${obj.name}」的 Y 轴范围无效（要求 最小值 < 最大值 且 步长 > 0）。`,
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
          });
        } else {
          const target = objectMap.get(axesId);
          if (!target) {
            diagnostics.push({
              severity: "error",
              code: "DANGLING_AXES_REF",
              nodeId: obj.id,
              message: `函数曲线「${obj.name}」关联的坐标系不存在（可能已被删除）。`,
            });
          } else if (target.type !== "axes") {
            diagnostics.push({
              severity: "error",
              code: "INVALID_AXES_REF_TYPE",
              nodeId: obj.id,
              message: `函数曲线「${obj.name}」只能关联二维坐标系，不能关联「${target.name}」。`,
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
          });
        }

        if (obj.props.xRange && !(obj.props.xRange[0] < obj.props.xRange[1])) {
          diagnostics.push({
            severity: "error",
            code: "INVALID_PLOT_RANGE",
            nodeId: obj.id,
            message: `函数曲线「${obj.name}」的定义域范围无效（要求起点小于终点）。`,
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
          });
        } else if (targetId === obj.id) {
          diagnostics.push({
            severity: "error",
            code: "SELF_REFERENCE",
            nodeId: obj.id,
            message: `高亮框「${obj.name}」不能框选自身。`,
          });
        } else if (!objectMap.has(targetId)) {
          diagnostics.push({
            severity: "error",
            code: "DANGLING_TARGET_REF",
            nodeId: obj.id,
            message: `高亮框「${obj.name}」指向的目标对象不存在（可能已被删除）。`,
          });
        }
        break;
      }
      case "dot": {
        const axesId = obj.props.axesId?.trim();
        if (axesId) {
          const target = objectMap.get(axesId);
          if (!target) {
            diagnostics.push({
              severity: "error",
              code: "DANGLING_AXES_REF",
              nodeId: obj.id,
              message: `标记点「${obj.name}」绑定的坐标系不存在（可能已被删除）。`,
            });
          } else if (target.type !== "axes") {
            diagnostics.push({
              severity: "error",
              code: "INVALID_AXES_REF_TYPE",
              nodeId: obj.id,
              message: `标记点「${obj.name}」只能绑定到二维坐标系，不能绑定到「${target.name}」。`,
            });
          }
        }
        break;
      }
      case "line": {
        if (
          obj.props.start[0] === obj.props.end[0] &&
          obj.props.start[1] === obj.props.end[1]
        ) {
          diagnostics.push({
            severity: "warning",
            code: "ZERO_LENGTH_LINE",
            nodeId: obj.id,
            message: `线段「${obj.name}」的起点与终点重合，渲染结果可能不可见。`,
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
          });
        } else if (targetId === obj.id) {
          diagnostics.push({
            severity: "error",
            code: "SELF_REFERENCE",
            nodeId: obj.id,
            message: `大括号标注「${obj.name}」不能标注自身。`,
          });
        } else if (!objectMap.has(targetId)) {
          diagnostics.push({
            severity: "error",
            code: "DANGLING_TARGET_REF",
            nodeId: obj.id,
            message: `大括号标注「${obj.name}」指向的目标对象不存在（可能已被删除）。`,
          });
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
    });
  }

  // 5. Timeline & Lifecycle state machine
  const lifecycle = new Map<string, LifecycleState>();
  for (const obj of doc.objects) {
    lifecycle.set(obj.id, "UNBORN");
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
      });
      continue;
    }

    const stepAnimatedIds = new Set<string>();
    const stepTransformTargets = new Set<string>();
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
        });
      } else {
        stepAnimatedIds.add(action.objectId);
      }

      if (
        animDesc.allowedObjectTypes &&
        !animDesc.allowedObjectTypes.includes(obj.type)
      ) {
        diagnostics.push({
          severity: "error",
          code: "INCOMPATIBLE_ANIMATION_OBJECT",
          stepId: step.id,
          actionId: action.id,
          nodeId: obj.id,
          message: `「${animDesc.displayName}」仅支持数学公式对象，不能应用于「${obj.name}」。`,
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
          });
        } else if (toObjectId === obj.id) {
          diagnostics.push({
            severity: "error",
            code: "SELF_TRANSFORM_TARGET",
            stepId: step.id,
            actionId: action.id,
            nodeId: obj.id,
            message: `公式「${obj.name}」不能向自身执行 TransformMatchingTex 变形。`,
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
            });
          } else if (toObj.type !== "math_tex") {
            diagnostics.push({
              severity: "error",
              code: "INVALID_TRANSFORM_TARGET_TYPE",
              stepId: step.id,
              actionId: action.id,
              nodeId: obj.id,
              message: `公式变形的目标「${toObj.name}」必须是数学公式（MathTex）类型。`,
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
              });
            } else if (toState === "ACTIVE") {
              diagnostics.push({
                severity: "warning",
                code: "TRANSFORM_TARGET_ALREADY_ACTIVE",
                stepId: step.id,
                actionId: action.id,
                nodeId: toObj.id,
                message: `目标公式「${toObj.name}」已在舞台中，TransformMatchingTex 通常用于变形到尚未出场的新公式。`,
              });
            }

            pendingTransitions.push({ id: toObjectId, next: "ACTIVE" });
          }
        }
      }

      // Check source lifecycle state
      if (curState === "REPLACED") {
        diagnostics.push({
          severity: "error",
          code: "USE_AFTER_REPLACE",
          stepId: step.id,
          actionId: action.id,
          nodeId: obj.id,
          message: `对象「${obj.name}」已被 TransformMatchingTex 替换离场，不能再对其执行「${animDesc.displayName}」。`,
        });
      } else if (curState === "EXITED" && animDesc.lifecycleEffect !== "enter") {
        diagnostics.push({
          severity: "warning",
          code: "USE_AFTER_EXIT",
          stepId: step.id,
          actionId: action.id,
          nodeId: obj.id,
          message: `对象「${obj.name}」已淡出离场，再执行「${animDesc.displayName}」可能不会显示预期效果。`,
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
          });
        } else if (animDesc.lifecycleEffect === "exit") {
          diagnostics.push({
            severity: "warning",
            code: "EXIT_UNBORN_OBJECT",
            stepId: step.id,
            actionId: action.id,
            nodeId: obj.id,
            message: `对象「${obj.name}」尚未入场却执行了淡出离场。`,
          });
        } else {
          diagnostics.push({
            severity: "warning",
            code: "ANIMATE_UNBORN_OBJECT",
            stepId: step.id,
            actionId: action.id,
            nodeId: obj.id,
            message: `对象「${obj.name}」尚未入场，建议先添加入场动画再执行「${animDesc.displayName}」。`,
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
        });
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
          });
        }
      }

      // Queue lifecycle transition for source object
      if (curState !== "REPLACED") {
        if (animDesc.lifecycleEffect === "enter") {
          pendingTransitions.push({ id: obj.id, next: "ACTIVE" });
        } else if (animDesc.lifecycleEffect === "morph_replace") {
          pendingTransitions.push({ id: obj.id, next: "REPLACED" });
        } else if (animDesc.lifecycleEffect === "exit") {
          pendingTransitions.push({ id: obj.id, next: "EXITED" });
        } else if (curState === "UNBORN") {
          // Manim adds un-added mobjects on first play; avoid cascading duplicate warnings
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
