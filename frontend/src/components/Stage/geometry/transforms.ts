import {
  sanitizeMathExpression,
  type Direction2D,
  type Edge2D,
  type SceneObject,
} from "../../../core";

export interface WorldBounds {
  /** Center X in Manim world coordinates (+right) */
  x: number;
  /** Center Y in Manim world coordinates (+up) */
  y: number;
  /** Width in Manim world units */
  w: number;
  /** Height in Manim world units */
  h: number;
}

export interface SnapGuide {
  axis: "x" | "y";
  /** World coordinate value */
  value: number;
  kind: "origin" | "object";
  label?: string;
}

export interface SnapResult {
  x: number;
  y: number;
  guides: SnapGuide[];
  snappedX: boolean;
  snappedY: boolean;
}

export function round2(value: number): number {
  const r = Math.round(value * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function getNumberLineRotationRad(rotationDeg: number): number {
  return (rotationDeg * Math.PI) / 180;
}

export function resolveEdgePosition(
  edge: Edge2D,
  buff: number,
  size: { w: number; h: number },
  halfW: number,
  halfH: number
): { x: number; y: number } {
  const maxX = Math.max(0, halfW - size.w / 2 - buff);
  const maxY = Math.max(0, halfH - size.h / 2 - buff);
  switch (edge) {
    case "UP":
      return { x: 0, y: maxY };
    case "DOWN":
      return { x: 0, y: -maxY };
    case "LEFT":
      return { x: -maxX, y: 0 };
    case "RIGHT":
      return { x: maxX, y: 0 };
    case "UL":
      return { x: -maxX, y: maxY };
    case "UR":
      return { x: maxX, y: maxY };
    case "DL":
      return { x: -maxX, y: -maxY };
    case "DR":
      return { x: maxX, y: -maxY };
  }
}

export function resolveNextTo(
  target: WorldBounds,
  direction: Direction2D,
  buff: number,
  size: { w: number; h: number }
): { x: number; y: number } {
  switch (direction) {
    case "UP":
      return { x: target.x, y: target.y + target.h / 2 + size.h / 2 + buff };
    case "DOWN":
      return { x: target.x, y: target.y - target.h / 2 - size.h / 2 - buff };
    case "LEFT":
      return { x: target.x - target.w / 2 - size.w / 2 - buff, y: target.y };
    case "RIGHT":
      return { x: target.x + target.w / 2 + size.w / 2 + buff, y: target.y };
  }
}

export function axesDataToWorld(
  axesObj: Extract<SceneObject, { type: "axes" }>,
  axesBounds: WorldBounds,
  dataX: number,
  dataY: number
): [number, number] {
  const [axMin, axMax] = axesObj.props.xRange;
  const [ayMin, ayMax] = axesObj.props.yRange;
  const xSpan = axMax - axMin || 1;
  const ySpan = ayMax - ayMin || 1;
  const worldX =
    axesBounds.x - axesBounds.w / 2 + ((dataX - axMin) / xSpan) * axesBounds.w;
  const worldY =
    axesBounds.y - axesBounds.h / 2 + ((dataY - ayMin) / ySpan) * axesBounds.h;
  return [worldX, worldY];
}

export function worldToAxesData(
  axesObj: Extract<SceneObject, { type: "axes" }>,
  axesBounds: WorldBounds,
  worldX: number,
  worldY: number
): [number, number] {
  const [axMin, axMax] = axesObj.props.xRange;
  const [ayMin, ayMax] = axesObj.props.yRange;
  const xSpan = axMax - axMin || 1;
  const ySpan = ayMax - ayMin || 1;
  const dataX =
    axMin + ((worldX - (axesBounds.x - axesBounds.w / 2)) / axesBounds.w) * xSpan;
  const dataY =
    ayMin + ((worldY - (axesBounds.y - axesBounds.h / 2)) / axesBounds.h) * ySpan;
  return [round2(dataX), round2(dataY)];
}

const SAFE_MATH_FNS: Record<string, (v: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  arcsin: Math.asin,
  arccos: Math.acos,
  arctan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  exp: Math.exp,
  log: Math.log,
  log10: Math.log10,
  log2: Math.log2,
  sqrt: Math.sqrt,
  abs: Math.abs,
  floor: Math.floor,
  ceil: Math.ceil,
};

/**
 * Pure recursive-descent evaluator (zero eval / Function) for expressions already
 * validated by `sanitizeMathExpression`, handling Python's `-x ** 2` precedence.
 */
function createSafeMathEvaluator(expr: string): ((x: number) => number) | null {
  const tokens: Array<{ type: string; value: string }> = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === "*" && expr[i + 1] === "*") {
      tokens.push({ type: "POW", value: "**" });
      i += 2;
      continue;
    }
    if ("+-*/()^".includes(ch)) {
      tokens.push({ type: ch === "^" ? "POW" : ch, value: ch });
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let end = i;
      while (end < expr.length && /[0-9.eE]/.test(expr[end])) {
        if (
          (expr[end] === "e" || expr[end] === "E") &&
          (expr[end + 1] === "+" || expr[end + 1] === "-")
        ) {
          end += 2;
        } else {
          end += 1;
        }
      }
      tokens.push({ type: "NUM", value: expr.slice(i, end) });
      i = end;
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let end = i;
      while (end < expr.length && /[a-zA-Z0-9_.]/.test(expr[end])) {
        end += 1;
      }
      tokens.push({ type: "ID", value: expr.slice(i, end) });
      i = end;
      continue;
    }
    return null;
  }

  type EvalNode = (x: number) => number;
  let pos = 0;
  const peek = () => tokens[pos];
  const eat = () => tokens[pos++];

  const parseAdd = (): EvalNode => {
    let left = parseMul();
    while (peek()?.type === "+" || peek()?.type === "-") {
      const op = eat().type;
      const right = parseMul();
      const l = left;
      left = op === "+" ? (x) => l(x) + right(x) : (x) => l(x) - right(x);
    }
    return left;
  };

  const parseMul = (): EvalNode => {
    let left = parseUnary();
    while (peek()?.type === "*" || peek()?.type === "/") {
      const op = eat().type;
      const right = parseUnary();
      const l = left;
      left = op === "*" ? (x) => l(x) * right(x) : (x) => l(x) / right(x);
    }
    return left;
  };

  const parseUnary = (): EvalNode => {
    if (peek()?.type === "+") {
      eat();
      return parseUnary();
    }
    if (peek()?.type === "-") {
      eat();
      const inner = parseUnary();
      return (x) => -inner(x);
    }
    return parsePow();
  };

  const parsePow = (): EvalNode => {
    const base = parsePrimary();
    if (peek()?.type === "POW") {
      eat();
      const exp = parseUnary();
      return (x) => Math.pow(base(x), exp(x));
    }
    return base;
  };

  const parsePrimary = (): EvalNode => {
    const tok = eat();
    if (!tok) throw new Error("unexpected eof");
    if (tok.type === "NUM") {
      const n = Number(tok.value);
      return () => n;
    }
    if (tok.type === "(") {
      const inner = parseAdd();
      if (eat()?.type !== ")") throw new Error("missing )");
      return inner;
    }
    if (tok.type === "ID") {
      const raw = tok.value.replace(/^np\./, "");
      if (raw === "x") return (x) => x;
      if (raw === "pi") return () => Math.PI;
      if (raw === "e") return () => Math.E;
      if (raw === "tau") return () => Math.PI * 2;
      const fn = SAFE_MATH_FNS[raw];
      if (fn && peek()?.type === "(") {
        eat();
        const arg = parseAdd();
        if (eat()?.type !== ")") throw new Error("missing )");
        return (x) => fn(arg(x));
      }
    }
    throw new Error("invalid token");
  };

  try {
    const fn = parseAdd();
    if (pos !== tokens.length) return null;
    return fn;
  } catch {
    return null;
  }
}

