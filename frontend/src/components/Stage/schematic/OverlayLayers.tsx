import React from "react";
import { Copy, Crosshair, Sparkles, Trash2, Zap } from "lucide-react";
import type { SceneObject } from "../../../core";
import { useI18n } from "../../../i18n";
import {
  computeBraceGeometry,
  isNonVisualObject,
  type WorldBounds,
} from "../stageGeometry";
import type {
  DragHudState,
  FittedStageMetrics,
  RenderedLatex,
} from "./types";

interface SvgSelectionAndGuidesProps {
  compact: boolean;
  overlayMode: boolean;
  selectedObj: SceneObject | null;
  selectedBounds: WorldBounds | null;
  errorObjectId?: string | null;
  boundsMap: Map<string, WorldBounds>;
  dragHud: DragHudState | null;
  halfW: number;
  halfH: number;
}

export const SvgSelectionAndGuides: React.FC<SvgSelectionAndGuidesProps> = ({
  compact,
  overlayMode,
  selectedObj,
  selectedBounds,
  errorObjectId,
  boundsMap,
  dragHud,
  halfW,
  halfH,
}) => {
  const errorBounds =
    !compact && !overlayMode && errorObjectId
      ? boundsMap.get(errorObjectId) ?? null
      : null;

  return (
    <>
      {/* Unified Lavender Selection Frame & 4-Corner Handles */}
      {!compact && !overlayMode && selectedObj && selectedBounds && (
        <g pointerEvents="none">
          <rect
            x={selectedBounds.x - selectedBounds.w / 2 - 0.1}
            y={-selectedBounds.y - selectedBounds.h / 2 - 0.1}
            width={selectedBounds.w + 0.2}
            height={selectedBounds.h + 0.2}
            rx={0.14}
            fill="none"
            stroke="#A89CFF"
            strokeWidth={0.032}
            strokeDasharray="0.14 0.1"
            opacity={0.95}
          />
          {[
            [
              selectedBounds.x - selectedBounds.w / 2 - 0.1,
              -selectedBounds.y - selectedBounds.h / 2 - 0.1,
            ],
            [
              selectedBounds.x + selectedBounds.w / 2 + 0.1,
              -selectedBounds.y - selectedBounds.h / 2 - 0.1,
            ],
            [
              selectedBounds.x - selectedBounds.w / 2 - 0.1,
              -selectedBounds.y + selectedBounds.h / 2 + 0.1,
            ],
            [
              selectedBounds.x + selectedBounds.w / 2 + 0.1,
              -selectedBounds.y + selectedBounds.h / 2 + 0.1,
            ],
          ].map(([hx, hy], idx) => (
            <circle
              key={`sel_corner_${idx}`}
              cx={hx}
              cy={hy}
              r={0.09}
              fill="#FFFFFF"
              stroke="#7C6CF2"
              strokeWidth={0.04}
            />
          ))}
        </g>
      )}

      {/* Faulty Error Object Amber Highlight + '!' Badge */}
      {errorBounds && (
        <g pointerEvents="none">
          <rect
            x={errorBounds.x - errorBounds.w / 2 - 0.14}
            y={-errorBounds.y - errorBounds.h / 2 - 0.14}
            width={errorBounds.w + 0.28}
            height={errorBounds.h + 0.28}
            rx={0.16}
            fill="rgba(244, 192, 78, 0.12)"
            stroke="#F4C04E"
            strokeWidth={0.042}
            strokeDasharray="0.16 0.1"
          />
          <circle
            cx={errorBounds.x + errorBounds.w / 2 + 0.14}
            cy={-errorBounds.y - errorBounds.h / 2 - 0.14}
            r={0.22}
            fill="#F4C04E"
            stroke="#0F172A"
            strokeWidth={0.04}
          />
          <text
            x={errorBounds.x + errorBounds.w / 2 + 0.14}
            y={-errorBounds.y - errorBounds.h / 2 - 0.06}
            textAnchor="middle"
            fontSize={0.25}
            fontWeight="800"
            fill="#2B2540"
          >
            !
          </text>
        </g>
      )}

      {/* Glowing Alignment Guide Lines during active drag */}
      {dragHud &&
        dragHud.guides.map((g, i) => {
          const stroke = g.kind === "origin" ? "#F4C04E" : "#A89CFF";
          return g.axis === "x" ? (
            <line
              key={`guide_x_${i}`}
              x1={g.value}
              y1={-halfH}
              x2={g.value}
              y2={halfH}
              stroke={stroke}
              strokeWidth={0.032}
              strokeDasharray="0.14 0.09"
              opacity={0.92}
              pointerEvents="none"
            />
          ) : (
            <line
              key={`guide_y_${i}`}
              x1={-halfW}
              y1={-g.value}
              x2={halfW}
              y2={-g.value}
              stroke={stroke}
              strokeWidth={0.032}
              strokeDasharray="0.14 0.09"
              opacity={0.92}
              pointerEvents="none"
            />
          );
        })}
    </>
  );
};

