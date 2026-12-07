import { emitPlacementSuffix, pyNumber, pyString } from "../../codegen/pyFormat";
import { textPropsSchema } from "../../ir/schema";
import type { TextProps } from "../../ir/types";
import type { ObjectDescriptor } from "../types";

export const textDescriptor: ObjectDescriptor<"text", TextProps> = {
  type: "text",
  displayName: "文字标题",
  description: "原生支持中文与英文文本，无需安装 LaTeX 即可渲染",
  category: "math",
  icon: "Type",
  requiresLatex: false,
  supportsPlacement: true,
  emitTiming: "top",
  defaultNamePrefix: "文字",
  defaultVarPrefix: "text",
  defaultColor: "#FFFFFF",
  defaultPlacement: { mode: "edge", edge: "UP", buff: 0.6 },
  defaultEntranceAnimation: "fade_in",
  propsSchema: textPropsSchema,
  defaultProps: {
    content: "Manim 教学演示",
    fontSize: 40,
    font: "",
    weight: "BOLD",
  },
  inspectorFields: [
    {
      key: "content",
      type: "text",
      label: "文本内容",
      description: "支持中英文及多行文字",
      placeholder: "请输入标题或说明文字",
      multiline: true,
      rows: 2,
      required: true,
    },
    {
      key: "fontSize",
      type: "slider",
      label: "字号大小",
      min: 14,
      max: 120,
      step: 2,
      unit: "pt",
    },
    {
      key: "weight",
      type: "select",
      label: "字重",
      options: [
        { value: "NORMAL", label: "常规 (NORMAL)" },
        { value: "BOLD", label: "加粗 (BOLD)" },
      ],
    },
    {
      key: "font",
      type: "text",
      label: "字体名称（可选）",
      description: "留空则使用场景默认字体或系统字体，例如 Microsoft YaHei / PingFang SC",
      placeholder: "留空自动选择系统字体",
    },
  ],
  getDependencies: (obj) =>
    obj.placement?.mode === "next_to" && obj.placement.targetId
      ? [obj.placement.targetId]
      : [],
  emitConstruction: (obj, ctx) => {
    const args: string[] = [
      pyString(obj.props.content),
      `font_size=${pyNumber(obj.props.fontSize)}`,
      `color=${pyString(obj.style.color)}`,
    ];

    const effectiveFont = obj.props.font?.trim() || ctx.defaultFont?.trim();
    if (effectiveFont) {
      args.push(`font=${pyString(effectiveFont)}`);
    }

    if (obj.props.weight === "BOLD") {
      args.push("weight=BOLD");
    }

    const lines: string[] = [`${ctx.varName} = Text(${args.join(", ")})`];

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
