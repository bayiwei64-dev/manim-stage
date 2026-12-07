import { sanitizeMathExpression } from "../../codegen/exprSanitizer";
import { pyNumber, pyString } from "../../codegen/pyFormat";
import { functionPlotPropsSchema } from "../../ir/schema";
import type { FunctionPlotProps } from "../../ir/types";
import type { ObjectDescriptor } from "../types";

export const functionPlotDescriptor: ObjectDescriptor<
  "function_plot",
  FunctionPlotProps
> = {
  type: "function_plot",
  displayName: "函数曲线",
  displayNameEn: "Function Plot",
  description: "在指定坐标系上绘制 y = f(x) 连续函数图像，免 LaTeX",
  descriptionEn: "Plot a continuous y = f(x) curve on an Axes with safe math parsing",
  category: "graph",
  icon: "TrendingUp",
  requiresLatex: false,
  supportsPlacement: false,
  emitTiming: "top",
  defaultNamePrefix: "函数曲线",
  defaultNamePrefixEn: "Curve",
  defaultVarPrefix: "graph",
  defaultColor: "#38BDF8",
  defaultEntranceAnimation: "create",
  propsSchema: functionPlotPropsSchema,
  defaultProps: {
    axesId: "",
    expression: "sin(x)",
    xRange: undefined,
    strokeWidth: 4,
  },
  inspectorFields: [
    {
      key: "axesId",
      type: "objectRef",
      label: "所属坐标系",
      labelEn: "Parent Axes",
      description: "选择该曲线挂载的二维坐标系",
      descriptionEn: "Select the 2D Axes hosting this curve",
      allowedTypes: ["axes"],
      required: true,
    },
    {
      key: "expression",
      type: "expression",
      label: "函数表达式 f(x)",
      labelEn: "Expression f(x)",
      description: "支持 sin/cos/tan/exp/log/sqrt/abs/pi/e 及 ^ 或 ** 幂运算",
      descriptionEn: "Supports sin, cos, tan, exp, log, sqrt, abs, pi, e, ^ or **",
      placeholder: "例如：sin(x) 或 0.5*x**2 - 1",
      placeholderEn: "e.g., sin(x) or 0.5*x**2 - 1",
      presets: ["sin(x)", "cos(x)", "x**2", "0.5*x**2 - 1", "exp(-x**2)"],
      required: true,
    },
    {
      key: "xRange",
      type: "range2",
      label: "定义域范围 [xMin, xMax]（可选）",
      labelEn: "Domain [xMin, xMax] (Optional)",
      description: "留空则自动使用所属坐标系的完整 X 轴范围",
      descriptionEn: "Leave empty to span the full parent Axes X range",
      labels: ["起点", "终点"],
      labelsEn: ["Start", "End"],
      step: 0.5,
      optional: true,
    },
    {
      key: "strokeWidth",
      type: "slider",
      label: "线条粗细",
      labelEn: "Stroke Width",
      min: 1,
      max: 12,
      step: 0.5,
    },
  ],
  getDependencies: (obj) => (obj.props.axesId ? [obj.props.axesId] : []),
  emitConstruction: (obj, ctx) => {
    const axesObj = obj.props.axesId ? ctx.resolveObject(obj.props.axesId) : undefined;
    const axesVar = obj.props.axesId ? ctx.resolveVarName(obj.props.axesId) : undefined;

    if (!axesVar || !axesObj || axesObj.type !== "axes") {
      return [`${ctx.varName} = VMobject()  # Requires a valid Axes reference`];
    }

    const sanitized = sanitizeMathExpression(obj.props.expression);
    let exprPy = "0";
    if (sanitized.ok) {
      exprPy = sanitized.pythonExpr;
      if (sanitized.usesNumpy) {
        ctx.markUsesNumpy();
      }
    }

    const args: string[] = [`lambda x: ${exprPy}`];
    if (obj.props.xRange) {
      const [xMin, xMax] = obj.props.xRange;
      args.push(`x_range=[${pyNumber(xMin)}, ${pyNumber(xMax)}]`);
    }
    args.push(`color=${pyString(obj.style.color)}`);
    args.push(`stroke_width=${pyNumber(obj.props.strokeWidth)}`);

    const lines: string[] = [`${ctx.varName} = ${axesVar}.plot(${args.join(", ")})`];

    if (obj.style.opacity < 1) {
      lines.push(`${ctx.varName}.set_opacity(${pyNumber(obj.style.opacity)})`);
    }

    return lines;
  },
};
