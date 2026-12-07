import type { ColorSwatch, EasingType, Language, LatexSnippet } from "./ir/types";

/**
 * Curated 3Blue1Brown-inspired color swatches for mathematical animations.
 */
export const MANIM_COLOR_PALETTE: ColorSwatch[] = [
  { name: "white", nameEn: "White", label: "纯白", labelEn: "White", hex: "#FFFFFF", manimName: "WHITE" },
  { name: "sky", nameEn: "Sky Blue", label: "天青蓝", labelEn: "Sky Blue", hex: "#38BDF8", manimName: "BLUE_C" },
  { name: "blue", nameEn: "Classic Blue", label: "经典蓝", labelEn: "Classic Blue", hex: "#58C4DD", manimName: "BLUE" },
  { name: "teal", nameEn: "Teal", label: "松石绿", labelEn: "Teal", hex: "#2DD4BF", manimName: "TEAL" },
  { name: "green", nameEn: "Emerald Green", label: "翡翠绿", labelEn: "Emerald Green", hex: "#83C167", manimName: "GREEN" },
  { name: "yellow", nameEn: "Bright Yellow", label: "明黄", labelEn: "Bright Yellow", hex: "#FACC15", manimName: "YELLOW" },
  { name: "gold", nameEn: "Warm Gold", label: "暖金", labelEn: "Warm Gold", hex: "#F0AC5F", manimName: "GOLD" },
  { name: "orange", nameEn: "Amber Orange", label: "琥珀橙", labelEn: "Amber Orange", hex: "#FB923C", manimName: "ORANGE" },
  { name: "red", nameEn: "Coral Red", label: "珊瑚红", labelEn: "Coral Red", hex: "#FC6255", manimName: "RED" },
  { name: "maroon", nameEn: "Rose Pink", label: "玫瑰红", labelEn: "Rose Pink", hex: "#F472B6", manimName: "MAROON_B" },
  { name: "purple", nameEn: "Lilac Purple", label: "丁香紫", labelEn: "Lilac Purple", hex: "#A78BFA", manimName: "PURPLE_B" },
  { name: "slate", nameEn: "Slate Gray", label: "浅灰蓝", labelEn: "Slate Gray", hex: "#94A3B8", manimName: "GRAY_B" },
  { name: "dark_bg", nameEn: "Midnight Slate", label: "深海夜蓝", labelEn: "Midnight Slate", hex: "#0F172A", manimName: "DARK_BLUE" },
  { name: "black", nameEn: "Black", label: "纯黑", labelEn: "Black", hex: "#000000", manimName: "BLACK" },
];

/**
 * Beginner-friendly bilingual LaTeX snippets for quick insertion inside the MathTex inspector.
 */
export const LATEX_SNIPPETS: LatexSnippet[] = [
  {
    id: "frac",
    label: "分数",
    labelEn: "Fraction",
    category: "结构",
    categoryEn: "Structure",
    snippet: "\\frac{a}{b}",
    description: "标准分子分母分数",
    descriptionEn: "Standard numerator/denominator fraction",
  },
  {
    id: "sqrt",
    label: "根号",
    labelEn: "Square Root",
    category: "结构",
    categoryEn: "Structure",
    snippet: "\\sqrt{x}",
    description: "二次方根",
    descriptionEn: "Square root radical",
  },
  {
    id: "power",
    label: "上标/幂",
    labelEn: "Power",
    category: "结构",
    categoryEn: "Structure",
    snippet: "x^{2}",
    description: "幂次或上标",
    descriptionEn: "Exponent or superscript",
  },
  {
    id: "subscript",
    label: "下标",
    labelEn: "Subscript",
    category: "结构",
    categoryEn: "Structure",
    snippet: "a_{n}",
    description: "数列或索引下标",
    descriptionEn: "Sequence or index subscript",
  },
  {
    id: "derivative",
    label: "导数",
    labelEn: "Derivative",
    category: "微积分",
    categoryEn: "Calculus",
    snippet: "\\frac{d}{dx} f(x)",
    description: "一阶导数记号",
    descriptionEn: "First derivative notation",
  },
  {
    id: "partial",
    label: "偏导",
    labelEn: "Partial",
    category: "微积分",
    categoryEn: "Calculus",
    snippet: "\\frac{\\partial f}{\\partial x}",
    description: "多元函数偏导数",
    descriptionEn: "Partial derivative",
  },
  {
    id: "integral",
    label: "不定积分",
    labelEn: "Integral",
    category: "微积分",
    categoryEn: "Calculus",
    snippet: "\\int f(x)\\,dx",
    description: "不定积分表达式",
    descriptionEn: "Indefinite integral",
  },
  {
    id: "def_integral",
    label: "定积分",
    labelEn: "Definite Int",
    category: "微积分",
    categoryEn: "Calculus",
    snippet: "\\int_{a}^{b} f(x)\\,dx",
    description: "带上下限的定积分",
    descriptionEn: "Definite integral with bounds",
  },
  {
    id: "sum",
    label: "求和",
    labelEn: "Sum",
    category: "微积分",
    categoryEn: "Calculus",
    snippet: "\\sum_{i=1}^{n} a_i",
    description: "西格玛连加求和",
    descriptionEn: "Sigma summation",
  },
  {
    id: "limit",
    label: "极限",
    labelEn: "Limit",
    category: "微积分",
    categoryEn: "Calculus",
    snippet: "\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1",
    description: "函数极限",
    descriptionEn: "Limit expression",
  },
  {
    id: "matrix",
    label: "矩阵",
    labelEn: "Matrix",
    category: "线代",
    categoryEn: "Linear Algebra",
    snippet: "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}",
    description: "2x2 圆括号矩阵",
    descriptionEn: "2x2 parenthesized matrix",
  },
  {
    id: "vector",
    label: "向量",
    labelEn: "Vector",
    category: "线代",
    categoryEn: "Linear Algebra",
    snippet: "\\vec{v}",
    description: "带箭头向量",
    descriptionEn: "Vector arrow accent",
  },
  {
    id: "parens",
    label: "自适应括号",
    labelEn: "Auto Parens",
    category: "结构",
    categoryEn: "Structure",
    snippet: "\\left( x + 1 \\right)",
    description: "自动匹配高度的括号",
    descriptionEn: "Auto-sizing parentheses",
  },
  {
    id: "pm",
    label: "正负 ±",
    labelEn: "Plus/Minus ±",
    category: "符号",
    categoryEn: "Symbols",
    snippet: "\\pm",
    description: "正负号",
    descriptionEn: "Plus-minus operator",
  },
  {
    id: "times",
    label: "乘号 ×",
    labelEn: "Times ×",
    category: "符号",
    categoryEn: "Symbols",
    snippet: "\\times",
    description: "乘法符号",
    descriptionEn: "Multiplication sign",
  },
  {
    id: "approx",
    label: "约等于 ≈",
    labelEn: "Approx ≈",
    category: "符号",
    categoryEn: "Symbols",
    snippet: "\\approx",
    description: "约等于符号",
    descriptionEn: "Approximately equal",
  },
  {
    id: "pi",
    label: "圆周率 π",
    labelEn: "Pi π",
    category: "希腊字母",
    categoryEn: "Greek",
    snippet: "\\pi",
    description: "希腊字母 pi",
    descriptionEn: "Greek letter pi",
  },
  {
    id: "theta",
    label: "角度 θ",
    labelEn: "Theta θ",
    category: "希腊字母",
    categoryEn: "Greek",
    snippet: "\\theta",
    description: "常用角度符号 theta",
    descriptionEn: "Angle symbol theta",
  },
  {
    id: "alpha",
    label: "阿尔法 α",
    labelEn: "Alpha α",
    category: "希腊字母",
    categoryEn: "Greek",
    snippet: "\\alpha",
    description: "希腊字母 alpha",
    descriptionEn: "Greek letter alpha",
  },
  {
    id: "infty",
    label: "无穷 ∞",
    labelEn: "Infinity ∞",
    category: "符号",
    categoryEn: "Symbols",
    snippet: "\\infty",
    description: "无穷大符号",
    descriptionEn: "Infinity symbol",
  },
];

