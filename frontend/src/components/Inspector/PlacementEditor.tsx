import React from "react";
import { Compass, Grid3x3, Link2, RotateCcw } from "lucide-react";
import {
  getFrameBounds,
  type AspectRatio,
  type Direction2D,
  type Edge2D,
  type PlacementSpec,
  type SceneObject,
} from "../../core";
import { useI18n, type MessageKey } from "../../i18n";

export interface PlacementEditorProps {
  placement: PlacementSpec | undefined;
  currentObjectId: string;
  allObjects: SceneObject[];
  aspectRatio?: AspectRatio;
  onChange: (next: PlacementSpec) => void;
}

const EDGE_GRID: Array<Array<{ key: Edge2D | "CENTER"; labelKey: MessageKey }>> = [
  [
    { key: "UL", labelKey: "edgeUL" },
    { key: "UP", labelKey: "edgeUP" },
    { key: "UR", labelKey: "edgeUR" },
  ],
  [
    { key: "LEFT", labelKey: "edgeLEFT" },
    { key: "CENTER", labelKey: "edgeCENTER" },
    { key: "RIGHT", labelKey: "edgeRIGHT" },
  ],
  [
    { key: "DL", labelKey: "edgeDL" },
    { key: "DOWN", labelKey: "edgeDOWN" },
    { key: "DR", labelKey: "edgeDR" },
  ],
];

const DIRECTIONS: Array<{ value: Direction2D; labelKey: MessageKey }> = [
  { value: "UP", labelKey: "dirUp" },
  { value: "DOWN", labelKey: "dirDown" },
  { value: "LEFT", labelKey: "dirLeft" },
  { value: "RIGHT", labelKey: "dirRight" },
];