export function compileSafeExpression(
  expression: string
): ((x: number) => number) | null {
  const checked = sanitizeMathExpression(expression);
  if (!checked.ok || !checked.pythonExpr) return null;
  return createSafeMathEvaluator(checked.pythonExpr);
}

const SNAP_THRESHOLD = 0.15;
const GRID_STEP = 0.25;

/**
 * Computes magnetic snapping in Manim world coordinates:
 * 1. Origin axes (x = 0, y = 0)
 * 2. Other scene objects' centers
 * 3. 0.25-unit grid
 * Disabled completely when `disableSnap` is true (e.g. holding Alt).
 */
export function computeSnapPosition(
  rawX: number,
  rawY: number,
  otherCenters: Array<{ id: string; name: string; x: number; y: number }>,
  disableSnap: boolean
): SnapResult {
  if (disableSnap) {
    return {
      x: round2(rawX),
      y: round2(rawY),
      guides: [],
      snappedX: false,
      snappedY: false,
    };
  }

  const guides: SnapGuide[] = [];
  let finalX = rawX;
  let finalY = rawY;
  let snappedX = false;
  let snappedY = false;

  // --- X Axis Snap ---
  if (Math.abs(rawX) <= SNAP_THRESHOLD) {
    finalX = 0;
    snappedX = true;
    guides.push({ axis: "x", value: 0, kind: "origin", label: "x = 0" });
  } else {
    let bestDist = SNAP_THRESHOLD;
    let bestTarget: { x: number; name: string } | null = null;
    for (const c of otherCenters) {
      const dist = Math.abs(rawX - c.x);
      if (dist < bestDist) {
        bestDist = dist;
        bestTarget = { x: c.x, name: c.name };
      }
    }
    if (bestTarget) {
      finalX = bestTarget.x;
      snappedX = true;
      guides.push({
        axis: "x",
        value: bestTarget.x,
        kind: "object",
        label: bestTarget.name,
      });
    } else {
      const gridX = Math.round(rawX / GRID_STEP) * GRID_STEP;
      if (Math.abs(rawX - gridX) <= SNAP_THRESHOLD * 0.65) {
        finalX = gridX;
        snappedX = true;
      }
    }
  }

  // --- Y Axis Snap ---
  if (Math.abs(rawY) <= SNAP_THRESHOLD) {
    finalY = 0;
    snappedY = true;
    guides.push({ axis: "y", value: 0, kind: "origin", label: "y = 0" });
  } else {
    let bestDist = SNAP_THRESHOLD;
    let bestTarget: { y: number; name: string } | null = null;
    for (const c of otherCenters) {
      const dist = Math.abs(rawY - c.y);
      if (dist < bestDist) {
        bestDist = dist;
        bestTarget = { y: c.y, name: c.name };
      }
    }
    if (bestTarget) {
      finalY = bestTarget.y;
      snappedY = true;
      guides.push({
        axis: "y",
        value: bestTarget.y,
        kind: "object",
        label: bestTarget.name,
      });
    } else {
      const gridY = Math.round(rawY / GRID_STEP) * GRID_STEP;
      if (Math.abs(rawY - gridY) <= SNAP_THRESHOLD * 0.65) {
        finalY = gridY;
        snappedY = true;
      }
    }
  }

  return {
    x: round2(finalX),
    y: round2(finalY),
    guides,
    snappedX,
    snappedY,
  };
}
