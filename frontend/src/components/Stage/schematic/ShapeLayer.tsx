import React from "react";
import type { SceneObject } from "../../../core";
import { useI18n } from "../../../i18n";
import {
  buildBraceSvgPath,
  clamp,
  computeBraceGeometry,
  getNumberLineRotationRad,
  isDynamicCurveDot,
  isNonVisualObject,
  resolveLineEndpoints,
  sampleAreaSvgPath,
  sampleCurveSegments,
  type WorldBounds,
} from "../stageGeometry";
import type { DragHudState, DragKind } from "./types";

interface WorldGridProps {
  xTicks: number[];
  yTicks: number[];
  halfW: number;
  halfH: number;
  overlayMode: boolean;
  compact: boolean;
}

export const WorldGrid: React.FC<WorldGridProps> = ({
  xTicks,
  yTicks,
  halfW,
  halfH,
  overlayMode,
  compact,
}) => (
  <g opacity={overlayMode ? 0.25 : compact ? 0.18 : 0.34} pointerEvents="none">
    {xTicks.map((x) => (
      <line
        key={`gx_${x}`}
        x1={x}
        y1={-halfH}
        x2={x}
        y2={halfH}
        stroke={x === 0 ? "#A89CFF" : "#475569"}
        strokeWidth={x === 0 ? 0.024 : 0.012}
        strokeDasharray={x === 0 ? undefined : "0.06 0.09"}
      />
    ))}
    {yTicks.map((y) => (
      <line
        key={`gy_${y}`}
        x1={-halfW}
        y1={-y}
        x2={halfW}
        y2={-y}
        stroke={y === 0 ? "#A89CFF" : "#475569"}
        strokeWidth={y === 0 ? 0.024 : 0.012}
        strokeDasharray={y === 0 ? undefined : "0.06 0.09"}
      />
    ))}
    <circle cx={0} cy={0} r={0.05} fill="#A89CFF" />
    {!compact && (
      <>
        <text
          x={0.13}
          y={0.26}
          fontSize={0.18}
          fill="#94A3B8"
          fontFamily="monospace"
        >
          (0, 0)
        </text>
        <text
          x={halfW - 0.92}
          y={-0.12}
          fontSize={0.16}
          fill="#64748B"
          fontFamily="monospace"
        >
          +x ({halfW.toFixed(1)})
        </text>
        <text
          x={0.12}
          y={-halfH + 0.28}
          fontSize={0.16}
          fill="#64748B"
          fontFamily="monospace"
        >
          +y ({halfH.toFixed(1)})
        </text>
      </>
    )}
  </g>
);

interface ShapeLayerProps {
  objects: SceneObject[];
  byId: Map<string, SceneObject>;
  boundsMap: Map<string, WorldBounds>;
  hiddenMorphIds: Set<string>;
  visibleIdSet: Set<string> | null;
  selectedObjectId: string | null;
  hoveredId: string | null;
  dragHud: DragHudState | null;
  isInteractive: boolean;
  overlayMode: boolean;
  compact: boolean;
  setHoveredId: React.Dispatch<React.SetStateAction<string | null>>;
  onSelectObject?: (objectId: string) => void;
  startDrag: (e: React.PointerEvent, kind: DragKind, obj: SceneObject) => void;
}