export const PlacementEditor: React.FC<PlacementEditorProps> = ({
  placement,
  currentObjectId,
  allObjects,
  aspectRatio = "16:9",
  onChange,
}) => {
  const { t } = useI18n();
  const bounds = getFrameBounds(aspectRatio);
  const maxSliderX = Number(Math.max(1.5, bounds.halfW - 0.25).toFixed(2));
  const maxSliderY = Number(Math.max(1.5, bounds.halfH - 0.25).toFixed(2));

  const current: PlacementSpec = placement ?? {
    mode: "coordinates",
    x: 0,
    y: 0,
  };

  const otherObjects = allObjects.filter(
    (o) => o.id !== currentObjectId && o.type !== "value_tracker"
  );

  const switchMode = (mode: PlacementSpec["mode"]) => {
    if (mode === current.mode) return;
    if (mode === "coordinates") {
      onChange({ mode: "coordinates", x: 0, y: 0 });
    } else if (mode === "edge") {
      onChange({ mode: "edge", edge: "UP", buff: 0.5 });
    } else {
      const firstTarget = otherObjects[0]?.id ?? "";
      onChange({
        mode: "next_to",
        targetId: firstTarget,
        direction: "DOWN",
        buff: 0.5,
      });
    }
  };

  return (
    <div className="space-y-3 rounded-ms-md bg-ms-surface-2 border-[1.5px] border-ms-line p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-ms-ink">
          {t("placementTitle")}
        </span>
        {current.mode === "coordinates" && (current.x !== 0 || current.y !== 0) && (
          <button
            type="button"
            onClick={() => onChange({ mode: "coordinates", x: 0, y: 0 })}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-ms-muted hover:text-primary-600 transition-colors"
            title="(0, 0)"
          >
            <RotateCcw className="w-3 h-3" />
            {t("placementCenterReset")}
          </button>
        )}
      </div>

      {/* 3-mode Tabs */}
      <div className="grid grid-cols-3 gap-1 p-0.5 rounded-ms-sm bg-ms-sunken border border-ms-line">
        <button
          type="button"
          onClick={() => switchMode("coordinates")}
          className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
            current.mode === "coordinates"
              ? "bg-ms-surface text-primary-600 shadow-sm border border-primary-ring/60"
              : "text-ms-muted hover:text-ms-ink border border-transparent"
          }`}
        >
          <Compass className="w-3 h-3 shrink-0" />
          <span className="truncate">{t("placementCoordsTab")}</span>
        </button>
        <button
          type="button"
          onClick={() => switchMode("edge")}
          className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
            current.mode === "edge"
              ? "bg-ms-surface text-primary-600 shadow-sm border border-primary-ring/60"
              : "text-ms-muted hover:text-ms-ink border border-transparent"
          }`}
        >
          <Grid3x3 className="w-3 h-3 shrink-0" />
          <span className="truncate">{t("placementEdgeTab")}</span>
        </button>
        <button
          type="button"
          onClick={() => switchMode("next_to")}
          className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
            current.mode === "next_to"
              ? "bg-ms-surface text-primary-600 shadow-sm border border-primary-ring/60"
              : "text-ms-muted hover:text-ms-ink border border-transparent"
          }`}
        >
          <Link2 className="w-3 h-3 shrink-0" />
          <span className="truncate">{t("placementNextToTab")}</span>
        </button>
      </div>

      {/* Mode 1: Free Coordinates (x, y) */}
      {current.mode === "coordinates" && (
        <div className="space-y-2.5">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-ms-muted font-medium">{t("placementXLabel")}</span>
              <span className="font-mono font-semibold tabular-nums text-primary-600">
                {current.x.toFixed(1)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={-maxSliderX}
                max={maxSliderX}
                step={0.1}
                value={current.x}
                onChange={(e) =>
                  onChange({
                    mode: "coordinates",
                    x: Number(e.target.value),
                    y: current.y,
                  })
                }
                className="flex-1 ms-slider"
              />
              <input
                type="number"
                step={0.1}
                value={current.x}
                onChange={(e) =>
                  onChange({
                    mode: "coordinates",
                    x: Number(e.target.value) || 0,
                    y: current.y,
                  })
                }
                className="w-14 text-right rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line px-1.5 py-0.5 text-xs font-mono tabular-nums text-ms-ink outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-ms-muted font-medium">{t("placementYLabel")}</span>
              <span className="font-mono font-semibold tabular-nums text-primary-600">
                {current.y.toFixed(1)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={-maxSliderY}
                max={maxSliderY}
                step={0.1}
                value={current.y}
                onChange={(e) =>
                  onChange({
                    mode: "coordinates",
                    x: current.x,
                    y: Number(e.target.value),
                  })
                }
                className="flex-1 ms-slider"
              />
              <input
                type="number"
                step={0.1}
                value={current.y}
                onChange={(e) =>
                  onChange({
                    mode: "coordinates",
                    x: current.x,
                    y: Number(e.target.value) || 0,
                  })
                }
                className="w-14 text-right rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line px-1.5 py-0.5 text-xs font-mono tabular-nums text-ms-ink outline-none focus:border-primary"
              />
            </div>
          </div>
          <p className="text-[11px] text-ms-faint">
            {t("placementBoundsHint", {
              aspect: aspectRatio,
              halfW: bounds.halfW.toFixed(2),
              halfH: bounds.halfH.toFixed(1),
            })}
          </p>
        </div>
      )}

      {/* Mode 2: 3x3 Edge Alignment */}
      {current.mode === "edge" && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-1.5">
            {EDGE_GRID.flat().map((cell) => {
              const isCenter = cell.key === "CENTER";
              const isActive = !isCenter && current.edge === cell.key;
              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => {
                    if (isCenter) {
                      onChange({ mode: "coordinates", x: 0, y: 0 });
                    } else {
                      onChange({
                        mode: "edge",
                        edge: cell.key as Edge2D,
                        buff: current.buff,
                      });
                    }
                  }}
                  className={`py-1.5 rounded-ms-sm text-[11px] font-semibold border transition-colors ${
                    isActive
                      ? "bg-primary-50 border-primary text-primary-700 shadow-sm"
                      : isCenter
                      ? "bg-ms-sunken border-dashed border-ms-line-strong text-ms-muted hover:text-ms-ink"
                      : "bg-ms-surface border-ms-line text-ms-ink hover:bg-primary-25 hover:border-primary-ring"
                  }`}
                >
                  {t(cell.labelKey)}
                </button>
              );
            })}
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-ms-muted font-medium">{t("placementBuffLabel")}</span>
              <span className="font-mono font-semibold tabular-nums text-primary-600">
                {current.buff.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={2.0}
              step={0.05}
              value={current.buff}
              onChange={(e) =>
                onChange({
                  mode: "edge",
                  edge: current.edge,
                  buff: Number(e.target.value),
                })
              }
              className="w-full ms-slider"
            />
          </div>
        </div>
      )}

      {/* Mode 3: Relative Positioning (next_to) */}
      {current.mode === "next_to" && (
        <div className="space-y-2.5">
          <div className="space-y-1">
            <label className="text-[11.5px] font-medium text-ms-muted block">
              {t("placementRefTargetLabel")}
            </label>
            <select
              value={current.targetId}
              onChange={(e) =>
                onChange({
                  mode: "next_to",
                  targetId: e.target.value,
                  direction: current.direction,
                  buff: current.buff,
                })
              }
              className="w-full rounded-ms-sm bg-ms-sunken border-[1.5px] border-ms-line focus:border-primary focus:bg-ms-surface px-2.5 py-1.5 text-xs text-ms-ink outline-none"
            >
              <option value="" className="bg-white text-ms-muted">
                {t("placementRefTargetPlaceholder")}
              </option>
              {otherObjects.map((obj) => (
                <option key={obj.id} value={obj.id} className="bg-white text-ms-ink">
                  {obj.name} ({obj.varName})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11.5px] font-medium text-ms-muted block">
              {t("placementRefDirLabel")}
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {DIRECTIONS.map((dir) => (
                <button
                  key={dir.value}
                  type="button"
                  onClick={() =>
                    onChange({
                      mode: "next_to",
                      targetId: current.targetId,
                      direction: dir.value,
                      buff: current.buff,
                    })
                  }
                  className={`py-1.5 rounded-ms-sm text-[11px] font-semibold border transition-colors ${
                    current.direction === dir.value
                      ? "bg-primary-50 border-primary text-primary-700"
                      : "bg-ms-surface border-ms-line text-ms-ink hover:bg-primary-25"
                  }`}
                >
                  {t(dir.labelKey)}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-ms-muted font-medium">{t("placementSpacingLabel")}</span>
              <span className="font-mono font-semibold tabular-nums text-primary-600">
                {current.buff.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={2.5}
              step={0.05}
              value={current.buff}
              onChange={(e) =>
                onChange({
                  mode: "next_to",
                  targetId: current.targetId,
                  direction: current.direction,
                  buff: Number(e.target.value),
                })
              }
              className="w-full ms-slider"
            />
          </div>
        </div>
      )}
    </div>
  );
};
