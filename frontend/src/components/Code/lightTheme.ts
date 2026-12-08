import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";

/**
 * Concept A warm light CodeMirror 6 editor chrome theme (§5.17).
 * Matches DESIGN_SPEC.md v1.1 palette & WCAG AA contrast (§8.1).
 */
export const manimLightEditorTheme: Extension = EditorView.theme(
  {
    "&": {
      color: "#2B2540",
      backgroundColor: "#FBF8F4",
      fontFamily:
        '"JetBrains Mono", "Cascadia Code", "Fira Code", Consolas, "Noto Sans Mono CJK SC", monospace',
      fontSize: "12.5px",
      lineHeight: "21px",
      height: "100%",
    },
    ".cm-scroller": {
      overflow: "auto",
      fontFamily: "inherit",
    },
    ".cm-content": {
      caretColor: "#5B48D9",
      padding: "12px 0",
    },
    ".cm-cursor, .cm-dropCursor": {
      borderLeftColor: "#5B48D9",
      borderLeftWidth: "2px",
    },
    "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection":
      {
        backgroundColor: "rgba(124, 108, 242, 0.22)",
      },
    ".cm-panels": {
      backgroundColor: "#FFFFFF",
      color: "#2B2540",
      borderColor: "#F1E6D8",
    },
    ".cm-panels.cm-panels-top": {
      borderBottom: "1px solid #F1E6D8",
    },
    ".cm-panels.cm-panels-bottom": {
      borderTop: "1px solid #F1E6D8",
    },
    ".cm-searchMatch": {
      backgroundColor: "#FFF4D6",
      outline: "1px solid #F4C04E",
      borderRadius: "3px",
    },
    ".cm-searchMatch.cm-searchMatch-selected": {
      backgroundColor: "#F4C04E55",
    },
    ".cm-activeLine": {
      backgroundColor: "rgba(124, 108, 242, 0.045)",
    },
    ".cm-selectionMatch": {
      backgroundColor: "#EFEBFF",
      borderRadius: "2px",
    },
    "&.cm-focused .cm-matchingBracket, &.cm-focused .cm-nonmatchingBracket": {
      backgroundColor: "#EFEBFF",
      outline: "1px solid #CFC6FF",
      borderRadius: "2px",
    },
    ".cm-gutters": {
      backgroundColor: "#FBF8F4",
      color: "#B9AFC6",
      borderRight: "1px solid #F1E6D8",
      paddingRight: "4px",
      userSelect: "none",
    },
    ".cm-lineNumbers .cm-gutterElement": {
      minWidth: "40px",
      padding: "0 10px 0 8px",
      textAlign: "right",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "#F6F3FF",
      color: "#5B48D9",
      fontWeight: "600",
    },
    ".cm-foldPlaceholder": {
      backgroundColor: "#EFEBFF",
      border: "1px solid #CFC6FF",
      color: "#5B48D9",
      borderRadius: "4px",
      padding: "0 4px",
    },
    ".cm-tooltip": {
      border: "1px solid #F1E6D8",
      backgroundColor: "#FFFFFF",
      color: "#2B2540",
      borderRadius: "10px",
      boxShadow:
        "0 2px 6px rgba(60, 40, 90, 0.06), 0 12px 28px rgba(60, 40, 90, 0.12)",
    },
    ".cm-tooltip-autocomplete > ul > li[aria-selected]": {
      backgroundColor: "#EFEBFF",
      color: "#3E2FB8",
    },
    // SourceMap & Error line highlights (§5.17)
    ".cm-line.cm-sourcemap-highlight": {
      backgroundColor: "#EEEAFF",
      boxShadow: "inset 3px 0 0 0 #7C6CF2",
    },
    ".cm-line.cm-error-line-highlight": {
      backgroundColor: "#FFF1E0",
      boxShadow: "inset 3px 0 0 0 #F4C04E",
    },
  },
  { dark: false }
);

/**
 * Concept A warm light Python syntax highlight palette (§5.17):
 * - keyword: #7A3FC9 (bold)
 * - string: #B4552A
 * - number: #1A7356
 * - comment: #7A7290 italic (4.5:1 AA contrast)
 * - function / class: #2F6FD0
 */
export const manimLightHighlightStyle = HighlightStyle.define([
  {
    tag: [
      t.keyword,
      t.controlKeyword,
      t.moduleKeyword,
      t.operatorKeyword,
      t.definitionKeyword,
      t.modifier,
    ],
    color: "#7A3FC9",
    fontWeight: "600",
  },
  {
    tag: [t.string, t.special(t.string), t.regexp, t.escape],
    color: "#B4552A",
  },
  {
    tag: [t.number, t.integer, t.float, t.bool, t.null, t.atom],
    color: "#1A7356",
  },
  {
    tag: [t.comment, t.lineComment, t.blockComment, t.docComment],
    color: "#7A7290",
    fontStyle: "italic",
  },
  {
    tag: [
      t.function(t.variableName),
      t.function(t.propertyName),
      t.className,
      t.typeName,
      t.definition(t.variableName),
    ],
    color: "#2F6FD0",
  },
  {
    tag: [t.self, t.special(t.variableName)],
    color: "#7A3FC9",
  },
  {
    tag: [t.variableName, t.propertyName, t.attributeName],
    color: "#2B2540",
  },
  {
    tag: [t.operator, t.punctuation, t.bracket, t.paren, t.squareBracket, t.brace],
    color: "#6B6480",
  },
  {
    tag: [t.invalid],
    color: "#B23B3B",
    textDecoration: "underline wavy #E06666",
  },
]);

/**
 * Drop-in CodeMirror 6 extension bundle (replaces `oneDark` in CodeViewer).
 */
export const manimLightTheme: Extension = [
  manimLightEditorTheme,
  syntaxHighlighting(manimLightHighlightStyle),
];

/** Concise alias matching DESIGN_SPEC.md §5.17 & §9.1. */
export const lightTheme: Extension = manimLightTheme;