interface KatexOverlayLayerProps {
  objects: SceneObject[];
  byId: Map<string, SceneObject>;
  boundsMap: Map<string, WorldBounds>;
  hiddenMorphIds: Set<string>;
  visibleIdSet: Set<string> | null;
  katexCache: Map<string, RenderedLatex>;
  fittedStage: FittedStageMetrics;
  compact: boolean;
  worldToPercent: (wx: number, wy: number) => { left: string; top: string };
}

export const KatexOverlayLayer: React.FC<KatexOverlayLayerProps> = ({
  objects,
  byId,
  boundsMap,
  hiddenMorphIds,
  visibleIdSet,
  katexCache,
  fittedStage,
  compact,
  worldToPercent,
}) => {
  const { lang } = useI18n();

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      {objects.map((obj) => {
        if (isNonVisualObject(obj) || hiddenMorphIds.has(obj.id)) {
          return null;
        }
        if (visibleIdSet && !visibleIdSet.has(obj.id)) {
          return null;
        }
        if (obj.type === "math_tex") {
          const b = boundsMap.get(obj.id);
          if (!b) return null;
          const pos = worldToPercent(b.x, b.y);
          const rendered = katexCache.get(obj.id);
          const fontPx = Math.max(
            compact ? 7 : 10,
            (obj.props.fontSize / 48) * fittedStage.pxPerUnit * 0.5
          );
          return (
            <div
              key={`katex_${obj.id}`}
              style={{
                position: "absolute",
                left: pos.left,
                top: pos.top,
                transform: "translate(-50%, -50%)",
                color: obj.style.color || "#F8FAFC",
                opacity: obj.style.opacity,
                fontSize: `${fontPx.toFixed(1)}px`,
                lineHeight: 1.15,
                whiteSpace: "nowrap",
              }}
              className="katex-stage-node"
            >
              {rendered?.ok ? (
                rendered.html ? (
                  <div dangerouslySetInnerHTML={{ __html: rendered.html }} />
                ) : (
                  <span className="text-slate-500 font-mono text-[0.75em]">
                    {lang === "en" ? "(empty)" : "(空公式)"}
                  </span>
                )
              ) : (
                <span className="font-mono text-[0.72em] text-amber-300/95 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-400/30">
                  {rendered?.raw ?? obj.props.latex}
                </span>
              )}
            </div>
          );
        }

        if (
          obj.type === "brace" &&
          obj.props.labelIsLatex &&
          obj.props.label?.trim()
        ) {
          const target = byId.get(obj.props.targetId);
          const tb = target
            ? boundsMap.get(target.id) ?? { x: 0, y: 0, w: 2, h: 1 }
            : { x: 0, y: 0, w: 2, h: 1 };
          const geom = computeBraceGeometry(
            tb,
            obj.props.direction,
            obj.props.buff ?? 0.15
          );
          const pos = worldToPercent(geom.labelPos[0], geom.labelPos[1]);
          const rendered = katexCache.get(obj.id);
          const fontPx = Math.max(
            compact ? 6 : 9,
            fittedStage.pxPerUnit * 0.34
          );
          return (
            <div
              key={`katex_brace_${obj.id}`}
              style={{
                position: "absolute",
                left: pos.left,
                top: pos.top,
                transform: "translate(-50%, -50%)",
                color: obj.style.color || "#F8FAFC",
                opacity: obj.style.opacity,
                fontSize: `${fontPx.toFixed(1)}px`,
                whiteSpace: "nowrap",
              }}
            >
              {rendered?.ok ? (
                <div dangerouslySetInnerHTML={{ __html: rendered.html }} />
              ) : (
                <span className="font-mono text-[0.8em]">
                  {obj.props.label}
                </span>
              )}
            </div>
          );
        }

        return null;
      })}
    </div>
  );
};