export const EASING_OPTIONS: Array<{
  value: EasingType;
  label: string;
  labelEn: string;
  description: string;
  descriptionEn: string;
  manimName: string;
}> = [
  {
    value: "smooth",
    label: "平滑缓动",
    labelEn: "Smooth",
    description: "先加速后减速（Manim 默认）",
    descriptionEn: "Ease in and out (Manim default)",
    manimName: "smooth",
  },
  {
    value: "linear",
    label: "匀速线性",
    labelEn: "Linear",
    description: "恒定速度推进",
    descriptionEn: "Constant speed throughout",
    manimName: "linear",
  },
  {
    value: "rush_into",
    label: "急进加速",
    labelEn: "Rush Into",
    description: "慢启动后快速收尾",
    descriptionEn: "Slow start, fast finish",
    manimName: "rush_into",
  },
  {
    value: "rush_from",
    label: "快进缓停",
    labelEn: "Rush From",
    description: "快速进入后柔和减速",
    descriptionEn: "Fast start, gentle settle",
    manimName: "rush_from",
  },
  {
    value: "there_and_back",
    label: "往返弹回",
    labelEn: "There and Back",
    description: "变化后平滑回到原状态",
    descriptionEn: "Animate out and return smoothly",
    manimName: "there_and_back",
  },
];

export const OBJECT_CATEGORY_LABELS = {
  math: "公式文本",
  graph: "坐标函数",
  geometry: "基础几何",
  annotation: "高亮标注",
} as const;

export const OBJECT_CATEGORY_LABELS_EN = {
  math: "Math & Text",
  graph: "Graphs & Trackers",
  geometry: "Geometry",
  annotation: "Annotations",
} as const;

export const ANIMATION_CATEGORY_LABELS = {
  entrance: "入场动画",
  morph: "公式变形",
  emphasis: "重点强调",
  motion: "移动变换",
  exit: "退场动画",
} as const;

export const ANIMATION_CATEGORY_LABELS_EN = {
  entrance: "Entrance",
  morph: "Formula Morph",
  emphasis: "Emphasis",
  motion: "Motion & Value",
  exit: "Exit",
} as const;

export function getObjectCategoryLabel(
  category: keyof typeof OBJECT_CATEGORY_LABELS,
  lang: Language = "zh",
): string {
  return lang === "en"
    ? OBJECT_CATEGORY_LABELS_EN[category]
    : OBJECT_CATEGORY_LABELS[category];
}

export function getAnimationCategoryLabel(
  category: keyof typeof ANIMATION_CATEGORY_LABELS,
  lang: Language = "zh",
): string {
  return lang === "en"
    ? ANIMATION_CATEGORY_LABELS_EN[category]
    : ANIMATION_CATEGORY_LABELS[category];
}
