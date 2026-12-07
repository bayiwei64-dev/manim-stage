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

interface PlacementEditorProps {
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
    <div className="space-y-3 rounded-xl bg-[#131C31]/75 border border-slate-400/15 p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-200">
          {t("placementTitle")}
        </span>
        {current.mode === "coordinates" && (current.x !== 0 || current.y !== 0) && (
          <button
            type="button"
            onClick={() => onChange({ mode: "coordinates", x: 0, y: 0 })}
            className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-sky-300 transition-colors"
            title="(0, 0)"
          >
            <RotateCcw className="w-3 h-3" />
            {t("placementCenterReset")}
          </button>
        )}
      </div>

      {/* 3-mode Tabs */}
      <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#0B1120] border border-slate-400/15">
        <button
          type="button"
          onClick={() => switchMode("coordinates")}
          className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-medium transition-colors ${
            current.mode === "coordinates"
              ? "bg-[#182235] text-sky-300 border border-sky-400/30"
              : "text-slate-400 hover:text-slate-200 border border-transparent"
          }`}
        >
          <Compass className="w-3 h-3" />
          {t("placementCoordsTab")}
        </button>
        <button
          type="button"
          onClick={() => switchMode("edge")}
          className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-medium transition-colors ${
            current.mode === "edge"
              ? "bg-[#182235] text-sky-300 border border-sky-400/30"
              : "text-slate-400 hover:text-slate-200 border border-transparent"
          }`}
        >
          <Grid3x3 className="w-3 h-3" />
          {t("placementEdgeTab")}
        </button>
        <button
          type="button"
          onClick={() => switchMode("next_to")}
          className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-medium transition-colors ${
            current.mode === "next_to"
              ? "bg-[#182235] text-sky-300 border border-sky-400/30"
              : "text-slate-400 hover:text-slate-200 border border-transparent"
          }`}
        >
          <Link2 className="w-3 h-3" />
          {t("placementNextToTab")}
        </button>
      </div>

      {/* Mode 1: Free Coordinates (x, y) */}
      {current.mode === "coordinates" && (
        <div className="space-y-2.5">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">{t("placementXLabel")}</span>
              <span className="font-mono text-sky-300">{current.x.toFixed(1)}</span>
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
                className="flex-1 studio-slider"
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
                className="w-14 text-right rounded-md bg-[#0B1120] border border-slate-400/20 px-1.5 py-0.5 text-xs font-mono text-slate-100 outline-none focus:border-sky-400"
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">{t("placementYLabel")}</span>
              <span className="font-mono text-sky-300">{current.y.toFixed(1)}</span>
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
                className="flex-1 studio-slider"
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
                className="w-14 text-right rounded-md bg-[#0B1120] border border-slate-400/20 px-1.5 py-0.5 text-xs font-mono text-slate-100 outline-none focus:border-sky-400"
              />
            </div>
          </div>
          <p className="text-[10px] text-slate-500">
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
                  className={`py-2 rounded-lg text-[11px] font-medium border transition-colors ${
                    isActive
                      ? "bg-sky-500/25 border-sky-400/60 text-sky-100 shadow-sm"
                      : isCenter
                      ? "bg-[#0B1120]/60 border-dashed border-slate-600/70 text-slate-400 hover:text-slate-200"
                      : "bg-[#0B1120] border-slate-400/15 text-slate-300 hover:bg-[#182235]"
                  }`}
                >
                  {t(cell.labelKey)}
                </button>
              );
            })}
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">{t("placementBuffLabel")}</span>
              <span className="font-mono text-sky-300">{current.buff.toFixed(2)}</span>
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
              className="w-full studio-slider"
            />
          </div>
        </div>
      )}

      {/* Mode 3: Relative Positioning (next_to) */}
      {current.mode === "next_to" && (
        <div className="space-y-2.5">
          <div className="space-y-1">
            <label className="text-[11px] text-slate-400 block">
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
              className="w-full rounded-lg bg-[#0B1120] border border-slate-400/20 focus:border-sky-400/60 px-2.5 py-1.5 text-xs text-slate-100 outline-none"
            >
              <option value="">{t("placementRefTargetPlaceholder")}</option>
              {otherObjects.map((obj) => (
                <option key={obj.id} value={obj.id} className="bg-[#131C31]">
                  {obj.name} ({obj.varName})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] text-slate-400 block">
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
                  className={`py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                    current.direction === dir.value
                      ? "bg-sky-500/20 border-sky-400/50 text-sky-200"
                      : "bg-[#0B1120] border-slate-400/15 text-slate-300 hover:bg-[#182235]"
                  }`}
                >
                  {t(dir.labelKey)}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">{t("placementSpacingLabel")}</span>
              <span className="font-mono text-sky-300">{current.buff.toFixed(2)}</span>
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
              className="w-full studio-slider"
            />
          </div>
        </div>
      )}
    </div>
  );
};
