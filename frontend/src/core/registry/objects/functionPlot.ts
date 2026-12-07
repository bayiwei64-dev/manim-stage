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
  description: "在指定坐标系上绘制 y = f(x) 连续函数图像，免 LaTeX",
  category: "graph",
  icon: "TrendingUp",
  requiresLatex: false,
  supportsPlacement: false,
  emitTiming: "top",
  defaultNamePrefix: "函数曲线",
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
      description: "选择该曲线挂载的二维坐标系",
      allowedTypes: ["axes"],
      required: true,
    },
    {
      key: "expression",
      type: "expression",
      label: "函数表达式 f(x)",
      description: "支持 sin/cos/tan/exp/log/sqrt/abs/pi/e 及 ^ 或 ** 幂运算",
      placeholder: "例如：sin(x) 或 0.5*x**2 - 1",
      presets: ["sin(x)", "cos(x)", "x**2", "0.5*x**2 - 1", "exp(-x**2)"],
      required: true,
    },
    {
      key: "xRange",
      type: "range2",
      label: "定义域范围 [xMin, xMax]（可选）",
      description: "留空则自动使用所属坐标系的完整 X 轴范围",
      labels: ["起点", "终点"],
      step: 0.5,
      optional: true,
    },
    {
      key: "strokeWidth",
      type: "slider",
      label: "线条粗细",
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
      return [`${ctx.varName} = VMobject()  # 需要先关联有效的二维坐标系`];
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
