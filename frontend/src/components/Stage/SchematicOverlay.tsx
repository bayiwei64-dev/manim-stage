import React, { useMemo } from "react";
import {
  sanitizeMathExpression,
  type Direction2D,
  type Edge2D,
  type SceneDocument,
  type SceneObject,
} from "../../core";

interface SchematicOverlayProps {
  document: SceneDocument;
  selectedObjectId: string | null;
  onSelectObject: (objectId: string) => void;
  /** When true, renders as translucent overlay over rendered video; when false, renders as full interactive schematic canvas */
  overlayMode?: boolean;
}

interface WorldBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

function getFrameDimensions(aspectRatio: SceneDocument["settings"]["aspectRatio"]): {
  halfW: number;
  halfH: number;
} {
  if (aspectRatio === "9:16") return { halfW: 4, halfH: 7.111 };
  if (aspectRatio === "1:1") return { halfW: 4, halfH: 4 };
  return { halfW: 7.111, halfH: 4 };
}

function estimateObjectSize(obj: SceneObject): { w: number; h: number } {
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
      const chars = Math.min(24, Math.max(4, obj.props.latex.replace(/\\[a-zA-Z]+/g, "X").length));
      return { w: chars * 0.28 * scale + 0.5, h: 0.72 * scale + 0.25 };
    }
    case "text": {
      const scale = obj.props.fontSize / 48;
      const chars = Math.min(26, Math.max(2, obj.props.content.length));
      return { w: chars * 0.36 * scale + 0.4, h: 0.65 * scale + 0.2 };
    }
    case "arrow": {
      const [x1, y1] = obj.props.start;
      const [x2, y2] = obj.props.end;
      return {
        w: Math.max(0.4, Math.abs(x2 - x1)),
        h: Math.max(0.4, Math.abs(y2 - y1)),
      };
    }
    default:
      return { w: 1.6, h: 0.8 };
  }
}

