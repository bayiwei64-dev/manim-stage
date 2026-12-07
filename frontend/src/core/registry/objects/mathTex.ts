import {
  emitPlacementSuffix,
  pyNumber,
  pyRawOrEscapedString,
  pyString,
} from "../../codegen/pyFormat";
import { mathTexPropsSchema } from "../../ir/schema";
import type { MathTexProps } from "../../ir/types";
import type { ObjectDescriptor } from "../types";

export const mathTexDescriptor: ObjectDescriptor<"math_tex", MathTexProps> = {
  type: "math_tex",
  displayName: "数学公式",
  displayNameEn: "MathTex Formula",
  description: "使用 LaTeX 排版专业数学公式，支持分块平滑变形",
  descriptionEn: "Typeset publication-grade LaTeX formulas with smooth morphing support",
  category: "math",
  icon: "Sigma",
  requiresLatex: true,
  supportsPlacement: true,
  emitTiming: "top",
  defaultNamePrefix: "数学公式",
  defaultNamePrefixEn: "Formula",
  defaultVarPrefix: "formula",
  defaultColor: "#FFFFFF",
  defaultPlacement: { mode: "coordinates", x: 0, y: 0 },
  defaultEntranceAnimation: "write",
  propsSchema: mathTexPropsSchema,
  defaultProps: {
    latex: "f(x) = \\sin(x)",
    fontSize: 48,
    substringsToIsolate: [],
  },
  inspectorFields: [
    {
      key: "latex",
      type: "latex",
      label: "LaTeX 公式",
      labelEn: "LaTeX Expression",
      description: "输入标准 LaTeX 数学语法，下方提供实时预览",
      descriptionEn: "Enter standard LaTeX math syntax with live 0ms KaTeX preview below",
      placeholder: "例如：\\frac{d}{dx} \\sin(x) = \\cos(x)",
      placeholderEn: "e.g., \\frac{d}{dx} \\sin(x) = \\cos(x)",
      rows: 3,
      required: true,
    },
    {
      key: "fontSize",
      type: "slider",
      label: "字号大小",
      labelEn: "Font Size",
      min: 16,
      max: 120,
      step: 2,
      unit: "pt",
    },
    {
      key: "substringsToIsolate",
      type: "stringList",
      label: "隔离匹配子串",
      labelEn: "Substrings to Isolate",
      description:
        "填写需要在公式变形（TransformMatchingTex）中独立匹配移动的片段，例如 x、=、\\sin",
      descriptionEn:
        "Tokens matched independently during TransformMatchingTex morphs (e.g., x, =, \\sin)",
      itemPlaceholder: "输入公式片段后回车，如 x",
      itemPlaceholderEn: "Type token and press Enter, e.g. x",
    },
  ],
  getDependencies: (obj) =>
    obj.placement?.mode === "next_to" && obj.placement.targetId
      ? [obj.placement.targetId]
      : [],
  emitConstruction: (obj, ctx) => {
    const args: string[] = [pyRawOrEscapedString(obj.props.latex)];

    const isolated = obj.props.substringsToIsolate
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    if (isolated.length > 0) {
      const formattedItems = isolated.map((s) => pyRawOrEscapedString(s)).join(", ");
      args.push(`substrings_to_isolate=[${formattedItems}]`);
    }

    args.push(`font_size=${pyNumber(obj.props.fontSize)}`);
    args.push(`color=${pyString(obj.style.color)}`);

    const lines: string[] = [`${ctx.varName} = MathTex(${args.join(", ")})`];

    if (obj.style.opacity < 1) {
      lines.push(`${ctx.varName}.set_opacity(${pyNumber(obj.style.opacity)})`);
    }

    const placement = emitPlacementSuffix(obj.placement, ctx.resolveVarName);
    if (placement) {
      lines.push(`${ctx.varName}${placement}`);
    }

    return lines;
  },
};
