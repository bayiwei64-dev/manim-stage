import { getFrameBounds } from "../../helpers/frameBounds";
import { findUnsafeIsolatedSubstrings } from "../../helpers/latexTokens";
import type { Diagnostic, SceneDocument, SceneObject } from "../../ir/types";
import { isObjectNonVisual, objectRegistry } from "../../registry";
import { sanitizeMathExpression } from "../exprSanitizer";
import { PYTHON_KEYWORDS } from "../pyFormat";

const PLACEMENT_IGNORED_TYPES = new Set<SceneObject["type"]>([
  "arrow",
  "line",
  "function_plot",
  "area",
  "surrounding_rectangle",
  "brace",
  "value_tracker",
]);

function isPointOutsideFrame(
  pt: [number, number],
  halfW: number,
  halfH: number,
): boolean {
  return Math.abs(pt[0]) > halfW || Math.abs(pt[1]) > halfH;
}

function hasNonAsciiChars(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) > 0x7f) {
      return true;
    }
  }
  return false;
}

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

export function validateSceneSettings(
  doc: SceneDocument,
  diagnostics: Diagnostic[],
): void {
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
}

export function buildObjectMap(
  doc: SceneDocument,
  diagnostics: Diagnostic[],
): Map<string, SceneObject> {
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
  return objectMap;
}

