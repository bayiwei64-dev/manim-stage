import {
  sanitizeMathExpression,
  type Direction2D,
  type Edge2D,
  type SceneObject,
} from "../../core";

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

export interface BraceGeometry {
  /** Start point of the hugged edge in world coords */
  p1: [number, number];
  /** End point of the hugged edge in world coords */
  p2: [number, number];
  /** Tip point of the brace in world coords */
  tip: [number, number];
  /** Recommended label center in world coords */
  labelPos: [number, number];
  direction: Direction2D;
  depth: number;
}

export function round2(value: number): number {
  const r = Math.round(value * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function estimateTextVisualChars(text: string): number {
  let score = 0;
  for (const ch of text) {
    // CJK / full-width characters are roughly 1.6x wider than Latin chars
    score += /[\u3000-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(ch) ? 1.55 : 0.85;
  }
  return Math.max(2, Math.min(34, score));
}

export function estimateObjectSize(obj: SceneObject): { w: number; h: number } {
  switch (obj.type) {
    case "circle": {
      const d = Math.max(0.3, obj.props.radius * 2);
      return { w: d, h: d };
    }
    case "rectangle":
      return {
        w: Math.max(0.4, obj.props.width),
        h: Math.max(0.4, obj.props.height),
      };
    case "axes":
      return {
        w: Math.max(1, obj.props.xLength),
        h: Math.max(1, obj.props.yLength),
      };
    case "math_tex": {
      const scale = obj.props.fontSize / 48;
      const stripped = obj.props.latex
        .replace(/\\(frac|sqrt|left|right|text|mathrm|mathbf|displaystyle)/g, "")
        .replace(/\\[a-zA-Z]+/g, "X")
        .replace(/[{}^_\s]/g, "");
      const hasTall = /\\(frac|sum|int|prod|lim|binom|begin)/.test(obj.props.latex);
      const chars = Math.min(28, Math.max(3, stripped.length));
      return {
        w: Math.max(0.9, chars * 0.25 * scale + 0.55),
        h: (hasTall ? 1.05 : 0.72) * scale + 0.22,
      };
    }
    case "text": {
      const scale = obj.props.fontSize / 48;
      const lines = (obj.props.content || " ").split("\n");
      const maxChars = Math.max(...lines.map(estimateTextVisualChars));
      return {
        w: Math.max(0.8, maxChars * 0.3 * scale + 0.45),
        h: Math.max(0.55, lines.length * 0.65 * scale + 0.2),
      };
    }
    case "arrow": {
      const [x1, y1] = obj.props.start;
      const [x2, y2] = obj.props.end;
      return {
        w: Math.max(0.4, Math.abs(x2 - x1)),
        h: Math.max(0.4, Math.abs(y2 - y1)),
      };
    }
    case "line": {
      const [x1, y1] = obj.props.start;
      const [x2, y2] = obj.props.end;
      return {
        w: Math.max(0.4, Math.abs(x2 - x1)),
        h: Math.max(0.4, Math.abs(y2 - y1)),
      };
    }
    case "dot": {
      const visualD = Math.max(0.16, (obj.props.radius || 0.08) * 2);
      return { w: Math.max(0.42, visualD), h: Math.max(0.42, visualD) };
    }
    case "number_line": {
      const len = Math.max(1, obj.props.length || 6);
      const rad = getNumberLineRotationRad(obj.props.rotation ?? 0);
      const cosA = Math.abs(Math.cos(rad));
      const sinA = Math.abs(Math.sin(rad));
      const thickness = obj.props.includeNumbers ? 0.95 : 0.5;
      return {
        w: Math.max(thickness, len * cosA + thickness * sinA),
        h: Math.max(thickness, len * sinA + thickness * cosA),
      };
    }
    case "brace":
      return { w: 1.6, h: 0.7 };
    default:
      return { w: 1.6, h: 0.8 };
  }
}

/**
 * NumberLine rotation may be passed in degrees (e.g. 90, 45) or radians (e.g. 1.57).
 * Note: Manim Studio's inspector uses degrees for user-friendly editing (0..360)
 * or radians; if core stores degrees we convert cleanly.
 * Heuristic check is replaced once we verify exact core descriptor; we default to degrees
 * since core's pyFormat / numberLine converts degrees via `* DEGREES`.
 */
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

export function computeBraceGeometry(
  targetBounds: WorldBounds,
  direction: Direction2D,
  buff: number
): BraceGeometry {
  const depth = 0.24;
  const labelGap = 0.34;
  const halfW = Math.max(0.35, targetBounds.w / 2);
  const halfH = Math.max(0.28, targetBounds.h / 2);

  switch (direction) {
    case "UP": {
      const y = targetBounds.y + halfH + buff;
      return {
        p1: [targetBounds.x - halfW, y],
        p2: [targetBounds.x + halfW, y],
        tip: [targetBounds.x, y + depth],
        labelPos: [targetBounds.x, y + depth + labelGap],
        direction,
        depth,
      };
    }
    case "DOWN": {
      const y = targetBounds.y - halfH - buff;
      return {
        p1: [targetBounds.x - halfW, y],
        p2: [targetBounds.x + halfW, y],
        tip: [targetBounds.x, y - depth],
        labelPos: [targetBounds.x, y - depth - labelGap],
        direction,
        depth,
      };
    }
    case "LEFT": {
      const x = targetBounds.x - halfW - buff;
      return {
        p1: [x, targetBounds.y - halfH],
        p2: [x, targetBounds.y + halfH],
        tip: [x - depth, targetBounds.y],
        labelPos: [x - depth - labelGap - 0.18, targetBounds.y],
        direction,
        depth,
      };
    }
    case "RIGHT": {
      const x = targetBounds.x + halfW + buff;
      return {
        p1: [x, targetBounds.y - halfH],
        p2: [x, targetBounds.y + halfH],
        tip: [x + depth, targetBounds.y],
        labelPos: [x + depth + labelGap + 0.18, targetBounds.y],
        direction,
        depth,
      };
    }
  }
}

/**
 * Generates an SVG path string (in SVG coordinates where ySvg = -yWorld)
 * for a crisp curly mathematical brace.
 */
export function buildBraceSvgPath(geom: BraceGeometry): string {
  const [wx1, wy1] = geom.p1;
  const [wx2, wy2] = geom.p2;
  const x1 = wx1;
  const y1 = -wy1;
  const x2 = wx2;
  const y2 = -wy2;
  const d = geom.depth;

  if (geom.direction === "UP" || geom.direction === "DOWN") {
    const s = geom.direction === "DOWN" ? 1 : -1;
    const xm = (x1 + x2) / 2;
    const hs = Math.abs(x2 - x1) / 2;
    const r = Math.min(d * 0.55, hs * 0.4);
    const midY = y1 + s * (d * 0.5);
    const tipY = y1 + s * d;
    return [
      `M ${x1.toFixed(3)} ${y1.toFixed(3)}`,
      `Q ${x1.toFixed(3)} ${midY.toFixed(3)}, ${(x1 + r).toFixed(3)} ${midY.toFixed(3)}`,
      `L ${(xm - r).toFixed(3)} ${midY.toFixed(3)}`,
      `Q ${xm.toFixed(3)} ${midY.toFixed(3)}, ${xm.toFixed(3)} ${tipY.toFixed(3)}`,
      `Q ${xm.toFixed(3)} ${midY.toFixed(3)}, ${(xm + r).toFixed(3)} ${midY.toFixed(3)}`,
      `L ${(x2 - r).toFixed(3)} ${midY.toFixed(3)}`,
      `Q ${x2.toFixed(3)} ${midY.toFixed(3)}, ${x2.toFixed(3)} ${y2.toFixed(3)}`,
    ].join(" ");
  }

  // LEFT or RIGHT
  const s = geom.direction === "RIGHT" ? 1 : -1;
  const topY = Math.min(y1, y2);
  const botY = Math.max(y1, y2);
  const ym = (topY + botY) / 2;
  const hs = (botY - topY) / 2;
  const r = Math.min(d * 0.55, hs * 0.4);
  const midX = x1 + s * (d * 0.5);
  const tipX = x1 + s * d;
  return [
    `M ${x1.toFixed(3)} ${topY.toFixed(3)}`,
    `Q ${midX.toFixed(3)} ${topY.toFixed(3)}, ${midX.toFixed(3)} ${(topY + r).toFixed(3)}`,
    `L ${midX.toFixed(3)} ${(ym - r).toFixed(3)}`,
    `Q ${midX.toFixed(3)} ${ym.toFixed(3)}, ${tipX.toFixed(3)} ${ym.toFixed(3)}`,
    `Q ${midX.toFixed(3)} ${ym.toFixed(3)}, ${midX.toFixed(3)} ${(ym + r).toFixed(3)}`,
    `L ${midX.toFixed(3)} ${(botY - r).toFixed(3)}`,
    `Q ${midX.toFixed(3)} ${botY.toFixed(3)}, ${x2.toFixed(3)} ${botY.toFixed(3)}`,
  ].join(" ");
}

export function resolveSceneBounds(
  objects: SceneObject[],
  halfW: number,
  halfH: number
): Map<string, WorldBounds> {
  const map = new Map<string, WorldBounds>();
  const byId = new Map<string, SceneObject>(objects.map((o) => [o.id, o]));

  const resolve = (obj: SceneObject, visiting: Set<string>): WorldBounds => {
    const cached = map.get(obj.id);
    if (cached) return cached;
    if (visiting.has(obj.id)) {
      return { x: 0, y: 0, ...estimateObjectSize(obj) };
    }
    visiting.add(obj.id);

    let bounds: WorldBounds;
    if (obj.type === "arrow" || obj.type === "line") {
      const [x1, y1] = obj.props.start;
      const [x2, y2] = obj.props.end;
      bounds = {
        x: (x1 + x2) / 2,
        y: (y1 + y2) / 2,
        w: Math.max(0.4, Math.abs(x2 - x1)),
        h: Math.max(0.4, Math.abs(y2 - y1)),
      };
    } else if (obj.type === "function_plot") {
      const axes = byId.get(obj.props.axesId);
      bounds = axes ? resolve(axes, visiting) : { x: 0, y: 0, w: 6, h: 4 };
    } else if (obj.type === "surrounding_rectangle") {
      const target = byId.get(obj.props.targetId);
      const tb = target ? resolve(target, visiting) : { x: 0, y: 0, w: 2, h: 1 };
      bounds = {
        x: tb.x,
        y: tb.y,
        w: tb.w + obj.props.buff * 2,
        h: tb.h + obj.props.buff * 2,
      };
    } else if (obj.type === "brace") {
      const target = byId.get(obj.props.targetId);
      const tb = target ? resolve(target, visiting) : { x: 0, y: 0, w: 2, h: 1 };
      const geom = computeBraceGeometry(tb, obj.props.direction, obj.props.buff);
      const hasLabel = Boolean(obj.props.label?.trim());
      if (obj.props.direction === "UP" || obj.props.direction === "DOWN") {
        const centerY = hasLabel
          ? (geom.p1[1] + geom.labelPos[1]) / 2
          : (geom.p1[1] + geom.tip[1]) / 2;
        bounds = {
          x: tb.x,
          y: centerY,
          w: Math.max(0.8, tb.w),
          h: hasLabel ? geom.depth + 0.65 : geom.depth + 0.15,
        };
      } else {
        const centerX = hasLabel
          ? (geom.p1[0] + geom.labelPos[0]) / 2
          : (geom.p1[0] + geom.tip[0]) / 2;
        bounds = {
          x: centerX,
          y: tb.y,
          w: hasLabel ? geom.depth + 0.9 : geom.depth + 0.15,
          h: Math.max(0.7, tb.h),
        };
      }
    } else if (obj.type === "dot" && obj.props.axesId) {
      const axes = byId.get(obj.props.axesId);
      const size = estimateObjectSize(obj);
      if (axes && axes.type === "axes") {
        const ab = resolve(axes, visiting);
        const [dx, dy] = obj.props.dataCoords ?? [0, 0];
        const [wx, wy] = axesDataToWorld(axes, ab, dx, dy);
        bounds = { x: wx, y: wy, ...size };
      } else {
        const p = obj.placement;
        bounds = {
          x: p?.mode === "coordinates" ? p.x : 0,
          y: p?.mode === "coordinates" ? p.y : 0,
          ...size,
        };
      }
    } else {
      const size = estimateObjectSize(obj);
      const p = obj.placement;
      if (!p || p.mode === "coordinates") {
        bounds = { x: p?.x ?? 0, y: p?.y ?? 0, ...size };
      } else if (p.mode === "edge") {
        const pos = resolveEdgePosition(p.edge, p.buff, size, halfW, halfH);
        bounds = { ...pos, ...size };
      } else {
        const target = byId.get(p.targetId);
        const tb = target
          ? resolve(target, visiting)
          : { x: 0, y: 0, w: 0, h: 0 };
        const pos = resolveNextTo(tb, p.direction, p.buff, size);
        bounds = { ...pos, ...size };
      }
    }

    map.set(obj.id, bounds);
    return bounds;
  };

  for (const obj of objects) {
    resolve(obj, new Set());
  }
  return map;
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

/**
 * Safely samples a whitelisted math expression into contiguous SVG polyline segments
 * (automatically splitting across asymptotes / out-of-range discontinuities).
 */
export function sampleCurveSegments(
  expression: string,
  axesObj: Extract<SceneObject, { type: "axes" }>,
  axesBounds: WorldBounds,
  plotXRange?: [number, number]
): string[] {
  const checked = sanitizeMathExpression(expression);
  if (!checked.ok || !checked.pythonExpr) return [];

  const fn = createSafeMathEvaluator(checked.pythonExpr);
  if (!fn) return [];

  const [axMin, axMax] = axesObj.props.xRange;
  const [ayMin, ayMax] = axesObj.props.yRange;
  const ySpan = ayMax - ayMin || 1;

  const startX = plotXRange ? plotXRange[0] : axMin;
  const endX = plotXRange ? plotXRange[1] : axMax;
  const steps = 96;

  const segments: string[] = [];
  let current: string[] = [];
  let prevY: number | null = null;

  for (let i = 0; i <= steps; i++) {
    const xVal = startX + ((endX - startX) * i) / steps;
    let yVal: number;
    try {
      yVal = fn(xVal);
    } catch {
      if (current.length >= 2) segments.push(current.join(" "));
      current = [];
      prevY = null;
      continue;
    }

    const outOfRange =
      !Number.isFinite(yVal) ||
      yVal < ayMin - ySpan * 0.35 ||
      yVal > ayMax + ySpan * 0.35;
    const hasJump = prevY !== null && Math.abs(yVal - prevY) > ySpan * 0.85;

    if (outOfRange || hasJump) {
      if (current.length >= 2) segments.push(current.join(" "));
      current = [];
      prevY = null;
      if (outOfRange) continue;
    }

    const [worldX, worldY] = axesDataToWorld(axesObj, axesBounds, xVal, yVal);
    current.push(`${worldX.toFixed(3)},${(-worldY).toFixed(3)}`);
    prevY = yVal;
  }

  if (current.length >= 2) {
    segments.push(current.join(" "));
  }
  return segments;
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

export function isDirectlyPositionable(obj: SceneObject): boolean {
  if (
    obj.type === "text" ||
    obj.type === "math_tex" ||
    obj.type === "axes" ||
    obj.type === "circle" ||
    obj.type === "rectangle" ||
    obj.type === "number_line"
  ) {
    return true;
  }
  if (obj.type === "dot") {
    return true;
  }
  return false;
}