interface DragHudChipProps {
  dragHud: DragHudState;
  pos: { left: string; top: string };
}

export const DragHudChip: React.FC<DragHudChipProps> = ({ dragHud, pos }) => {
  const { t } = useI18n();

  return (
    <div
      className="absolute z-30 pointer-events-none"
      style={{
        left: pos.left,
        top: pos.top,
        transform: "translate(-50%, -100%)",
      }}
    >
      <div className="flex flex-col items-center gap-1">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-ms-stage/95 border border-primary-ring/70 shadow-xl backdrop-blur-md text-[11px] font-mono text-white whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
          <span className="font-semibold">{dragHud.primaryText}</span>
          {dragHud.subText && (
            <span className="text-white/65 font-sans text-[10px]">
              · {dragHud.subText}
            </span>
          )}
          {dragHud.altPressed && (
            <span className="px-1.5 py-0.2 rounded bg-sun/25 text-sun-50 font-sans text-[10px]">
              {t("stageCanvasNoSnapHint")}
            </span>
          )}
        </div>
        {dragHud.convertedHint && (
          <span className="px-2 py-0.5 rounded-full bg-sun-50 border border-sun/60 text-[10px] font-semibold text-sun-800 shadow whitespace-nowrap">
            {t("stageCanvasConvertedHint")}
          </span>
        )}
      </div>
    </div>
  );
};

interface SelectionMiniToolbarProps {
  selectedObj: SceneObject;
  selectionBadgeSuffix?: string | null;
  pos: { left: string; top: string; placeBelow: boolean };
  isSelectedTrackerLinked: boolean;
  canCenterSelected: boolean;
  onDerive: (objectId: string) => void;
  onCenter: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export const SelectionMiniToolbar: React.FC<SelectionMiniToolbarProps> = ({
  selectedObj,
  selectionBadgeSuffix,
  pos,
  isSelectedTrackerLinked,
  canCenterSelected,
  onDerive,
  onCenter,
  onDuplicate,
  onDelete,
}) => {
  const { t } = useI18n();

  return (
    <div
      className="absolute z-20 pointer-events-auto"
      style={{
        left: pos.left,
        top: pos.top,
        transform: pos.placeBelow
          ? "translate(-50%, 0%)"
          : "translate(-50%, -100%)",
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white/95 border border-ms-line shadow-ms-2 backdrop-blur-md text-[11.5px] whitespace-nowrap">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary text-white max-w-[170px] font-bold">
          <span className="truncate">
            {selectedObj.name}
            {selectionBadgeSuffix ? ` · ${selectionBadgeSuffix}` : ""}
          </span>
        </span>

        {isSelectedTrackerLinked && (
          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-primary-50 border border-primary-ring text-primary-700 text-[10.5px] font-semibold">
            <Zap className="w-2.5 h-2.5 text-primary-600" />
            {t("stageCanvasLinkedBadge")}
          </span>
        )}

        {selectedObj.type === "math_tex" && (
          <button
            type="button"
            onClick={() => onDerive(selectedObj.id)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold bg-primary-50 hover:bg-primary text-primary-700 hover:text-white border border-primary-ring transition-all"
            title={t("outlinerDeriveTooltip")}
          >
            <Sparkles className="w-3 h-3" />
            {t("stageCanvasDerive")}
          </button>
        )}

        {canCenterSelected && (
          <button
            type="button"
            onClick={onCenter}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-ms-muted hover:text-primary-600 hover:bg-primary-25 transition-colors font-medium"
            title={`${t("stageCanvasCenter")} (0, 0)`}
          >
            <Crosshair className="w-3 h-3" />
            <span className="hidden sm:inline">{t("stageCanvasCenter")}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onDuplicate}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-ms-muted hover:text-ms-ink hover:bg-ms-sunken transition-colors font-medium"
          title={t("outlinerDuplicateTooltip")}
        >
          <Copy className="w-3 h-3" />
          <span className="hidden sm:inline">{t("stageCanvasDuplicate")}</span>
        </button>

        <button
          type="button"
          onClick={onDelete}
          className="inline-flex items-center justify-center w-6 h-6 rounded-full text-ms-muted hover:text-rose2-700 hover:bg-rose2-50 transition-colors"
          title={t("outlinerDeleteTooltip")}
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};
