import {
  pyNumber,
  pyRawOrEscapedString,
  pyString,
} from "../../codegen/pyFormat";
import { bracePropsSchema } from "../../ir/schema";
import type { BraceProps } from "../../ir/types";
import type { ObjectDescriptor } from "../types";

export const braceDescriptor: ObjectDescriptor<"brace", BraceProps> = {
  type: "brace",
  displayName: "大括号标注",
  displayNameEn: "Brace Label",
  description: "自动贴合目标对象边缘的大括号与文字/LaTeX 注释，支持延迟声明跟随移动",
  descriptionEn: "Curly Brace hugging a target edge with plain text or LaTeX annotation",
  category: "annotation",
  icon: "Braces",
  requiresLatex: (props) => Boolean(props.labelIsLatex && props.label.trim().length > 0),
  supportsPlacement: false,
  emitTiming: "lazy",
  defaultNamePrefix: "大括号标注",
  defaultNamePrefixEn: "Brace",
  defaultVarPrefix: "brace",
  defaultColor: "#FACC15",
  defaultEntranceAnimation: "fade_in",
  propsSchema: bracePropsSchema,
  defaultProps: {
    targetId: "",
    direction: "DOWN",
    label: "Label",
    labelIsLatex: false,
    buff: 0.15,
  },
  inspectorFields: [
    {
      key: "targetId",
      type: "objectRef",
      label: "标注目标对象",
      labelEn: "Target Object",
      description: "大括号将在其首次动画前自动贴合该对象的实时边界",
      descriptionEn: "Brace snaps to this object's live bounds right before animating",
      excludeSelf: true,
      required: true,
    },
    {
      key: "direction",
      type: "select",
      label: "括号方向",
      labelEn: "Direction",
      options: [
        { value: "DOWN", label: "下方 (DOWN)", labelEn: "Down" },
        { value: "UP", label: "上方 (UP)", labelEn: "Up" },
        { value: "LEFT", label: "左侧 (LEFT)", labelEn: "Left" },
        { value: "RIGHT", label: "右侧 (RIGHT)", labelEn: "Right" },
      ],
    },
    {
      key: "label",
      type: "text",
      label: "标注文字 / 公式",
      labelEn: "Annotation Text / Formula",
      description: "留空则仅显示大括号；支持纯文本或开启下方开关输入 LaTeX",
      descriptionEn: "Leave empty for brace only, or toggle LaTeX mode below",
      placeholder: "例如：区间长度 = 4 或 L = 2\\pi",
      placeholderEn: "e.g., Length = 4 or L = 2\\pi",
    },
    {
      key: "labelIsLatex",
      type: "boolean",
      label: "使用 LaTeX 排版标注（需 LaTeX）",
      labelEn: "Render Label as LaTeX",
      description: "关闭时使用免 LaTeX 文本；开启时调用 brace.get_tex(...)",
      descriptionEn: "Uses Pango Text when off, or brace.get_tex(...) when on",
    },
    {
      key: "buff",
      type: "slider",
      label: "间距留白 (buff)",
      labelEn: "Padding (buff)",
      min: 0.05,
      max: 1.0,
      step: 0.05,
    },
  ],
  getDependencies: (obj) => (obj.props.targetId ? [obj.props.targetId] : []),
  emitConstruction: (obj, ctx) => {
    const targetVar = obj.props.targetId
      ? ctx.resolveVarName(obj.props.targetId)
      : undefined;

    if (!targetVar) {
      return [`${ctx.varName} = VGroup()  # Requires a valid target object`];
    }

    const labelText = obj.props.label.trim();
    const braceArgs = `${targetVar}, direction=${obj.props.direction}, buff=${pyNumber(obj.props.buff)}, color=${pyString(obj.style.color)}`;

    if (!labelText) {
      const lines = [`${ctx.varName} = Brace(${braceArgs})`];
      if (obj.style.opacity < 1) {
        lines.push(`${ctx.varName}.set_opacity(${pyNumber(obj.style.opacity)})`);
      }
      return lines;
    }

    const shapeVar = `_${ctx.varName}_shape`;
    const labelVar = `_${ctx.varName}_label`;
    const lines: string[] = [`${shapeVar} = Brace(${braceArgs})`];

    let useLatex = obj.props.labelIsLatex;
    if (useLatex && !ctx.latexAvailable) {
      useLatex = false;
      ctx.addDiagnostic({
        severity: "warning",
        code: "LATEX_FALLBACK_BRACE_LABEL",
        nodeId: obj.id,
        message: `大括号「${obj.name}」开启了 LaTeX 标注，但当前环境未检测到 LaTeX，已自动降级为普通文字标签。`,
        messageEn: `Brace "${obj.name}" enabled LaTeX labeling, but LaTeX is unavailable — automatically downgraded to plain Text.`,
      });
    }

    if (useLatex) {
      lines.push(`${labelVar} = ${shapeVar}.get_tex(${pyRawOrEscapedString(labelText)})`);
      lines.push(`${labelVar}.set_color(${pyString(obj.style.color)})`);
    } else {
      const textArgs: string[] = [
        pyString(labelText),
        "font_size=26",
        `color=${pyString(obj.style.color)}`,
      ];
      if (ctx.defaultFont?.trim()) {
        textArgs.push(`font=${pyString(ctx.defaultFont.trim())}`);
      }
      lines.push(`${labelVar} = Text(${textArgs.join(", ")})`);
      lines.push(`${shapeVar}.put_at_tip(${labelVar})`);
    }

    lines.push(`${ctx.varName} = VGroup(${shapeVar}, ${labelVar})`);

    if (obj.style.opacity < 1) {
      lines.push(`${ctx.varName}.set_opacity(${pyNumber(obj.style.opacity)})`);
    }

    return lines;
  },
};
