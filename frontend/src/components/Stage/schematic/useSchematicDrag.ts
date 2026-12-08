import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PlacementSpec, SceneObject } from "../../../core";
import type { Language } from "../../../i18n";
import { pauseUndo, resumeUndo } from "../../../store/useSceneStore";
import {
  clamp,
  computeSnapPosition,
  isNonVisualObject,
  round2,
  worldToAxesData,
  type WorldBounds,
} from "../stageGeometry";
import type { DragHudState, DragKind, DragSession } from "./types";

interface UseSchematicDragParams {
  isInteractive: boolean;
  objects: SceneObject[];
  byId: Map<string, SceneObject>;
  boundsMap: Map<string, WorldBounds>;
  hiddenMorphIds: Set<string>;
  halfW: number;
  halfH: number;
  lang: Language;
  clientToWorld: (clientX: number, clientY: number) => [number, number] | null;
  onSelectObject?: (objectId: string) => void;
  onDragStateChange?: (dragging: boolean) => void;
  updateObjectPlacement: (objectId: string, placement: PlacementSpec) => void;
  updateObjectProp: (objectId: string, propKey: string, value: unknown) => void;
}

export function useSchematicDrag({
  isInteractive,
  objects,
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
}: UseSchematicDragParams): {
  dragHud: DragHudState | null;
  startDrag: (e: React.PointerEvent, kind: DragKind, obj: SceneObject) => void;
} {
  const [dragHud, setDragHud] = useState<DragHudState | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const otherCentersRef = useRef<
    Array<{ id: string; name: string; x: number; y: number }>
  >([]);

  const finishDrag = useCallback(() => {
    if (!dragRef.current) return;
    const wasMoved = dragRef.current.moved;
    dragRef.current = null;
    setDragHud(null);
    resumeUndo();
    if (wasMoved) {
      onDragStateChange?.(false);
    }
  }, [onDragStateChange]);

  useEffect(() => {
    return () => {
      if (dragRef.current) {
        dragRef.current = null;
        resumeUndo();
      }
    };
  }, []);

  const startDrag = useCallback(
    (e: React.PointerEvent, kind: DragKind, obj: SceneObject) => {
      if (!isInteractive || e.button !== 0 || isNonVisualObject(obj)) return;
      e.stopPropagation();
      e.preventDefault();
      onSelectObject?.(obj.id);

      const worldPt = clientToWorld(e.clientX, e.clientY);
      if (!worldPt) return;

      const b = boundsMap.get(obj.id) ?? { x: 0, y: 0, w: 1, h: 1 };

      // Snapshot other visible objects' centers for magnetic alignment snapping
      const others: Array<{ id: string; name: string; x: number; y: number }> = [];
      for (const other of objects) {
        if (
          other.id === obj.id ||
          hiddenMorphIds.has(other.id) ||
          isNonVisualObject(other)
        ) {
          continue;
        }
        const ob = boundsMap.get(other.id);
        if (ob) {
          others.push({ id: other.id, name: other.name, x: ob.x, y: ob.y });
        }
      }
      otherCentersRef.current = others;

      let axesObj: Extract<SceneObject, { type: "axes" }> | undefined;
      let axesBounds: WorldBounds | undefined;
      if (kind === "move-dot-axes" && obj.type === "dot" && obj.props.axesId) {
        const candidate = byId.get(obj.props.axesId);
        if (candidate && candidate.type === "axes") {
          axesObj = candidate;
          axesBounds = boundsMap.get(candidate.id);
        }
      }

      pauseUndo();
      dragRef.current = {
        kind,
        objectId: obj.id,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startWorldX: worldPt[0],
        startWorldY: worldPt[1],
        origCenterX: b.x,
        origCenterY: b.y,
        origStart:
          obj.type === "arrow" || obj.type === "line"
            ? [obj.props.start[0], obj.props.start[1]]
            : undefined,
        origEnd:
          obj.type === "arrow" || obj.type === "line"
            ? [obj.props.end[0], obj.props.end[1]]
            : undefined,
        origPlacementMode: obj.placement?.mode,
        axesObj,
        axesBounds,
        moved: false,
      };
    },
    [
      isInteractive,
      onSelectObject,
      clientToWorld,
      boundsMap,
      objects,
      byId,
      hiddenMorphIds,
    ]
  );

  // Global pointermove / pointerup listeners for 60fps direct manipulation
  useEffect(() => {
    if (!isInteractive) return;

    const handlePointerMove = (e: PointerEvent) => {
      const session = dragRef.current;
      if (!session) return;

      const distPx = Math.hypot(
        e.clientX - session.startClientX,
        e.clientY - session.startClientY
      );
      if (!session.moved && distPx < 3) return;
      if (!session.moved) {
        session.moved = true;
        onDragStateChange?.(true);
      }

      const worldPt = clientToWorld(e.clientX, e.clientY);
      if (!worldPt) return;
      const [wx, wy] = worldPt;
      const disableSnap = e.altKey;

      if (session.kind === "move-placement") {
        const rawX = clamp(
          session.origCenterX + (wx - session.startWorldX),
          -halfW - 0.5,
          halfW + 0.5
        );
        const rawY = clamp(
          session.origCenterY + (wy - session.startWorldY),
          -halfH - 0.5,
          halfH + 0.5
        );
        const snap = computeSnapPosition(
          rawX,
          rawY,
          otherCentersRef.current,
          disableSnap
        );
        updateObjectPlacement(session.objectId, {
          mode: "coordinates",
          x: snap.x,
          y: snap.y,
        });
        const converted =
          session.origPlacementMode === "edge" ||
          session.origPlacementMode === "next_to";
        setDragHud({
          worldX: snap.x,
          worldY: snap.y,
          primaryText: `(${snap.x.toFixed(2)}, ${snap.y.toFixed(2)})`,
          convertedHint: converted,
          altPressed: disableSnap,
          guides: snap.guides,
        });
      } else if (
        session.kind === "move-dot-axes" &&
        session.axesObj &&
        session.axesBounds
      ) {
        const rawWorldX = session.origCenterX + (wx - session.startWorldX);
        const rawWorldY = session.origCenterY + (wy - session.startWorldY);
        const [rawDx, rawDy] = worldToAxesData(
          session.axesObj,
          session.axesBounds,
          rawWorldX,
          rawWorldY
        );
        const [xMin, xMax] = session.axesObj.props.xRange;
        const [yMin, yMax] = session.axesObj.props.yRange;
        let dx = clamp(rawDx, xMin, xMax);
        let dy = clamp(rawDy, yMin, yMax);
        if (!disableSnap) {
          const snapX = Math.round(dx * 4) / 4;
          const snapY = Math.round(dy * 4) / 4;
          if (Math.abs(dx - snapX) <= 0.12) dx = snapX;
          if (Math.abs(dy - snapY) <= 0.12) dy = snapY;
        }
        dx = round2(dx);
        dy = round2(dy);
        updateObjectProp(session.objectId, "dataCoords", [dx, dy]);
        setDragHud({
          worldX: clamp(rawWorldX, -halfW, halfW),
          worldY: clamp(rawWorldY, -halfH, halfH),
          primaryText: `c2p(${dx.toFixed(2)}, ${dy.toFixed(2)})`,
          subText: lang === "en" ? "Axes point" : "坐标系数据点",
          altPressed: disableSnap,
          guides: [],
        });
      } else if (
        session.kind === "move-segment-body" &&
        session.origStart &&
        session.origEnd
      ) {
        const rawMidX = session.origCenterX + (wx - session.startWorldX);
        const rawMidY = session.origCenterY + (wy - session.startWorldY);
        const snap = computeSnapPosition(
          rawMidX,
          rawMidY,
          otherCentersRef.current,
          disableSnap
        );
        const deltaX = snap.x - session.origCenterX;
        const deltaY = snap.y - session.origCenterY;
        const nextStart: [number, number] = [
          round2(session.origStart[0] + deltaX),
          round2(session.origStart[1] + deltaY),
        ];
        const nextEnd: [number, number] = [
          round2(session.origEnd[0] + deltaX),
          round2(session.origEnd[1] + deltaY),
        ];
        updateObjectProp(session.objectId, "start", nextStart);
        updateObjectProp(session.objectId, "end", nextEnd);
        setDragHud({
          worldX: snap.x,
          worldY: snap.y,
          primaryText: `${lang === "en" ? "Center" : "中心"} (${snap.x.toFixed(2)}, ${snap.y.toFixed(2)})`,
          altPressed: disableSnap,
          guides: snap.guides,
        });
      } else if (
        session.kind === "handle-start" ||
        session.kind === "handle-end"
      ) {
        const clampedX = clamp(wx, -halfW, halfW);
        const clampedY = clamp(wy, -halfH, halfH);
        const snap = computeSnapPosition(
          clampedX,
          clampedY,
          otherCentersRef.current,
          disableSnap
        );
        const propKey = session.kind === "handle-start" ? "start" : "end";
        const label =
          propKey === "start"
            ? lang === "en"
              ? "Start"
              : "起点"
            : lang === "en"
              ? "End"
              : "终点";
        updateObjectProp(session.objectId, propKey, [snap.x, snap.y]);
        setDragHud({
          worldX: snap.x,
          worldY: snap.y,
          primaryText: `${label} (${snap.x.toFixed(2)}, ${snap.y.toFixed(2)})`,
          altPressed: disableSnap,
          guides: snap.guides,
        });
      } else if (session.kind === "handle-radius") {
        let nextR = Math.hypot(wx - session.origCenterX, wy - session.origCenterY);
        if (!disableSnap) {
          const snappedR = Math.round(nextR * 4) / 4;
          if (Math.abs(nextR - snappedR) <= 0.1) nextR = snappedR;
        }
        nextR = clamp(round2(nextR), 0.15, 6.0);
        updateObjectProp(session.objectId, "radius", nextR);
        setDragHud({
          worldX: session.origCenterX + nextR,
          worldY: session.origCenterY,
          primaryText: `r = ${nextR.toFixed(2)}`,
          subText: lang === "en" ? "Radius" : "拖拽调整半径",
          altPressed: disableSnap,
          guides: [],
        });
      } else if (session.kind === "handle-rect-size") {
        let nextW = Math.abs(wx - session.origCenterX) * 2;
        let nextH = Math.abs(wy - session.origCenterY) * 2;
        if (!disableSnap) {
          const snapW = Math.round(nextW * 4) / 4;
          const snapH = Math.round(nextH * 4) / 4;
          if (Math.abs(nextW - snapW) <= 0.12) nextW = snapW;
          if (Math.abs(nextH - snapH) <= 0.12) nextH = snapH;
        }
        nextW = clamp(round2(nextW), 0.3, 12.0);
        nextH = clamp(round2(nextH), 0.3, 7.5);
        updateObjectProp(session.objectId, "width", nextW);
        updateObjectProp(session.objectId, "height", nextH);
        setDragHud({
          worldX: session.origCenterX + nextW / 2,
          worldY: session.origCenterY - nextH / 2,
          primaryText: `${nextW.toFixed(2)} × ${nextH.toFixed(2)}`,
          subText: lang === "en" ? "W × H" : "宽 × 高",
          altPressed: disableSnap,
          guides: [],
        });
      }
    };

    const handlePointerUp = () => {
      finishDrag();
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [
    isInteractive,
    clientToWorld,
    halfW,
    halfH,
    updateObjectPlacement,
    updateObjectProp,
    finishDrag,
    onDragStateChange,
    lang,
  ]);

  return { dragHud, startDrag };
}
