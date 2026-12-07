import type { Direction2D, EasingType, PlacementSpec } from "../ir/types";

export const PYTHON_KEYWORDS = new Set([
  "False",
  "None",
  "True",
  "and",
  "as",
  "assert",
  "async",
  "await",
  "break",
  "class",
  "continue",
  "def",
  "del",
  "elif",
  "else",
  "except",
  "finally",
  "for",
  "from",
  "global",
  "if",
  "import",
  "in",
  "is",
  "lambda",
  "nonlocal",
  "not",
  "or",
  "pass",
  "raise",
  "return",
  "try",
  "while",
  "with",
  "yield",
]);

export const MANIM_RESERVED_NAMES = new Set([
  "Scene",
  "MovingCameraScene",
  "ThreeDScene",
  "Mobject",
  "VMobject",
  "VGroup",
  "Group",
  "MathTex",
  "Tex",
  "Text",
  "MarkupText",
  "Axes",
  "NumberPlane",
  "NumberLine",
  "Circle",
  "Dot",
  "Line",
  "DashedLine",
  "TangentLine",
  "ValueTracker",
  "always_redraw",
  "Arrow",
  "Vector",
  "Brace",
  "Rectangle",
  "RoundedRectangle",
  "Square",
  "Polygon",
  "SurroundingRectangle",
  "Write",
  "Create",
  "Uncreate",
  "FadeIn",
  "FadeOut",
  "Transform",
  "ReplacementTransform",
  "TransformMatchingTex",
  "TransformMatchingShapes",
  "Indicate",
  "Circumscribe",
  "Flash",
  "GrowFromCenter",
  "UP",
  "DOWN",
  "LEFT",
  "RIGHT",
  "UL",
  "UR",
  "DL",
  "DR",
  "ORIGIN",
  "IN",
  "OUT",
  "PI",
  "TAU",
  "DEGREES",
  "WHITE",
  "BLACK",
  "BLUE",
  "BLUE_A",
  "BLUE_B",
  "BLUE_C",
  "BLUE_D",
  "BLUE_E",
  "RED",
  "GREEN",
  "YELLOW",
  "GOLD",
  "TEAL",
  "PURPLE",
  "ORANGE",
  "MAROON",
  "GRAY",
  "GREY",
  "NORMAL",
  "BOLD",
  "ITALIC",
  "smooth",
  "linear",
  "rush_into",
  "rush_from",
  "there_and_back",
  "np",
  "self",
  "config",
  "manim",
  "range",
  "len",
  "list",
  "dict",
  "set",
  "tuple",
  "str",
  "int",
  "float",
  "bool",
  "min",
  "max",
  "abs",
  "sum",
  "map",
  "filter",
  "type",
  "id",
  "object",
  "x",
]);

/**
 * Sanitizes an arbitrary label or user input into a valid, clean Python variable name
 * that does not collide with Python keywords, Manim globals, or already-used names.
 */