function validatePlacement(
  obj: SceneObject,
  emitTiming: "top" | "lazy",
  objectMap: Map<string, SceneObject>,
  diagnostics: Diagnostic[],
): void {
  if (obj.placement?.mode !== "next_to") {
    return;
  }

  const targetId = obj.placement.targetId;
  if (!targetId) {
    diagnostics.push({
      severity: "error",
      code: "DANGLING_PLACEMENT_REF",
      nodeId: obj.id,
      message: `对象「${obj.name}」启用了相对定位 (next_to)，但尚未选择参考对象。`,
      messageEn: `"${obj.name}" uses relative placement (next_to) without a target object.`,
    });
    return;
  }

  if (targetId === obj.id) {
    diagnostics.push({
      severity: "error",
      code: "SELF_PLACEMENT_REF",
      nodeId: obj.id,
      message: `对象「${obj.name}」不能将自身设为相对定位参考对象。`,
      messageEn: `"${obj.name}" cannot use itself as a next_to target.`,
    });
    return;
  }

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
    emitTiming === "top" &&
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

function validateObjectProps(
  obj: SceneObject,
  doc: SceneDocument,
  objectMap: Map<string, SceneObject>,
  diagnostics: Diagnostic[],
): void {
  const frame = getFrameBounds(doc.settings.aspectRatio);

  // Frame-bounds check for explicit coordinate placements
  if (
    !isObjectNonVisual(obj) &&
    !PLACEMENT_IGNORED_TYPES.has(obj.type) &&
    !(obj.type === "dot" && obj.props.axesId?.trim()) &&
    obj.placement?.mode === "coordinates" &&
    isPointOutsideFrame([obj.placement.x, obj.placement.y], frame.halfW, frame.halfH)
  ) {
    diagnostics.push({
      severity: "warning",
      code: "OBJECT_OUT_OF_FRAME",
      nodeId: obj.id,
      message: `对象「${obj.name}」的坐标 (${obj.placement.x}, ${obj.placement.y}) 超出当前 ${doc.settings.aspectRatio} 画幅范围（±${frame.halfW.toFixed(2)}, ±${frame.halfH.toFixed(2)}），建议拖回舞台内或居中重置。`,
      messageEn: `"${obj.name}" at (${obj.placement.x}, ${obj.placement.y}) lies outside the ${doc.settings.aspectRatio} frame (±${frame.halfW.toFixed(2)}, ±${frame.halfH.toFixed(2)}). Drag it back inside the stage or reset to center.`,
    });
  }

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
      } else {
        if (hasUnbalancedLatexBraces(obj.props.latex)) {
          diagnostics.push({
            severity: "warning",
            code: "UNBALANCED_LATEX_BRACES",
            nodeId: obj.id,
            message: `数学公式「${obj.name}」中的花括号 "{" 与 "}" 数量不匹配，可能导致 LaTeX 编译报错。`,
            messageEn: `Unbalanced curly braces "{" / "}" in MathTex "${obj.name}" may cause a LaTeX compile error.`,
          });
        }
        // pdflatex (Manim's default MathTex engine) rejects CJK / non-ASCII input
        // even though KaTeX previews it in the browser with `strict: false`.
        if (hasNonAsciiChars(obj.props.latex)) {
          diagnostics.push({
            severity: "warning",
            code: "NON_ASCII_IN_MATHTEX",
            nodeId: obj.id,
            message: `数学公式「${obj.name}」包含中文或非 ASCII 字符，Manim 默认 pdflatex 引擎无法直接编译，建议改用免 LaTeX 的「文字标题 (Text)」对象显示中文说明。`,
            messageEn: `MathTex "${obj.name}" contains CJK or non-ASCII characters, which pdflatex cannot compile. Use a native Pango Text block for non-ASCII labels instead.`,
          });
        }
        if (obj.props.substringsToIsolate?.length) {
          const unsafe = findUnsafeIsolatedSubstrings(
            obj.props.latex,
            obj.props.substringsToIsolate,
          );
          if (unsafe.length > 0) {
            const tokensStr = unsafe.map((u) => `"${u.token}"`).join(", ");
            diagnostics.push({
              severity: "warning",
              code: "UNSAFE_ISOLATE_SUBSTRING",
              nodeId: obj.id,
              message: `数学公式「${obj.name}」的隔离片段 ${tokensStr} 可能拆断 LaTeX 命令或括号导致 pdflatex 报错，建议点击「智能匹配 (Smart Match)」自动修正。`,
              messageEn: `Isolated token(s) ${tokensStr} on "${obj.name}" risk splitting a LaTeX command or unbalanced group in pdflatex. Use Smart Match to isolate safe tokens.`,
            });
          }
        }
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
      if (obj.props.xLength > frame.width || obj.props.yLength > frame.height) {
        diagnostics.push({
          severity: "warning",
          code: "OBJECT_OUT_OF_FRAME",
          nodeId: obj.id,
          message: `坐标系「${obj.name}」的轴长 (${obj.props.xLength} × ${obj.props.yLength}) 超出当前 ${doc.settings.aspectRatio} 画幅尺寸（${frame.width.toFixed(1)} × ${frame.height.toFixed(1)}），建议调小轴长以防裁切。`,
          messageEn: `Axes "${obj.name}" size (${obj.props.xLength} × ${obj.props.yLength}) exceeds the ${doc.settings.aspectRatio} frame (${frame.width.toFixed(1)} × ${frame.height.toFixed(1)}). Reduce axis lengths to avoid clipping.`,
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
      } else if (
        isPointOutsideFrame(obj.props.start, frame.halfW, frame.halfH) &&
        isPointOutsideFrame(obj.props.end, frame.halfW, frame.halfH)
      ) {
        diagnostics.push({
          severity: "warning",
          code: "OBJECT_OUT_OF_FRAME",
          nodeId: obj.id,
          message: `箭头「${obj.name}」的起点与终点均超出当前 ${doc.settings.aspectRatio} 画幅范围，可能完全不可见。`,
          messageEn: `Both endpoints of Arrow "${obj.name}" lie outside the ${doc.settings.aspectRatio} frame.`,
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
      } else if (
        isPointOutsideFrame(obj.props.start, frame.halfW, frame.halfH) &&
        isPointOutsideFrame(obj.props.end, frame.halfW, frame.halfH)
      ) {
        diagnostics.push({
          severity: "warning",
          code: "OBJECT_OUT_OF_FRAME",
          nodeId: obj.id,
          message: `线段「${obj.name}」的起点与终点均超出当前 ${doc.settings.aspectRatio} 画幅范围，可能完全不可见。`,
          messageEn: `Both endpoints of Line "${obj.name}" lie outside the ${doc.settings.aspectRatio} frame.`,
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

/**
 * Validates all scene objects and partitions them into top-level vs lazy emission buckets.
 */
export function validateObjects(
  doc: SceneDocument,
  objectMap: Map<string, SceneObject>,
  diagnostics: Diagnostic[],
): { topCandidates: SceneObject[]; lazyCandidates: SceneObject[] } {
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

    validatePlacement(obj, descriptor.emitTiming, objectMap, diagnostics);
    validateObjectProps(obj, doc, objectMap, diagnostics);
  }

  return { topCandidates, lazyCandidates };
}
