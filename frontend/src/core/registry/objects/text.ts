import { emitPlacementSuffix, pyNumber, pyString } from "../../codegen/pyFormat";
import { textPropsSchema } from "../../ir/schema";
import type { TextProps } from "../../ir/types";
import type { ObjectDescriptor } from "../types";

export const textDescriptor: ObjectDescriptor<"text", TextProps> = {
  type: "text",
  displayName: "文字标题",
  displayNameEn: "Text",
  description: "原生支持多语言文本，无需安装 LaTeX 即可渲染",
  descriptionEn: "Native Pango text rendering with zero LaTeX dependency",
  category: "math",
  icon: "Type",
  requiresLatex: false,
  supportsPlacement: true,
  emitTiming: "top",
  defaultNamePrefix: "文字",
  defaultNamePrefixEn: "Text",
  defaultVarPrefix: "text",
  defaultColor: "#FFFFFF",
  defaultPlacement: { mode: "edge", edge: "UP", buff: 0.6 },
  defaultEntranceAnimation: "fade_in",
  propsSchema: textPropsSchema,
  defaultProps: {
    content: "ManimStage Demo",
    fontSize: 40,
    font: "",
    weight: "BOLD",
  },
  inspectorFields: [
    {
      key: "content",
      type: "text",
      label: "文本内容",
      labelEn: "Text Content",
      description: "支持多语言及多行文字",
      descriptionEn: "Supports single or multi-line Unicode text",
      placeholder: "请输入标题或说明文字",
      placeholderEn: "Enter title or annotation text",
      multiline: true,
      rows: 2,
      required: true,
    },
    {
      key: "fontSize",
      type: "slider",
      label: "字号大小",
      labelEn: "Font Size",
      min: 14,
      max: 120,
      step: 2,
      unit: "pt",
    },
    {
      key: "weight",
      type: "select",
      label: "字重",
      labelEn: "Font Weight",
      options: [
        { value: "NORMAL", label: "常规 (NORMAL)", labelEn: "Normal" },
        { value: "BOLD", label: "加粗 (BOLD)", labelEn: "Bold" },
      ],
    },
    {
      key: "font",
      type: "text",
      label: "字体名称（可选）",
      labelEn: "Font Family (Optional)",
      description:
        "留空自动使用系统字体；可填 Noto Sans / DejaVu Sans / Microsoft YaHei / PingFang SC",
      descriptionEn:
        "Leave blank for system default, e.g. Noto Sans, DejaVu Sans, Microsoft YaHei, or PingFang SC",
      placeholder: "留空自动选择系统字体",
      placeholderEn: "Leave blank for system default",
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
