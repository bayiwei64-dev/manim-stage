import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getFrameBounds, type SceneObject } from "../../core";
import { useI18n } from "../../i18n";
import {
  pauseUndo,
  resumeUndo,
  useSceneStore,
} from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import {
  isDirectlyPositionable,
  isDynamicCurveDot,
  isDynamicTangentLine,
  isNonVisualObject,
  resolveSceneBounds,
  round2,
} from "./stageGeometry";
import {
  buildKatexCache,
  computeHiddenMorphIds,
} from "./schematic/morphVisibility";
import {
  DragHudChip,
  KatexOverlayLayer,
  SelectionMiniToolbar,
  SvgSelectionAndGuides,
} from "./schematic/OverlayLayers";
import {
  computeDragHudPos,
  computeFittedStage,
  computeSelectionDomRect,
  computeToolbarPos,
} from "./schematic/positioning";
import { ShapeLayer, WorldGrid } from "./schematic/ShapeLayer";
import type { SchematicOverlayProps } from "./schematic/types";
import { useSchematicDrag } from "./schematic/useSchematicDrag";

export type { SchematicOverlayProps } from "./schematic/types";

export const SchematicOverlay: React.FC<SchematicOverlayProps> = ({
  document,
  selectedObjectId,
  onSelectObject,
  overlayMode = false,
  interactive,
  compact = false,
  fillContainer = false,
  visibleObjectIds,
  selectionBadgeSuffix,
  errorObjectId,
  onSelectionRect,
  onDragStateChange,
  onSelectBackground,
}) => {
  const { lang, t } = useI18n();
  const isInteractive = useMemo(() => {
    if (overlayMode || compact) return false;
    return interactive ?? true;
  }, [overlayMode, compact, interactive]);

  const updateObjectPlacement = useSceneStore((s) => s.updateObjectPlacement);
  const updateObjectProp = useSceneStore((s) => s.updateObjectProp);
  const duplicateObject = useSceneStore((s) => s.duplicateObject);
  const deleteObject = useSceneStore((s) => s.deleteObject);
  const selection = useWorkbenchStore((s) => s.selection);
  const openDeriveWizard = useWorkbenchStore((s) => s.openDeriveWizard);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const { width: frameW, height: frameH, halfW, halfH } = getFrameBounds(
    document.settings.aspectRatio
  );

  const outerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [outerSize, setOuterSize] = useState<{ w: number; h: number }>({
    w: 0,
    h: 0,
  });
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  // Measure outer container so SVG and HTML KaTeX overlay share exact pixel dimensions
  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setOuterSize((prev) =>
        Math.abs(prev.w - rect.width) > 0.5 ||
        Math.abs(prev.h - rect.height) > 0.5
          ? { w: rect.width, h: rect.height }
          : prev
      );
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fittedStage = useMemo(
    () => computeFittedStage(outerSize.w, outerSize.h, frameW, frameH),
    [outerSize.w, outerSize.h, frameW, frameH]
  );

  const byId = useMemo(
    () => new Map<string, SceneObject>(document.objects.map((o) => [o.id, o])),
    [document.objects]
  );
  const visibleIdSet = useMemo(
    () => (visibleObjectIds ? new Set(visibleObjectIds) : null),
    [visibleObjectIds]
  );
  const hiddenMorphIds = useMemo(
    () =>
      computeHiddenMorphIds(
        document,
        byId,
        selectedObjectId,
        selection,
        compact,
        overlayMode
      ),
    [document, byId, selectedObjectId, selection, compact, overlayMode]
  );
  const boundsMap = useMemo(
    () => resolveSceneBounds(document.objects, halfW, halfH),
    [document.objects, halfW, halfH]
  );
  const katexCache = useMemo(
    () => buildKatexCache(document.objects, overlayMode),
    [document.objects, overlayMode]
  );

  const clientToWorld = useCallback(
    (clientX: number, clientY: number): [number, number] | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const ctm = svg.getScreenCTM();
      if (ctm) {
        const pt = svg.createSVGPoint();
        pt.x = clientX;
        pt.y = clientY;
        const svgPt = pt.matrixTransform(ctm.inverse());
        return [svgPt.x, -svgPt.y];
      }
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const nx = (clientX - rect.left) / rect.width;
      const ny = (clientY - rect.top) / rect.height;
      return [-halfW + nx * frameW, halfH - ny * frameH];
    },
    [frameW, frameH, halfW, halfH]
  );

  const worldToPercent = useCallback(
    (wx: number, wy: number): { left: string; top: string } => ({
      left: `${((wx + halfW) / frameW) * 100}%`,
      top: `${((halfH - wy) / frameH) * 100}%`,
    }),
    [frameW, frameH, halfW, halfH]
  );

  const { dragHud, startDrag } = useSchematicDrag({
    isInteractive,
    objects: document.objects,
    byId,
    boundsMap,
    hiddenMorphIds,
    halfW,
    halfH,
    lang,
    clientToWorld,
    onSelectObject,
    onDragStateChange,
    updateObjectPlacement,
    updateObjectProp,
  });

  const xTicks = useMemo(() => {
    const arr: number[] = [];
    for (let x = -Math.floor(halfW); x <= Math.floor(halfW); x++) arr.push(x);
    return arr;
  }, [halfW]);
  const yTicks = useMemo(() => {
    const arr: number[] = [];
    for (let y = -Math.floor(halfH); y <= Math.floor(halfH); y++) arr.push(y);
    return arr;
  }, [halfH]);

  const selectedObjRaw = selectedObjectId
    ? byId.get(selectedObjectId) ?? null
    : null;
  const selectedObj =
    selectedObjRaw && !isNonVisualObject(selectedObjRaw) ? selectedObjRaw : null;
  const selectedBounds = selectedObj
    ? boundsMap.get(selectedObj.id) ?? null
    : null;

  // Report viewport DOMRect of selected object (or errorObjectId fallback) for FloatingCard anchor
  const anchorTargetId = selectedObj?.id ?? errorObjectId ?? null;
  const anchorTargetBounds = anchorTargetId
    ? boundsMap.get(anchorTargetId) ?? null
    : null;

  useEffect(() => {
    if (!onSelectionRect) return;
    const svg = svgRef.current;
    if (!svg || !anchorTargetBounds || !anchorTargetId) {
      onSelectionRect(null);
      return;
    }
    const rafId = window.requestAnimationFrame(() => {
      onSelectionRect(
        computeSelectionDomRect(
          svg.getBoundingClientRect(),
          anchorTargetBounds,
          halfW,
          halfH,
          frameW,
          frameH
        )
      );
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [
    onSelectionRect,
    anchorTargetId,
    anchorTargetBounds,
    halfW,
    halfH,
    frameW,
    frameH,
    outerSize.w,
    outerSize.h,
  ]);

  const isSelectedTrackerLinked =
    selectedObj !== null &&
    (isDynamicCurveDot(selectedObj) ||
      isDynamicTangentLine(selectedObj) ||
      (selectedObj.type === "area" && Boolean(selectedObj.props.trackerId)));

  const canCenterSelected =
    selectedObj !== null &&
    (isDirectlyPositionable(selectedObj) ||
      selectedObj.type === "arrow" ||
      (selectedObj.type === "line" && !isDynamicTangentLine(selectedObj)));

  const handleCenterSelected = () => {
    if (!selectedObj) return;
    if (selectedObj.type === "arrow" || selectedObj.type === "line") {
      const [x1, y1] = selectedObj.props.start;
      const [x2, y2] = selectedObj.props.end;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      pauseUndo();
      updateObjectProp(selectedObj.id, "start", [
        round2(x1 - mx),
        round2(y1 - my),
      ]);
      updateObjectProp(selectedObj.id, "end", [
        round2(x2 - mx),
        round2(y2 - my),
      ]);
      resumeUndo();
    } else if (selectedObj.type === "dot" && selectedObj.props.axesId) {
      updateObjectProp(selectedObj.id, "dataCoords", [0, 0]);
    } else {
      updateObjectPlacement(selectedObj.id, { mode: "coordinates", x: 0, y: 0 });
    }
    showToast(
      lang === "en"
        ? `Centered "${selectedObj.name}" at (0, 0)`
        : `已将「${selectedObj.name}」居中至 (0, 0)`,
      "info"
    );
  };

  const handleDuplicateSelected = () => {
    if (!selectedObj) return;
    const newId = duplicateObject(selectedObj.id, lang);
    if (newId) {
      onSelectObject?.(newId);
      showToast(t("toastDuplicatedObject"), "success");
    }
  };

  const handleDeleteSelected = () => {
    if (!selectedObj) return;
    const name = selectedObj.name;
    deleteObject(selectedObj.id);
    showToast(t("toastDeletedUndo", { name }), "info", {
      label: t("toastUndoAction"),
      onClick: () => {
        useSceneStore.temporal.getState().undo();
      },
    });
  };

  const offsetLeft = Math.max(0, (outerSize.w - fittedStage.w) / 2);
  const offsetTop = Math.max(0, (outerSize.h - fittedStage.h) / 2);

  const toolbarPos = useMemo(
    () =>
      isInteractive && selectedObj && selectedBounds && !dragHud
        ? computeToolbarPos({
            selectedBounds,
            outerW: outerSize.w,
            outerH: outerSize.h,
            fittedW: fittedStage.w,
            fittedH: fittedStage.h,
            offsetLeft,
            offsetTop,
            halfW,
            halfH,
            frameW,
            frameH,
          })
        : null,
    [
      isInteractive,
      selectedObj,
      selectedBounds,
      dragHud,
      outerSize.w,
      outerSize.h,
      fittedStage.w,
      fittedStage.h,
      offsetLeft,
      offsetTop,
      halfW,
      halfH,
      frameW,
      frameH,
    ]
  );

  const dragHudPos = useMemo(
    () =>
      isInteractive && dragHud
        ? computeDragHudPos({
            dragHud,
            outerW: outerSize.w,
            outerH: outerSize.h,
            fittedW: fittedStage.w,
            fittedH: fittedStage.h,
            offsetLeft,
            offsetTop,
            halfW,
            halfH,
            frameW,
            frameH,
          })
        : null,
    [
      isInteractive,
      dragHud,
      outerSize.w,
      outerSize.h,
      fittedStage.w,
      fittedStage.h,
      offsetLeft,
      offsetTop,
      halfW,
      halfH,
      frameW,
      frameH,
    ]
  );

  const bg = overlayMode ? "transparent" : document.settings.backgroundColor;
  const stageStyle: React.CSSProperties =
    fillContainer || fittedStage.w <= 0 || fittedStage.h <= 0
      ? { width: "100%", height: "100%", backgroundColor: bg }
      : {
          width: `${fittedStage.w}px`,
          height: `${fittedStage.h}px`,
          backgroundColor: bg,
        };

  return (
    <div
      ref={outerRef}
      className={`relative w-full h-full flex items-center justify-center overflow-hidden select-none ${
        overlayMode ? "pointer-events-none" : ""
      }`}
    >
      <div
        className={`relative overflow-hidden ${
          fillContainer
            ? "w-full h-full"
            : !overlayMode && !compact
              ? "rounded-ms-xl border border-white/10 shadow-stage"
              : !overlayMode && compact
                ? "rounded-lg"
                : ""
        }`}
        style={stageStyle}
      >
        {/* Layer 1: Exact Manim World-Space SVG Canvas */}
        <svg
          ref={svgRef}
          viewBox={`${-halfW} ${-halfH} ${frameW} ${frameH}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={lang === "en" ? "Manim stage canvas" : "Manim 舞台画布"}
          className={`w-full h-full block ${
            overlayMode ? "pointer-events-none" : ""
          }`}
          onPointerDown={(e) => {
            if (!isInteractive) return;
            if (e.target === svgRef.current) {
              onSelectBackground?.();
            }
          }}
        >
          <WorldGrid
            xTicks={xTicks}
            yTicks={yTicks}
            halfW={halfW}
            halfH={halfH}
            overlayMode={overlayMode}
            compact={compact}
          />
          <ShapeLayer
            objects={document.objects}
            byId={byId}
            boundsMap={boundsMap}
            hiddenMorphIds={hiddenMorphIds}
            visibleIdSet={visibleIdSet}
            selectedObjectId={selectedObjectId}
            hoveredId={hoveredId}
            dragHud={dragHud}
            isInteractive={isInteractive}
            overlayMode={overlayMode}
            compact={compact}
            setHoveredId={setHoveredId}
            onSelectObject={onSelectObject}
            startDrag={startDrag}
          />
          <SvgSelectionAndGuides
            compact={compact}
            overlayMode={overlayMode}
            selectedObj={selectedObj}
            selectedBounds={selectedBounds}
            errorObjectId={errorObjectId}
            boundsMap={boundsMap}
            dragHud={dragHud}
            halfW={halfW}
            halfH={halfH}
          />
        </svg>

        {/* Layer 2: Synchronized Pointer-Transparent Real KaTeX Math Layer */}
        {!overlayMode && (
          <KatexOverlayLayer
            objects={document.objects}
            byId={byId}
            boundsMap={boundsMap}
            hiddenMorphIds={hiddenMorphIds}
            visibleIdSet={visibleIdSet}
            katexCache={katexCache}
            fittedStage={fittedStage}
            compact={compact}
            worldToPercent={worldToPercent}
          />
        )}
      </div>

      {/* Layer 3: Live Drag World-Coordinate HUD Chip */}
      {isInteractive && dragHud && dragHudPos && (
        <DragHudChip dragHud={dragHud} pos={dragHudPos} />
      )}

      {/* Layer 4: Selection Pill + Quick-Action Mini Toolbar */}
      {toolbarPos && selectedObj && (
        <SelectionMiniToolbar
          selectedObj={selectedObj}
          selectionBadgeSuffix={selectionBadgeSuffix}
          pos={toolbarPos}
          isSelectedTrackerLinked={isSelectedTrackerLinked}
          canCenterSelected={canCenterSelected}
          onDerive={openDeriveWizard}
          onCenter={handleCenterSelected}
          onDuplicate={handleDuplicateSelected}
          onDelete={handleDeleteSelected}
        />
      )}
    </div>
  );
};
