import type { ColorSwatch, EasingType, LatexSnippet } from "./ir/types";

/**
 * Curated 3Blue1Brown-inspired color swatches for mathematical animations.
 */
export const MANIM_COLOR_PALETTE: ColorSwatch[] = [
  { name: "white", label: "纯白", hex: "#FFFFFF", manimName: "WHITE" },
  { name: "sky", label: "天青蓝", hex: "#38BDF8", manimName: "BLUE_C" },
  { name: "blue", label: "经典蓝", hex: "#58C4DD", manimName: "BLUE" },
  { name: "teal", label: "松石绿", hex: "#2DD4BF", manimName: "TEAL" },
  { name: "green", label: "翡翠绿", hex: "#83C167", manimName: "GREEN" },
  { name: "yellow", label: "明黄", hex: "#FACC15", manimName: "YELLOW" },
  { name: "gold", label: "暖金", hex: "#F0AC5F", manimName: "GOLD" },
  { name: "orange", label: "琥珀橙", hex: "#FB923C", manimName: "ORANGE" },
  { name: "red", label: "珊瑚红", hex: "#FC6255", manimName: "RED" },
  { name: "maroon", label: "玫瑰红", hex: "#F472B6", manimName: "MAROON_B" },
  { name: "purple", label: "丁香紫", hex: "#A78BFA", manimName: "PURPLE_B" },
  { name: "slate", label: "浅灰蓝", hex: "#94A3B8", manimName: "GRAY_B" },
  { name: "dark_bg", label: "深海夜蓝", hex: "#0F172A", manimName: "DARK_BLUE" },
  { name: "black", label: "纯黑", hex: "#000000", manimName: "BLACK" },
];

/**
 * Beginner-friendly LaTeX snippets for quick insertion inside the MathTex inspector.
 */
export const LATEX_SNIPPETS: LatexSnippet[] = [
  {
    id: "frac",
    label: "分数",
    category: "结构",
    snippet: "\\frac{a}{b}",
    description: "标准分子分母分数",
  },
  {
    id: "sqrt",
    label: "根号",
    category: "结构",
    snippet: "\\sqrt{x}",
    description: "二次方根",
  },
  {
    id: "power",
    label: "上标/幂",
    category: "结构",
    snippet: "x^{2}",
    description: "幂次或上标",
  },
  {
    id: "subscript",
    label: "下标",
    category: "结构",
    snippet: "a_{n}",
    description: "数列或索引下标",
  },
  {
    id: "derivative",
    label: "导数",
    category: "微积分",
    snippet: "\\frac{d}{dx} f(x)",
    description: "一阶导数记号",
  },
  {
    id: "partial",
    label: "偏导",
    category: "微积分",
    snippet: "\\frac{\\partial f}{\\partial x}",
    description: "多元函数偏导数",
  },
  {
    id: "integral",
    label: "不定积分",
    category: "微积分",
    snippet: "\\int f(x)\\,dx",
    description: "不定积分表达式",
  },
  {
    id: "def_integral",
    label: "定积分",
    category: "微积分",
    snippet: "\\int_{a}^{b} f(x)\\,dx",
    description: "带上下限的定积分",
  },
  {
    id: "sum",
    label: "求和",
    category: "微积分",
    snippet: "\\sum_{i=1}^{n} a_i",
    description: "西格玛连加求和",
  },
  {
    id: "limit",
    label: "极限",
    category: "微积分",
    snippet: "\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1",
    description: "函数极限",
  },
  {
    id: "matrix",
    label: "矩阵",
    category: "线代",
    snippet: "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}",
    description: "2x2 圆括号矩阵",
  },
  {
    id: "vector",
    label: "向量",
    category: "线代",
    snippet: "\\vec{v}",
    description: "带箭头向量",
  },
  {
    id: "parens",
    label: "自适应括号",
    category: "结构",
    snippet: "\\left( x + 1 \\right)",
    description: "自动匹配高度的括号",
  },
  {
    id: "pm",
    label: "正负 ±",
    category: "符号",
    snippet: "\\pm",
    description: "正负号",
  },
  {
    id: "times",
    label: "乘号 ×",
    category: "符号",
    snippet: "\\times",
    description: "乘法符号",
  },
  {
    id: "approx",
    label: "约等于 ≈",
    category: "符号",
    snippet: "\\approx",
    description: "约等于符号",
  },
  {
    id: "pi",
    label: "圆周率 π",
    category: "希腊字母",
    snippet: "\\pi",
    description: "希腊字母 pi",
  },
  {
    id: "theta",
    label: "角度 θ",
    category: "希腊字母",
    snippet: "\\theta",
    description: "常用角度符号 theta",
  },
  {
    id: "alpha",
    label: "阿尔法 α",
    category: "希腊字母",
    snippet: "\\alpha",
    description: "希腊字母 alpha",
  },
  {
    id: "infty",
    label: "无穷 ∞",
    category: "符号",
    snippet: "\\infty",
    description: "无穷大符号",
  },
];

export const EASING_OPTIONS: Array<{
  value: EasingType;
  label: string;
  description: string;
  manimName: string;
}> = [
  { value: "smooth", label: "平滑缓动", description: "先加速后减速（Manim 默认）", manimName: "smooth" },
  { value: "linear", label: "匀速线性", description: "恒定速度推进", manimName: "linear" },
  { value: "rush_into", label: "急进加速", description: "慢启动后快速收尾", manimName: "rush_into" },
  { value: "rush_from", label: "快进缓停", description: "快速进入后柔和减速", manimName: "rush_from" },
  { value: "there_and_back", label: "往返弹回", description: "变化后平滑回到原状态", manimName: "there_and_back" },
];

export const OBJECT_CATEGORY_LABELS = {
  math: "公式文本",
  graph: "坐标函数",
  geometry: "基础几何",
  annotation: "高亮标注",
} as const;

export const ANIMATION_CATEGORY_LABELS = {
  entrance: "入场动画",
  morph: "公式变形",
  emphasis: "重点强调",
  motion: "移动变换",
  exit: "退场动画",
} as const;