export const ShapeLayer: React.FC<ShapeLayerProps> = ({
  objects,
  byId,
  boundsMap,
  hiddenMorphIds,
  visibleIdSet,
  selectedObjectId,
  hoveredId,
  dragHud,
  isInteractive,
  overlayMode,
  compact,
  setHoveredId,
  onSelectObject,
  startDrag,
}) => {
  const { t } = useI18n();

  return (
    <>
      {objects.map((obj) => {
        if (isNonVisualObject(obj) || hiddenMorphIds.has(obj.id)) return null;
        if (visibleIdSet && !visibleIdSet.has(obj.id)) return null;
        const b = boundsMap.get(obj.id) ?? { x: 0, y: 0, w: 1.5, h: 0.8 };
        const isSelected = !compact && obj.id === selectedObjectId;
        const isHovered = isInteractive && obj.id === hoveredId && !dragHud;
        const cx = b.x;
        const cy = -b.y;
        const strokeCol = obj.style.color || "#38BDF8";
        const baseOpacity = overlayMode ? 0.72 : obj.style.opacity;

        const selectOnlyHandlers = isInteractive
          ? {
              onPointerDown: (e: React.PointerEvent) => {
                if (e.button !== 0) return;
                e.stopPropagation();
                onSelectObject?.(obj.id);
              },
              onPointerEnter: () => setHoveredId(obj.id),
              onPointerLeave: () =>
                setHoveredId((prev) => (prev === obj.id ? null : prev)),
              className: "cursor-pointer",
            }
          : {};

        const placementDragHandlers = isInteractive
          ? {
              onPointerDown: (e: React.PointerEvent) =>
                startDrag(e, "move-placement", obj),
              onPointerEnter: () => setHoveredId(obj.id),
              onPointerLeave: () =>
                setHoveredId((prev) => (prev === obj.id ? null : prev)),
              className: "cursor-grab active:cursor-grabbing",
            }
          : {};

        // 1. AREA (Static or ValueTracker-linked shaded curve region down to y=0)
        if (obj.type === "area") {
          const areaGeom = sampleAreaSvgPath(obj, byId, boundsMap);
          if (!areaGeom) return null;
          const rawFillOpacity = clamp(
            (obj.props.opacity ?? 0.35) * baseOpacity,
            0.08,
            0.9
          );
          const areaFillOpacity = areaGeom.isSweepPreview
            ? clamp(rawFillOpacity * 0.78, 0.14, 0.72)
            : rawFillOpacity;
          return (
            <g key={obj.id} {...selectOnlyHandlers}>
              <path
                d={areaGeom.pathD}
                fill={strokeCol}
                fillOpacity={areaFillOpacity}
                stroke={
                  isSelected
                    ? "#A89CFF"
                    : isHovered || areaGeom.isSweepPreview
                      ? strokeCol
                      : "transparent"
                }
                strokeOpacity={
                  isSelected
                    ? 0.95
                    : isHovered
                      ? 0.75
                      : areaGeom.isSweepPreview
                        ? 0.45
                        : 1
                }
                strokeWidth={
                  isSelected ? 0.04 : areaGeom.isSweepPreview ? 0.024 : 0.025
                }
                strokeDasharray={
                  isSelected || areaGeom.isSweepPreview
                    ? "0.12 0.08"
                    : undefined
                }
              />
              {isSelected && obj.props.trackerId && !compact && !overlayMode && (
                <text
                  x={areaGeom.bounds.x}
                  y={-areaGeom.bounds.y}
                  textAnchor="middle"
                  fontSize={0.2}
                  fill="#E0F2FE"
                  pointerEvents="none"
                >
                  ⚡ {t("stageCanvasLinkedBadge")}
                </text>
              )}
            </g>
          );
        }

        // 2. CIRCLE
        if (obj.type === "circle") {
          const r = Math.max(0.08, obj.props.radius);
          return (
            <g key={obj.id} opacity={baseOpacity} {...placementDragHandlers}>
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill={strokeCol}
                fillOpacity={obj.props.fillOpacity * 0.65}
                stroke={strokeCol}
                strokeWidth={Math.max(0.032, obj.props.strokeWidth * 0.012)}
              />
              {(isSelected || isHovered) && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={r + 0.12}
                  fill="none"
                  stroke="#A89CFF"
                  strokeWidth={isSelected ? 0.036 : 0.022}
                  strokeDasharray="0.14 0.09"
                  opacity={isSelected ? 0.95 : 0.55}
                />
              )}
              {isSelected && isInteractive && (
                <>
                  <line
                    x1={cx}
                    y1={cy}
                    x2={cx + r}
                    y2={cy}
                    stroke="#A89CFF"
                    strokeWidth={0.024}
                    strokeDasharray="0.08 0.06"
                    opacity={0.75}
                    pointerEvents="none"
                  />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={0.055}
                    fill="#A89CFF"
                    pointerEvents="none"
                  />
                  <circle
                    cx={cx + r}
                    cy={cy}
                    r={0.14}
                    fill="#FFFFFF"
                    stroke="#7C6CF2"
                    strokeWidth={0.05}
                    className="cursor-ew-resize"
                    onPointerDown={(e) => startDrag(e, "handle-radius", obj)}
                  />
                </>
              )}
              {!compact && !overlayMode && (
                <text
                  x={cx}
                  y={cy + r + 0.26}
                  textAnchor="middle"
                  fontSize={0.2}
                  fill="#94A3B8"
                  pointerEvents="none"
                >
                  {obj.name}
                </text>
              )}
            </g>
          );
        }

        // 3. RECTANGLE
        if (obj.type === "rectangle") {
          const rx = cx - b.w / 2;
          const ry = cy - b.h / 2;
          return (
            <g key={obj.id} opacity={baseOpacity} {...placementDragHandlers}>
              <rect
                x={rx}
                y={ry}
                width={b.w}
                height={b.h}
                rx={obj.props.cornerRadius}
                fill={strokeCol}
                fillOpacity={obj.props.fillOpacity * 0.65}
                stroke={strokeCol}
                strokeWidth={Math.max(0.032, obj.props.strokeWidth * 0.012)}
              />
              {(isSelected || isHovered) && (
                <rect
                  x={rx - 0.1}
                  y={ry - 0.1}
                  width={b.w + 0.2}
                  height={b.h + 0.2}
                  rx={obj.props.cornerRadius + 0.04}
                  fill="none"
                  stroke="#A89CFF"
                  strokeWidth={isSelected ? 0.036 : 0.022}
                  strokeDasharray="0.14 0.09"
                  opacity={isSelected ? 0.95 : 0.55}
                />
              )}
              {isSelected && isInteractive && (
                <rect
                  x={cx + b.w / 2 - 0.13}
                  y={cy + b.h / 2 - 0.13}
                  width={0.26}
                  height={0.26}
                  rx={0.05}
                  fill="#FFFFFF"
                  stroke="#7C6CF2"
                  strokeWidth={0.05}
                  className="cursor-nwse-resize"
                  onPointerDown={(e) => startDrag(e, "handle-rect-size", obj)}
                />
              )}
              {!compact && !overlayMode && (
                <text
                  x={cx}
                  y={cy + b.h / 2 + 0.26}
                  textAnchor="middle"
                  fontSize={0.2}
                  fill="#94A3B8"
                  pointerEvents="none"
                >
                  {obj.name}
                </text>
              )}
            </g>
          );
        }

        // 4. AXES
        if (obj.type === "axes") {
          const [xMin, xMax, xStepRaw] = obj.props.xRange;
          const [yMin, yMax, yStepRaw] = obj.props.yRange;
          const xStep = Math.max(0.2, Math.abs(xStepRaw || 1));
          const yStep = Math.max(0.2, Math.abs(yStepRaw || 1));
          const xSpan = xMax - xMin || 1;
          const ySpan = yMax - yMin || 1;
          const zeroXFrac = clamp((0 - xMin) / xSpan, 0, 1);
          const zeroYFrac = clamp((0 - yMin) / ySpan, 0, 1);
          const originSvgX = cx - b.w / 2 + zeroXFrac * b.w;
          const originSvgY = cy + b.h / 2 - zeroYFrac * b.h;

          const xTickVals: number[] = [];
          if (xSpan / xStep <= 40) {
            for (
              let v = Math.ceil(xMin / xStep) * xStep;
              v <= xMax + 1e-6;
              v += xStep
            ) {
              xTickVals.push(Number(v.toFixed(3)));
            }
          }
          const yTickVals: number[] = [];
          if (ySpan / yStep <= 40) {
            for (
              let v = Math.ceil(yMin / yStep) * yStep;
              v <= yMax + 1e-6;
              v += yStep
            ) {
              yTickVals.push(Number(v.toFixed(3)));
            }
          }

          return (
            <g key={obj.id} opacity={baseOpacity} {...placementDragHandlers}>
              <rect
                x={cx - b.w / 2}
                y={cy - b.h / 2}
                width={b.w}
                height={b.h}
                fill="#0F172A"
                fillOpacity={overlayMode ? 0.08 : 0.22}
                stroke={
                  isSelected
                    ? "#A89CFF"
                    : isHovered
                      ? "rgba(168,156,255,0.45)"
                      : "rgba(148,163,184,0.18)"
                }
                strokeWidth={isSelected ? 0.036 : 0.015}
                strokeDasharray="0.12 0.1"
              />
              <line
                x1={cx - b.w / 2}
                y1={originSvgY}
                x2={cx + b.w / 2}
                y2={originSvgY}
                stroke={strokeCol}
                strokeWidth={0.038}
              />
              <line
                x1={originSvgX}
                y1={cy + b.h / 2}
                x2={originSvgX}
                y2={cy - b.h / 2}
                stroke={strokeCol}
                strokeWidth={0.038}
              />
              {obj.props.tips && (
                <>
                  <polygon
                    points={`${cx + b.w / 2 + 0.04},${originSvgY} ${cx + b.w / 2 - 0.14},${originSvgY - 0.08} ${cx + b.w / 2 - 0.14},${originSvgY + 0.08}`}
                    fill={strokeCol}
                  />
                  <polygon
                    points={`${originSvgX},${cy - b.h / 2 - 0.04} ${originSvgX - 0.08},${cy - b.h / 2 + 0.14} ${originSvgX + 0.08},${cy - b.h / 2 + 0.14}`}
                    fill={strokeCol}
                  />
                </>
              )}
              {xTickVals.map((val) => {
                const tx = cx - b.w / 2 + ((val - xMin) / xSpan) * b.w;
                return (
                  <g key={`ax_xt_${val}`} pointerEvents="none">
                    <line
                      x1={tx}
                      y1={originSvgY - 0.07}
                      x2={tx}
                      y2={originSvgY + 0.07}
                      stroke={strokeCol}
                      strokeWidth={0.022}
                      opacity={0.75}
                    />
                    {obj.props.includeNumbers && !compact && val !== 0 && (
                      <text
                        x={tx}
                        y={originSvgY + 0.25}
                        textAnchor="middle"
                        fontSize={0.17}
                        fill="#94A3B8"
                        fontFamily="monospace"
                      >
                        {Number.isInteger(val) ? val : val.toFixed(1)}
                      </text>
                    )}
                  </g>
                );
              })}
              {yTickVals.map((val) => {
                const ty = cy + b.h / 2 - ((val - yMin) / ySpan) * b.h;
                return (
                  <g key={`ax_yt_${val}`} pointerEvents="none">
                    <line
                      x1={originSvgX - 0.07}
                      y1={ty}
                      x2={originSvgX + 0.07}
                      y2={ty}
                      stroke={strokeCol}
                      strokeWidth={0.022}
                      opacity={0.75}
                    />
                    {obj.props.includeNumbers && !compact && val !== 0 && (
                      <text
                        x={originSvgX - 0.14}
                        y={ty + 0.06}
                        textAnchor="end"
                        fontSize={0.17}
                        fill="#94A3B8"
                        fontFamily="monospace"
                      >
                        {Number.isInteger(val) ? val : val.toFixed(1)}
                      </text>
                    )}
                  </g>
                );
              })}
              {!compact && !overlayMode && (
                <text
                  x={cx - b.w / 2 + 0.12}
                  y={cy - b.h / 2 + 0.25}
                  fontSize={0.19}
                  fill="#94A3B8"
                  pointerEvents="none"
                >
                  {obj.name}
                </text>
              )}
            </g>
          );
        }

        // 5. FUNCTION PLOT
        if (obj.type === "function_plot") {
          const axesObj = byId.get(obj.props.axesId);
          if (!axesObj || axesObj.type !== "axes") return null;
          const axesBounds = boundsMap.get(axesObj.id) ?? b;
          const segments = sampleCurveSegments(
            obj.props.expression,
            axesObj,
            axesBounds,
            obj.props.xRange
          );
          if (segments.length === 0) return null;
          return (
            <g key={obj.id} opacity={baseOpacity} {...selectOnlyHandlers}>
              {segments.map((pts, idx) => (
                <React.Fragment key={idx}>
                  {isInteractive && (
                    <polyline
                      points={pts}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={0.32}
                    />
                  )}
                  {(isSelected || isHovered) && (
                    <polyline
                      points={pts}
                      fill="none"
                      stroke="#A89CFF"
                      strokeWidth={isSelected ? 0.14 : 0.1}
                      opacity={isSelected ? 0.38 : 0.22}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  <polyline
                    points={pts}
                    fill="none"
                    stroke={strokeCol}
                    strokeWidth={Math.max(0.045, obj.props.strokeWidth * 0.014)}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </React.Fragment>
              ))}
            </g>
          );
        }

        // 6. ARROW & 7. LINE (static point-to-point OR ValueTracker dynamic tangent)
        if (obj.type === "arrow" || obj.type === "line") {
          const lineGeom =
            obj.type === "line"
              ? resolveLineEndpoints(obj, byId, boundsMap)
              : {
                  start: obj.props.start,
                  end: obj.props.end,
                  center: [
                    (obj.props.start[0] + obj.props.end[0]) / 2,
                    (obj.props.start[1] + obj.props.end[1]) / 2,
                  ] as [number, number],
                  isDynamic: false,
                };

          const [x1, y1] = lineGeom.start;
          const [x2, y2] = lineGeom.end;
          const sx1 = x1;
          const sy1 = -y1;
          const sx2 = x2;
          const sy2 = -y2;
          const isArrow = obj.type === "arrow";
          const isDashed = obj.type === "line" && obj.props.dashed;
          const isDynamicTan = lineGeom.isDynamic;
          const dashLen =
            obj.type === "line"
              ? Math.max(0.06, obj.props.dashLength || 0.12)
              : 0;

          const dx = sx2 - sx1;
          const dy = sy2 - sy1;
          const segLen = Math.hypot(dx, dy) || 0.001;
          const angle = Math.atan2(dy, dx);
          const headLen = Math.min(0.28, segLen * 0.35);
          const hx1 = sx2 - headLen * Math.cos(angle - Math.PI / 6);
          const hy1 = sy2 - headLen * Math.sin(angle - Math.PI / 6);
          const hx2 = sx2 - headLen * Math.cos(angle + Math.PI / 6);
          const hy2 = sy2 - headLen * Math.sin(angle + Math.PI / 6);

          return (
            <g
              key={obj.id}
              opacity={baseOpacity}
              onPointerEnter={
                isInteractive ? () => setHoveredId(obj.id) : undefined
              }
              onPointerLeave={
                isInteractive
                  ? () =>
                      setHoveredId((prev) => (prev === obj.id ? null : prev))
                  : undefined
              }
            >
              {isInteractive && (
                <line
                  x1={sx1}
                  y1={sy1}
                  x2={sx2}
                  y2={sy2}
                  stroke="transparent"
                  strokeWidth={0.32}
                  className={
                    isDynamicTan
                      ? "cursor-pointer"
                      : "cursor-grab active:cursor-grabbing"
                  }
                  onPointerDown={(e) => {
                    if (isDynamicTan) {
                      if (e.button !== 0) return;
                      e.stopPropagation();
                      onSelectObject?.(obj.id);
                    } else {
                      startDrag(e, "move-segment-body", obj);
                    }
                  }}
                />
              )}
              {(isSelected || isHovered) && (
                <line
                  x1={sx1}
                  y1={sy1}
                  x2={sx2}
                  y2={sy2}
                  stroke={isDynamicTan ? "#A855F7" : "#38BDF8"}
                  strokeWidth={isSelected ? 0.15 : 0.1}
                  opacity={isSelected ? 0.36 : 0.2}
                  strokeLinecap="round"
                  pointerEvents="none"
                />
              )}
              <line
                x1={sx1}
                y1={sy1}
                x2={isArrow ? sx2 - headLen * 0.65 * Math.cos(angle) : sx2}
                y2={isArrow ? sy2 - headLen * 0.65 * Math.sin(angle) : sy2}
                stroke={strokeCol}
                strokeWidth={Math.max(0.04, obj.props.strokeWidth * 0.012)}
                strokeDasharray={
                  isDashed ? `${dashLen} ${dashLen * 0.75}` : undefined
                }
                strokeLinecap="round"
                pointerEvents="none"
              />
              {isArrow && (
                <polygon
                  points={`${sx2},${sy2} ${hx1},${hy1} ${hx2},${hy2}`}
                  fill={strokeCol}
                  pointerEvents="none"
                />
              )}
              {isDynamicTan && isSelected && !compact && !overlayMode && (
                <>
                  <circle
                    cx={lineGeom.center[0]}
                    cy={-lineGeom.center[1]}
                    r={0.09}
                    fill="#A855F7"
                    stroke="#F8FAFC"
                    strokeWidth={0.025}
                    pointerEvents="none"
                  />
                  <text
                    x={lineGeom.center[0]}
                    y={-lineGeom.center[1] - 0.2}
                    textAnchor="middle"
                    fontSize={0.18}
                    fill="#D8B4FE"
                    pointerEvents="none"
                  >
                    ⚡ {t("stageCanvasLinkedBadge")}
                  </text>
                </>
              )}
              {isSelected && isInteractive && !isDynamicTan && (
                <>
                  <circle
                    cx={sx1}
                    cy={sy1}
                    r={0.14}
                    fill="#FFFFFF"
                    stroke="#7C6CF2"
                    strokeWidth={0.05}
                    className="cursor-move"
                    onPointerDown={(e) => startDrag(e, "handle-start", obj)}
                  />
                  <circle
                    cx={sx2}
                    cy={sy2}
                    r={0.14}
                    fill="#7C6CF2"
                    stroke="#FFFFFF"
                    strokeWidth={0.045}
                    className="cursor-move"
                    onPointerDown={(e) => startDrag(e, "handle-end", obj)}
                  />
                </>
              )}
            </g>
          );
        }

        // 8. DOT (World coords, static axes.c2p, OR dynamic ValueTracker curve point)
        if (obj.type === "dot") {
          const r = Math.max(0.07, obj.props.radius || 0.08);
          const isDynamicDot = isDynamicCurveDot(obj);
          const isAxesBound = Boolean(obj.props.axesId);
          const dotDragKind: DragKind = isAxesBound
            ? "move-dot-axes"
            : "move-placement";
          return (
            <g
              key={obj.id}
              opacity={baseOpacity}
              onPointerDown={
                isInteractive
                  ? (e) => {
                      if (isDynamicDot) {
                        if (e.button !== 0) return;
                        e.stopPropagation();
                        onSelectObject?.(obj.id);
                      } else {
                        startDrag(e, dotDragKind, obj);
                      }
                    }
                  : undefined
              }
              onPointerEnter={
                isInteractive ? () => setHoveredId(obj.id) : undefined
              }
              onPointerLeave={
                isInteractive
                  ? () =>
                      setHoveredId((prev) => (prev === obj.id ? null : prev))
                  : undefined
              }
              className={
                isInteractive
                  ? isDynamicDot
                    ? "cursor-pointer"
                    : "cursor-grab active:cursor-grabbing"
                  : ""
              }
            >
              {isInteractive && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={Math.max(0.24, r + 0.15)}
                  fill="transparent"
                />
              )}
              {(isSelected || isHovered) && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={r + 0.13}
                  fill="none"
                  stroke="#A89CFF"
                  strokeWidth={isSelected ? 0.038 : 0.022}
                  strokeDasharray="0.09 0.06"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill={strokeCol}
                fillOpacity={Math.max(0.25, obj.props.fillOpacity ?? 1)}
                stroke="#FFFFFF"
                strokeOpacity={0.35}
                strokeWidth={0.018}
              />
              {!compact && !overlayMode && (
                <text
                  x={cx}
                  y={cy - r - 0.14}
                  textAnchor="middle"
                  fontSize={0.18}
                  fill={isDynamicDot && isSelected ? "#D8B4FE" : "#CBD5E1"}
                  pointerEvents="none"
                >
                  {isDynamicDot && isSelected
                    ? `⚡ ${t("stageCanvasLinkedBadge")} · ${obj.name}`
                    : obj.name}
                </text>
              )}
            </g>
          );
        }

        // 9. NUMBER LINE
        if (obj.type === "number_line") {
          const [xMin, xMax, xStepRaw] = obj.props.xRange;
          const xStep = Math.max(0.2, Math.abs(xStepRaw || 1));
          const span = xMax - xMin || 1;
          const len = Math.max(1, obj.props.length || 6);
          const rotDeg = obj.props.rotation ?? 0;
          const tickVals: number[] = [];
          if (span / xStep <= 40) {
            for (
              let v = Math.ceil(xMin / xStep) * xStep;
              v <= xMax + 1e-6;
              v += xStep
            ) {
              tickVals.push(Number(v.toFixed(3)));
            }
          }
          const halfL = len / 2;
          const rad = getNumberLineRotationRad(rotDeg);
          const svgRotDeg = (-rad * 180) / Math.PI;

          return (
            <g
              key={obj.id}
              opacity={baseOpacity}
              transform={`translate(${cx}, ${cy}) rotate(${svgRotDeg})`}
              {...placementDragHandlers}
            >
              {isInteractive && (
                <rect
                  x={-halfL - 0.15}
                  y={-0.38}
                  width={len + 0.3}
                  height={0.76}
                  fill="transparent"
                />
              )}
              {(isSelected || isHovered) && (
                <rect
                  x={-halfL - 0.16}
                  y={-0.38}
                  width={len + 0.36}
                  height={obj.props.includeNumbers ? 0.92 : 0.72}
                  rx={0.12}
                  fill="rgba(124,108,242,0.08)"
                  stroke="#A89CFF"
                  strokeWidth={isSelected ? 0.032 : 0.02}
                  strokeDasharray="0.12 0.08"
                />
              )}
              <line
                x1={-halfL}
                y1={0}
                x2={halfL}
                y2={0}
                stroke={strokeCol}
                strokeWidth={0.042}
                strokeLinecap="round"
              />
              {obj.props.includeTip && (
                <polygon
                  points={`${halfL + 0.12},0 ${halfL - 0.09},-0.09 ${halfL - 0.09},0.09`}
                  fill={strokeCol}
                />
              )}
              {tickVals.map((val) => {
                const tx = -halfL + ((val - xMin) / span) * len;
                return (
                  <g key={`nl_${val}`} pointerEvents="none">
                    <line
                      x1={tx}
                      y1={-0.11}
                      x2={tx}
                      y2={0.11}
                      stroke={strokeCol}
                      strokeWidth={0.026}
                    />
                    {obj.props.includeNumbers && !compact && (
                      <text
                        x={tx}
                        y={0.34}
                        textAnchor="middle"
                        fontSize={0.19}
                        fill="#CBD5E1"
                        fontFamily="monospace"
                      >
                        {Number.isInteger(val) ? val : val.toFixed(1)}
                      </text>
                    )}
                  </g>
                );
              })}
              {!compact && !overlayMode && (
                <text
                  x={-halfL}
                  y={-0.22}
                  fontSize={0.18}
                  fill="#94A3B8"
                  pointerEvents="none"
                >
                  {obj.name}
                </text>
              )}
            </g>
          );
        }

        // 10. BRACE
        if (obj.type === "brace") {
          const target = byId.get(obj.props.targetId);
          const tb = target
            ? boundsMap.get(target.id) ?? { x: 0, y: 0, w: 2, h: 1 }
            : { x: 0, y: 0, w: 2, h: 1 };
          const geom = computeBraceGeometry(
            tb,
            obj.props.direction,
            obj.props.buff ?? 0.15
          );
          const pathD = buildBraceSvgPath(geom);
          const labelText = obj.props.label?.trim() ?? "";
          const renderSvgLabel =
            labelText.length > 0 && (!obj.props.labelIsLatex || overlayMode);

          return (
            <g key={obj.id} opacity={baseOpacity} {...selectOnlyHandlers}>
              {isInteractive && (
                <path
                  d={pathD}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={0.35}
                />
              )}
              {(isSelected || isHovered) && (
                <path
                  d={pathD}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth={0.12}
                  opacity={0.35}
                />
              )}
              <path
                d={pathD}
                fill="none"
                stroke={strokeCol}
                strokeWidth={0.042}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {renderSvgLabel && (
                <text
                  x={geom.labelPos[0]}
                  y={-geom.labelPos[1] + 0.08}
                  textAnchor="middle"
                  fontSize={0.26}
                  fill={strokeCol}
                  fontFamily="sans-serif"
                >
                  {labelText.length > 22
                    ? `${labelText.slice(0, 21)}…`
                    : labelText}
                </text>
              )}
            </g>
          );
        }

        // 11. SURROUNDING RECTANGLE
        if (obj.type === "surrounding_rectangle") {
          return (
            <g key={obj.id} opacity={baseOpacity} {...selectOnlyHandlers}>
              <rect
                x={cx - b.w / 2}
                y={cy - b.h / 2}
                width={b.w}
                height={b.h}
                rx={obj.props.cornerRadius}
                fill={strokeCol}
                fillOpacity={obj.props.fillOpacity * 0.45}
                stroke={isSelected ? "#38BDF8" : strokeCol}
                strokeWidth={Math.max(
                  isSelected ? 0.045 : 0.035,
                  obj.props.strokeWidth * 0.012
                )}
                strokeDasharray="0.12 0.08"
              />
            </g>
          );
        }

        // 12. MATH_TEX (interactive SVG hit frame; KaTeX HTML rendered in Layer 2)
        if (obj.type === "math_tex") {
          const showBoxFrame = isSelected || isHovered || overlayMode;
          return (
            <g key={obj.id} opacity={baseOpacity} {...placementDragHandlers}>
              <rect
                x={cx - b.w / 2}
                y={cy - b.h / 2}
                width={b.w}
                height={b.h}
                rx={0.14}
                fill={
                  isSelected
                    ? "rgba(124, 108, 242, 0.14)"
                    : isHovered
                      ? "rgba(124, 108, 242, 0.08)"
                      : overlayMode
                        ? "rgba(15, 23, 42, 0.55)"
                        : "transparent"
                }
                stroke={
                  isSelected
                    ? "#A89CFF"
                    : isHovered
                      ? "rgba(168, 156, 255, 0.55)"
                      : overlayMode
                        ? strokeCol
                        : "rgba(148, 163, 184, 0.18)"
                }
                strokeWidth={
                  isSelected
                    ? 0.042
                    : isHovered
                      ? 0.028
                      : showBoxFrame
                        ? 0.024
                        : 0.014
                }
                strokeDasharray={isSelected ? undefined : "0.1 0.07"}
              />
              {overlayMode && (
                <text
                  x={cx}
                  y={cy + 0.08}
                  textAnchor="middle"
                  fontSize={Math.min(0.32, Math.max(0.2, b.h * 0.34))}
                  fill={strokeCol}
                  fontFamily="monospace"
                >
                  {obj.props.latex.length > 26
                    ? `${obj.props.latex.slice(0, 25)}…`
                    : obj.props.latex}
                </text>
              )}
              {!compact && !overlayMode && (isSelected || isHovered) && (
                <text
                  x={cx - b.w / 2 + 0.06}
                  y={cy - b.h / 2 - 0.09}
                  fontSize={0.18}
                  fill="#7DD3FC"
                  pointerEvents="none"
                >
                  {obj.name}
                </text>
              )}
            </g>
          );
        }

        // 13. TEXT
        if (obj.type === "text") {
          const lines = (obj.props.content || "").split("\n");
          const fontSizeWorld = Math.max(
            0.2,
            (obj.props.fontSize / 48) * 0.46
          );
          const lineHeight = fontSizeWorld * 1.25;
          return (
            <g key={obj.id} opacity={baseOpacity} {...placementDragHandlers}>
              <rect
                x={cx - b.w / 2}
                y={cy - b.h / 2}
                width={b.w}
                height={b.h}
                rx={0.12}
                fill={
                  isSelected
                    ? "rgba(124, 108, 242, 0.14)"
                    : isHovered
                      ? "rgba(124, 108, 242, 0.08)"
                      : overlayMode
                        ? "rgba(15, 23, 42, 0.5)"
                        : "transparent"
                }
                stroke={
                  isSelected
                    ? "#A89CFF"
                    : isHovered
                      ? "rgba(168, 156, 255, 0.55)"
                      : overlayMode
                        ? strokeCol
                        : "transparent"
                }
                strokeWidth={isSelected ? 0.04 : 0.022}
                strokeDasharray={isSelected ? undefined : "0.1 0.06"}
              />
              {lines.map((ln, idx) => (
                <text
                  key={idx}
                  x={cx}
                  y={
                    cy +
                    (idx - (lines.length - 1) / 2) * lineHeight +
                    fontSizeWorld * 0.34
                  }
                  textAnchor="middle"
                  fontSize={fontSizeWorld}
                  fill={strokeCol}
                  fontFamily="system-ui, -apple-system, 'Noto Sans', 'DejaVu Sans', 'PingFang SC', 'Microsoft YaHei', sans-serif"
                  fontWeight={obj.props.weight === "BOLD" ? "700" : "400"}
                  pointerEvents="none"
                >
                  {ln}
                </text>
              ))}
              {!compact && !overlayMode && (isSelected || isHovered) && (
                <text
                  x={cx - b.w / 2 + 0.06}
                  y={cy - b.h / 2 - 0.09}
                  fontSize={0.18}
                  fill="#7DD3FC"
                  pointerEvents="none"
                >
                  {obj.name}
                </text>
              )}
            </g>
          );
        }

        return null;
      })}
    </>
  );
};