function resolveEdgePosition(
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

function resolveNextTo(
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
 * Safely evaluates a whitelisted math expression (validated by sanitizeMathExpression)
 * solely for 2D schematic curve preview. Never executes arbitrary code.
 */
function sampleCurvePoints(
  expression: string,
  axesObj: Extract<SceneObject, { type: "axes" }>,
  axesBounds: WorldBounds,
  plotXRange?: [number, number]
): string | null {
  const checked = sanitizeMathExpression(expression);
  if (!checked.ok || !checked.pythonExpr) return null;

  const fn = createSafeMathEvaluator(checked.pythonExpr);
  if (!fn) return null;

  const [axMin, axMax] = axesObj.props.xRange;
  const [ayMin, ayMax] = axesObj.props.yRange;
  const xSpan = axMax - axMin || 1;
  const ySpan = ayMax - ayMin || 1;

  const startX = plotXRange ? plotXRange[0] : axMin;
  const endX = plotXRange ? plotXRange[1] : axMax;
  const steps = 64;

  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const xVal = startX + ((endX - startX) * i) / steps;
    let yVal: number;
    try {
      yVal = fn(xVal);
    } catch {
      continue;
    }
    if (!Number.isFinite(yVal)) continue;
    // Clamp slightly outside axes range so asymptotic spikes stay neat
    if (yVal < ayMin - ySpan * 0.5 || yVal > ayMax + ySpan * 0.5) continue;

    const worldX = axesBounds.x - axesBounds.w / 2 + ((xVal - axMin) / xSpan) * axesBounds.w;
    const worldY = axesBounds.y - axesBounds.h / 2 + ((yVal - ayMin) / ySpan) * axesBounds.h;
    // SVG y is inverted relative to Manim world y
    pts.push(`${worldX.toFixed(3)},${(-worldY).toFixed(3)}`);
  }

  return pts.length >= 2 ? pts.join(" ") : null;
}

export const SchematicOverlay: React.FC<SchematicOverlayProps> = ({
  document,
  selectedObjectId,
  onSelectObject,
  overlayMode = false,
}) => {
  const { halfW, halfH } = getFrameDimensions(document.settings.aspectRatio);

  const boundsMap = useMemo(() => {
    const map = new Map<string, WorldBounds>();
    const byId = new Map<string, SceneObject>(document.objects.map((o) => [o.id, o]));

    const resolve = (obj: SceneObject, visiting: Set<string>): WorldBounds => {
      const cached = map.get(obj.id);
      if (cached) return cached;
      if (visiting.has(obj.id)) {
        return { x: 0, y: 0, ...estimateObjectSize(obj) };
      }
      visiting.add(obj.id);

      let bounds: WorldBounds;
      if (obj.type === "arrow") {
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
          const tb = target ? resolve(target, visiting) : { x: 0, y: 0, w: 0, h: 0 };
          const pos = resolveNextTo(tb, p.direction, p.buff, size);
          bounds = { ...pos, ...size };
        }
      }

      map.set(obj.id, bounds);
      return bounds;
    };

    for (const obj of document.objects) {
      resolve(obj, new Set());
    }
    return map;
  }, [document.objects, halfW, halfH]);

  const xTicks: number[] = [];
  for (let x = -Math.floor(halfW); x <= Math.floor(halfW); x++) xTicks.push(x);
  const yTicks: number[] = [];
  for (let y = -Math.floor(halfH); y <= Math.floor(halfH); y++) yTicks.push(y);

  const byId = useMemo(
    () => new Map<string, SceneObject>(document.objects.map((o) => [o.id, o])),
    [document.objects]
  );

  return (
    <svg
      viewBox={`${-halfW} ${-halfH} ${halfW * 2} ${halfH * 2}`}
      className={`w-full h-full select-none ${
        overlayMode ? "pointer-events-none" : ""
      }`}
      style={{
        backgroundColor: overlayMode ? "transparent" : document.settings.backgroundColor,
      }}
    >
      {/* Background subtle 1-unit Manim world grid */}
      <g opacity={overlayMode ? 0.32 : 0.45}>
        {xTicks.map((x) => (
          <line
            key={`gx_${x}`}
            x1={x}
            y1={-halfH}
            x2={x}
            y2={halfH}
            stroke={x === 0 ? "#38BDF8" : "#475569"}
            strokeWidth={x === 0 ? 0.03 : 0.014}
            strokeDasharray={x === 0 ? undefined : "0.08 0.08"}
          />
        ))}
        {yTicks.map((y) => (
          <line
            key={`gy_${y}`}
            x1={-halfW}
            y1={-y}
            x2={halfW}
            y2={-y}
            stroke={y === 0 ? "#38BDF8" : "#475569"}
            strokeWidth={y === 0 ? 0.03 : 0.014}
            strokeDasharray={y === 0 ? undefined : "0.08 0.08"}
          />
        ))}

        {/* Origin crosshair & subtle coordinate markers */}
        <circle cx={0} cy={0} r={0.07} fill="#38BDF8" />
        <text
          x={0.14}
          y={0.28}
          fontSize={0.22}
          fill="#94A3B8"
          fontFamily="monospace"
        >
          (0, 0)
        </text>
        <text
          x={halfW - 0.95}
          y={-0.12}
          fontSize={0.2}
          fill="#64748B"
          fontFamily="monospace"
        >
          +x ({halfW.toFixed(1)})
        </text>
        <text
          x={0.12}
          y={-halfH + 0.3}
          fontSize={0.2}
          fill="#64748B"
          fontFamily="monospace"
        >
          +y ({halfH.toFixed(1)})
        </text>
      </g>

      {/* Scene Objects */}
      {document.objects.map((obj) => {
        const b = boundsMap.get(obj.id) ?? { x: 0, y: 0, w: 1.5, h: 0.8 };
        const isSelected = obj.id === selectedObjectId;
        const cx = b.x;
        const cy = -b.y;
        const strokeCol = obj.style.color || "#38BDF8";
        const commonProps = {
          onClick: overlayMode
            ? undefined
            : (e: React.MouseEvent) => {
                e.stopPropagation();
                onSelectObject(obj.id);
              },
          className: overlayMode ? "" : "cursor-pointer",
          opacity: overlayMode ? 0.78 : obj.style.opacity,
        };

        if (obj.type === "circle") {
          return (
            <g key={obj.id} {...commonProps}>
              <circle
                cx={cx}
                cy={cy}
                r={obj.props.radius}
                fill={strokeCol}
                fillOpacity={obj.props.fillOpacity * 0.65}
                stroke={strokeCol}
                strokeWidth={Math.max(0.03, obj.props.strokeWidth * 0.012)}
              />
              {isSelected && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={obj.props.radius + 0.14}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth={0.035}
                  strokeDasharray="0.14 0.1"
                />
              )}
              <text
                x={cx}
                y={cy + obj.props.radius + 0.28}
                textAnchor="middle"
                fontSize={0.22}
                fill="#CBD5E1"
              >
                {obj.name}
              </text>
            </g>
          );
        }

        if (obj.type === "rectangle") {
          return (
            <g key={obj.id} {...commonProps}>
              <rect
                x={cx - b.w / 2}
                y={cy - b.h / 2}
                width={b.w}
                height={b.h}
                rx={obj.props.cornerRadius}
                fill={strokeCol}
                fillOpacity={obj.props.fillOpacity * 0.65}
                stroke={strokeCol}
                strokeWidth={Math.max(0.03, obj.props.strokeWidth * 0.012)}
              />
              {isSelected && (
                <rect
                  x={cx - b.w / 2 - 0.12}
                  y={cy - b.h / 2 - 0.12}
                  width={b.w + 0.24}
                  height={b.h + 0.24}
                  rx={obj.props.cornerRadius + 0.05}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth={0.035}
                  strokeDasharray="0.14 0.1"
                />
              )}
              <text
                x={cx}
                y={cy + b.h / 2 + 0.28}
                textAnchor="middle"
                fontSize={0.22}
                fill="#CBD5E1"
              >
                {obj.name}
              </text>
            </g>
          );
        }

        if (obj.type === "axes") {
          const [xMin, xMax] = obj.props.xRange;
          const [yMin, yMax] = obj.props.yRange;
          const zeroXFrac = xMax !== xMin ? (0 - xMin) / (xMax - xMin) : 0.5;
          const zeroYFrac = yMax !== yMin ? (0 - yMin) / (yMax - yMin) : 0.5;
          const originSvgX = cx - b.w / 2 + Math.max(0, Math.min(1, zeroXFrac)) * b.w;
          const originSvgY = cy + b.h / 2 - Math.max(0, Math.min(1, zeroYFrac)) * b.h;
          return (
            <g key={obj.id} {...commonProps}>
              <rect
                x={cx - b.w / 2}
                y={cy - b.h / 2}
                width={b.w}
                height={b.h}
                fill="#0F172A"
                fillOpacity={0.25}
                stroke={isSelected ? "#38BDF8" : "rgba(148,163,184,0.22)"}
                strokeWidth={isSelected ? 0.035 : 0.015}
                strokeDasharray="0.12 0.1"
              />
              {/* X axis */}
              <line
                x1={cx - b.w / 2}
                y1={originSvgY}
                x2={cx + b.w / 2}
                y2={originSvgY}
                stroke={strokeCol}
                strokeWidth={0.04}
              />
              {/* Y axis */}
              <line
                x1={originSvgX}
                y1={cy + b.h / 2}
                x2={originSvgX}
                y2={cy - b.h / 2}
                stroke={strokeCol}
                strokeWidth={0.04}
              />
              <text
                x={cx - b.w / 2 + 0.12}
                y={cy - b.h / 2 + 0.28}
                fontSize={0.21}
                fill="#94A3B8"
              >
                {obj.name} [{xMin}..{xMax}, {yMin}..{yMax}]
              </text>
            </g>
          );
        }

        if (obj.type === "function_plot") {
          const axesObj = byId.get(obj.props.axesId);
          if (!axesObj || axesObj.type !== "axes") return null;
          const axesBounds = boundsMap.get(axesObj.id) ?? b;
          const points = sampleCurvePoints(
            obj.props.expression,
            axesObj,
            axesBounds,
            obj.props.xRange
          );
          if (!points) return null;
          return (
            <g key={obj.id} {...commonProps}>
              <polyline
                points={points}
                fill="none"
                stroke={strokeCol}
                strokeWidth={Math.max(0.045, obj.props.strokeWidth * 0.014)}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {isSelected && (
                <polyline
                  points={points}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth={0.11}
                  opacity={0.3}
                />
              )}
            </g>
          );
        }

        if (obj.type === "arrow") {
          const [x1, y1] = obj.props.start;
          const [x2, y2] = obj.props.end;
          const sx1 = x1;
          const sy1 = -y1;
          const sx2 = x2;
          const sy2 = -y2;
          const angle = Math.atan2(sy2 - sy1, sx2 - sx1);
          const headLen = 0.28;
          const hx1 = sx2 - headLen * Math.cos(angle - Math.PI / 6);
          const hy1 = sy2 - headLen * Math.sin(angle - Math.PI / 6);
          const hx2 = sx2 - headLen * Math.cos(angle + Math.PI / 6);
          const hy2 = sy2 - headLen * Math.sin(angle + Math.PI / 6);
          return (
            <g key={obj.id} {...commonProps}>
              <line
                x1={sx1}
                y1={sy1}
                x2={sx2}
                y2={sy2}
                stroke={strokeCol}
                strokeWidth={Math.max(0.04, obj.props.strokeWidth * 0.012)}
              />
              <polygon
                points={`${sx2},${sy2} ${hx1},${hy1} ${hx2},${hy2}`}
                fill={strokeCol}
              />
              {isSelected && (
                <line
                  x1={sx1}
                  y1={sy1}
                  x2={sx2}
                  y2={sy2}
                  stroke="#38BDF8"
                  strokeWidth={0.14}
                  opacity={0.3}
                />
              )}
            </g>
          );
        }

        if (obj.type === "surrounding_rectangle") {
          return (
            <g key={obj.id} {...commonProps}>
              <rect
                x={cx - b.w / 2}
                y={cy - b.h / 2}
                width={b.w}
                height={b.h}
                rx={obj.props.cornerRadius}
                fill={strokeCol}
                fillOpacity={obj.props.fillOpacity * 0.45}
                stroke={strokeCol}
                strokeWidth={Math.max(0.035, obj.props.strokeWidth * 0.012)}
                strokeDasharray="0.12 0.08"
              />
            </g>
          );
        }

        // math_tex & text schematic boxes
        const previewText =
          obj.type === "math_tex" ? obj.props.latex : obj.props.content;

        return (
          <g key={obj.id} {...commonProps}>
            <rect
              x={cx - b.w / 2}
              y={cy - b.h / 2}
              width={b.w}
              height={b.h}
              rx={0.14}
              fill={isSelected ? "rgba(56, 189, 248, 0.16)" : "rgba(15, 23, 42, 0.65)"}
              stroke={isSelected ? "#38BDF8" : strokeCol}
              strokeWidth={isSelected ? 0.045 : 0.024}
              strokeDasharray={obj.type === "math_tex" ? "0.1 0.06" : undefined}
            />
            <text
              x={cx}
              y={cy + 0.09}
              textAnchor="middle"
              fontSize={Math.min(0.34, Math.max(0.22, b.h * 0.36))}
              fill={strokeCol}
              fontFamily={obj.type === "math_tex" ? "monospace" : "sans-serif"}
              fontWeight={obj.type === "text" && obj.props.weight === "BOLD" ? "bold" : "normal"}
            >
              {previewText.length > 26 ? `${previewText.slice(0, 25)}…` : previewText}
            </text>
            <text
              x={cx - b.w / 2 + 0.08}
              y={cy - b.h / 2 - 0.1}
              fontSize={0.19}
              fill="#94A3B8"
            >
              {obj.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
};