export function sanitizeIdentifier(
  name: string,
  fallback = "obj",
  used?: Set<string>,
): string {
  const cleanFallback =
    fallback
      .replace(/[^A-Za-z0-9_]/g, "_")
      .replace(/^[^A-Za-z]+/, "")
      .replace(/_+/g, "_")
      .replace(/^_+|_+$/g, "") || "obj";

  let candidate = name
    .trim()
    .replace(/[^A-Za-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");

  if (!candidate) {
    candidate = cleanFallback;
  }

  if (/^[0-9]/.test(candidate)) {
    candidate = `${cleanFallback}_${candidate}`;
  }

  if (PYTHON_KEYWORDS.has(candidate) || MANIM_RESERVED_NAMES.has(candidate)) {
    candidate = `${candidate}_obj`;
  }

  if (!used) {
    return candidate;
  }

  if (!used.has(candidate)) {
    used.add(candidate);
    return candidate;
  }

  let index = 2;
  while (
    used.has(`${candidate}_${index}`) ||
    PYTHON_KEYWORDS.has(`${candidate}_${index}`) ||
    MANIM_RESERVED_NAMES.has(`${candidate}_${index}`)
  ) {
    index += 1;
  }
  const unique = `${candidate}_${index}`;
  used.add(unique);
  return unique;
}

/**
 * Sanitizes a Scene subclass name into a valid PascalCase-friendly Python class identifier.
 */
export function sanitizeSceneClassName(name: string, fallback = "GeneratedScene"): string {
  let candidate = name
    .trim()
    .replace(/[^A-Za-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");

  if (!candidate || /^[0-9]/.test(candidate)) {
    candidate = fallback;
  }

  if (candidate === "Scene") {
    return fallback;
  }

  if (candidate === "Scene") {
    return fallback;
  }

  if (PYTHON_KEYWORDS.has(candidate) || MANIM_RESERVED_NAMES.has(candidate)) {
    candidate = `${candidate}Scene`;
    if (MANIM_RESERVED_NAMES.has(candidate)) {
      candidate = fallback;
    }
  }

  return candidate;
}

/**
 * Formats a standard double-quoted escaped Python string literal.
 */
export function pyString(value: string): string {
  let escaped = "";
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    switch (ch) {
      case "\\":
        escaped += "\\\\";
        break;
      case '"':
        escaped += '\\"';
        break;
      case "\n":
        escaped += "\\n";
        break;
      case "\r":
        escaped += "\\r";
        break;
      case "\t":
        escaped += "\\t";
        break;
      case "\0":
        escaped += "\\0";
        break;
      default:
        escaped += ch;
        break;
    }
  }
  return `"${escaped}"`;
}

/**
 * Emits a Python raw string literal `r"..."` when semantically identical and syntactically valid
 * (no double quotes, no control newlines/NUL, and does not end with an odd number of backslashes).
 * Falls back to a safely escaped standard Python string literal otherwise.
 */
export function pyRawOrEscapedString(value: string): string {
  const hasForbiddenChars =
    value.includes('"') ||
    value.includes("\n") ||
    value.includes("\r") ||
    value.includes("\0");

  let trailingBackslashes = 0;
  for (let i = value.length - 1; i >= 0 && value[i] === "\\"; i -= 1) {
    trailingBackslashes += 1;
  }

  const endsWithOddBackslashes = trailingBackslashes % 2 === 1;

  if (!hasForbiddenChars && !endsWithOddBackslashes) {
    return `r"${value}"`;
  }

  return pyString(value);
}

/**
 * Formats a JavaScript number into a clean Python numeric literal without -0 or floating-point noise.
 */
export function pyNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return "0";
  }
  const normalized = Number(value.toFixed(6));
  const safe = Object.is(normalized, -0) ? 0 : normalized;
  return String(safe);
}

export function pyBool(value: boolean): string {
  return value ? "True" : "False";
}

export function pyVec3(x: number, y: number, z = 0): string {
  return `[${pyNumber(x)}, ${pyNumber(y)}, ${pyNumber(z)}]`;
}

/**
 * Formats a 2D shift vector cleanly using Manim cardinal constants when axis-aligned.
 */
export function pyShiftVector(dx: number, dy: number): string {
  const x = Number(dx.toFixed(6));
  const y = Number(dy.toFixed(6));

  if (x === 0 && y === 0) {
    return "ORIGIN";
  }
  if (y === 0) {
    if (x === 1) return "RIGHT";
    if (x === -1) return "LEFT";
    return x > 0 ? `RIGHT * ${pyNumber(x)}` : `LEFT * ${pyNumber(-x)}`;
  }
  if (x === 0) {
    if (y === 1) return "UP";
    if (y === -1) return "DOWN";
    return y > 0 ? `UP * ${pyNumber(y)}` : `DOWN * ${pyNumber(-y)}`;
  }
  return pyVec3(x, y, 0);
}

export function pyDirectionShift(
  direction: Direction2D | "NONE" | undefined,
  distance: number | undefined,
): string | null {
  if (!direction || direction === "NONE") {
    return null;
  }
  const dist = typeof distance === "number" && Number.isFinite(distance) ? distance : 1;
  if (dist === 0) {
    return null;
  }
  if (dist === 1) {
    return direction;
  }
  return `${direction} * ${pyNumber(dist)}`;
}

export function pyRateFunc(easing: EasingType): string {
  return easing;
}

/**
 * Emits a chained placement method call (`.move_to(...)`, `.to_edge(...)`, `.next_to(...)`)
 * or null if no placement transform is needed.
 */
export function emitPlacementSuffix(
  placement: PlacementSpec | undefined,
  resolveVarName: (objectId: string) => string | undefined,
): string | null {
  if (!placement) {
    return null;
  }

  switch (placement.mode) {
    case "coordinates": {
      if (placement.x === 0 && placement.y === 0) {
        return null;
      }
      return `.move_to(${pyVec3(placement.x, placement.y)})`;
    }
    case "edge": {
      return `.to_edge(${placement.edge}, buff=${pyNumber(placement.buff)})`;
    }
    case "next_to": {
      const targetVar = resolveVarName(placement.targetId);
      if (!targetVar) {
        return null;
      }
      return `.next_to(${targetVar}, ${placement.direction}, buff=${pyNumber(placement.buff)})`;
    }
  }
}
