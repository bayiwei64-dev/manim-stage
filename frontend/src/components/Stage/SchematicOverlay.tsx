import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import katex from "katex";
import { Copy, Crosshair, Sparkles, Trash2, Zap } from "lucide-react";
import {
  getFrameBounds,
  type SceneDocument,
  type SceneObject,
} from "../../core";
import { useI18n } from "../../i18n";
import {
  pauseUndo,
  resumeUndo,
  useSceneStore,
} from "../../store/useSceneStore";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";
import {
  buildBraceSvgPath,
  clamp,
  computeBraceGeometry,
  computeSnapPosition,
  getNumberLineRotationRad,
  isDirectlyPositionable,
  isDynamicCurveDot,
  isDynamicTangentLine,
  isNonVisualObject,
  resolveLineEndpoints,
  resolveSceneBounds,
  round2,
  sampleAreaSvgPath,
  sampleCurveSegments,
  worldToAxesData,
  type SnapGuide,
  type WorldBounds,
} from "./stageGeometry";

export interface SchematicOverlayProps {
  document: SceneDocument;
  selectedObjectId: string | null;
  onSelectObject?: (objectId: string) => void;
  /** When true, renders as translucent non-interactive overlay over rendered video */
  overlayMode?: boolean;
  /** Enables 60fps direct manipulation (dragging, handles, quick-action toolbar). */
  interactive?: boolean;
  /** Compact thumbnail mode (e.g. TemplateGalleryModal / SceneThumb cards) */
  compact?: boolean;
  /** Fill parent aspect-fitted bezel 100% without inner frame border */
  fillContainer?: boolean;
  /** Optional subset of visible object IDs (e.g. SceneThumb visibility after step N) */
  visibleObjectIds?: string[];
  /** Optional suffix appended to selected pill badge (e.g. "淡入" in Step 2) */
  selectionBadgeSuffix?: string | null;
  /** Optional faulty object ID highlighted with amber dashed outline + '!' badge (#error) */
  errorObjectId?: string | null;
  /** Reports viewport DOMRect of selected (or faulty) object for FloatingCard anchoring */
  onSelectionRect?: (rect: DOMRect | null) => void;
  /** Notifies parent when interactive drag starts/ends so FloatingCard freezes without jitter */
  onDragStateChange?: (dragging: boolean) => void;
  /** Optional callback when clicking empty canvas background */
  onSelectBackground?: () => void;
}

type DragKind =
  | "move-placement"
  | "move-dot-axes"
  | "move-segment-body"
  | "handle-start"
  | "handle-end"
  | "handle-radius"
  | "handle-rect-size";

interface DragSession {
  kind: DragKind;
  objectId: string;
  startClientX: number;
  startClientY: number;
  startWorldX: number;
  startWorldY: number;
  origCenterX: number;
  origCenterY: number;
  origStart?: [number, number];
  origEnd?: [number, number];
  origPlacementMode?: string;
  axesObj?: Extract<SceneObject, { type: "axes" }>;
  axesBounds?: WorldBounds;
  moved: boolean;
}

interface DragHudState {
  worldX: number;
  worldY: number;
  primaryText: string;
  subText?: string;
  convertedHint?: boolean;
  altPressed: boolean;
  guides: SnapGuide[];
}

function renderLatexSafe(
  latex: string,
  displayMode = true
): { ok: true; html: string } | { ok: false; raw: string } {
  const trimmed = latex.trim();
  if (!trimmed) return { ok: true, html: "" };
  try {
    const html = katex.renderToString(trimmed, {
      displayMode,
      throwOnError: true,
      strict: false,
    });
    return { ok: true, html };
  } catch {
    return { ok: false, raw: trimmed };
  }
}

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

  const frame = getFrameBounds(document.settings.aspectRatio);
  const { width: frameW, height: frameH, halfW, halfH } = frame;

  const outerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [outerSize, setOuterSize] = useState<{ w: number; h: number }>({
    w: 0,
    h: 0,
  });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [dragHud, setDragHud] = useState<DragHudState | null>(null);
  const dragRef = useRef<DragSession | null>(null);

  // Measure outer container so SVG and HTML KaTeX overlay share exact pixel dimensions
  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setOuterSize((prev) =>
        Math.abs(prev.w - rect.width) > 0.5 || Math.abs(prev.h - rect.height) > 0.5
          ? { w: rect.width, h: rect.height }
          : prev
      );
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fittedStage = useMemo(() => {
    const targetRatio = frameW / frameH;
    if (outerSize.w <= 0 || outerSize.h <= 0) {
      return { w: 0, h: 0, pxPerUnit: 56 };
    }
    const containerRatio = outerSize.w / outerSize.h;
    const w =
      containerRatio > targetRatio ? outerSize.h * targetRatio : outerSize.w;
    const h =
      containerRatio > targetRatio ? outerSize.h : outerSize.w / targetRatio;
    return {
      w,
      h,
      pxPerUnit: h / frameH,
    };
  }, [outerSize.w, outerSize.h, frameW, frameH]);

  const byId = useMemo(
    () => new Map<string, SceneObject>(document.objects.map((o) => [o.id, o])),
    [document.objects]
  );

  const visibleIdSet = useMemo(
    () => (visibleObjectIds ? new Set(visibleObjectIds) : null),
    [visibleObjectIds]
  );

  // Deduplicate overlapping TransformMatchingTex sibling formulas on static canvas:
  // within each morph chain, show only the actively selected member (or the chain's
  // initial source formula when none in the chain is selected) at 100% opacity.
  const hiddenMorphIds = useMemo(() => {
    const hidden = new Set<string>();
    const adj = new Map<string, Set<string>>();
    const hasIncoming = new Set<string>();

    for (const step of document.timeline) {
      if (step.kind !== "play") continue;
      for (const act of step.actions) {
        if (act.type !== "transform_matching_tex") continue;
        const fromId = act.objectId;
        const toId =
          typeof act.params?.toObjectId === "string"
            ? act.params.toObjectId
            : "";
        if (!fromId || !toId || fromId === toId) continue;
        if (!byId.has(fromId) || !byId.has(toId)) continue;
        if (!adj.has(fromId)) adj.set(fromId, new Set());
        if (!adj.has(toId)) adj.set(toId, new Set());
        adj.get(fromId)!.add(toId);
        adj.get(toId)!.add(fromId);
        hasIncoming.add(toId);
      }
    }

    if (adj.size === 0) return hidden;

    const orderIdx = new Map<string, number>(
      document.objects.map((o, idx) => [o.id, idx])
    );

    let preferredId: string | null = null;
    if (!compact && !overlayMode) {
      if (selectedObjectId) {
        const selObj = byId.get(selectedObjectId);
        if (adj.has(selectedObjectId)) {
          preferredId = selectedObjectId;
        } else if (
          selObj &&
          (selObj.type === "surrounding_rectangle" || selObj.type === "brace") &&
          adj.has(selObj.props.targetId)
        ) {
          preferredId = selObj.props.targetId;
        }
      } else if (selection.kind === "action") {
        const st = document.timeline.find(
          (s) => s.kind === "play" && s.id === selection.stepId
        );
        if (st && st.kind === "play") {
          const act = st.actions.find((a) => a.id === selection.actionId);
          if (act) {
            const toId =
              act.type === "transform_matching_tex" &&
              typeof act.params?.toObjectId === "string"
                ? act.params.toObjectId
                : null;
            if (toId && adj.has(toId)) {
              preferredId = toId;
            } else if (adj.has(act.objectId)) {
              preferredId = act.objectId;
            }
          }
        }
      }
    }

    const visited = new Set<string>();
    for (const startId of adj.keys()) {
      if (visited.has(startId)) continue;
      const component: string[] = [];
      const queue: string[] = [startId];
      visited.add(startId);
      while (queue.length > 0) {
        const cur = queue.shift()!;
        component.push(cur);
        for (const nxt of adj.get(cur) ?? []) {
          if (!visited.has(nxt)) {
            visited.add(nxt);
            queue.push(nxt);
          }
        }
      }
      if (component.length < 2) continue;

      component.sort((a, b) => (orderIdx.get(a) ?? 0) - (orderIdx.get(b) ?? 0));
      let activeId: string | null = null;
      if (preferredId && component.includes(preferredId)) {
        activeId = preferredId;
      } else {
        activeId =
          component.find((id) => !hasIncoming.has(id)) ?? component[0];
      }

      for (const id of component) {
        if (id !== activeId) {
          hidden.add(id);
        }
      }
    }

    return hidden;
  }, [
    document.objects,
    document.timeline,
    byId,
    selectedObjectId,
    selection,
    compact,
    overlayMode,
  ]);

  const boundsMap = useMemo(
    () => resolveSceneBounds(document.objects, halfW, halfH),
    [document.objects, halfW, halfH]
  );

  // Pre-render KaTeX HTML for all math_tex & latex brace labels so dragging never re-parses KaTeX
  const katexCache = useMemo(() => {
    const cache = new Map<
      string,
      { ok: true; html: string } | { ok: false; raw: string }
    >();
    if (overlayMode) return cache;
    for (const obj of document.objects) {
      if (obj.type === "math_tex") {
        cache.set(obj.id, renderLatexSafe(obj.props.latex, true));
      } else if (
        obj.type === "brace" &&
        obj.props.labelIsLatex &&
        obj.props.label?.trim()
      ) {
        cache.set(obj.id, renderLatexSafe(obj.props.label, false));
      }
    }
    return cache;
  }, [document.objects, overlayMode]);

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
      for (const other of document.objects) {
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
      document.objects,
      byId,
      hiddenMorphIds,
    ]
  );

  // Global pointermove / pointerup listeners for rock-solid 60fps dragging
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

  const selectedObjRaw = selectedObjectId ? byId.get(selectedObjectId) ?? null : null;
  const selectedObj =
    selectedObjRaw && !isNonVisualObject(selectedObjRaw) ? selectedObjRaw : null;
  const selectedBounds = selectedObj ? boundsMap.get(selectedObj.id) ?? null : null;

  // Report viewport DOMRect of selected object (or errorObjectId fallback) for FloatingCard anchor
  const anchorTargetId = selectedObj?.id ?? errorObjectId ?? null;
  const anchorTargetBounds = anchorTargetId ? boundsMap.get(anchorTargetId) ?? null : null;

  useEffect(() => {
    if (!onSelectionRect) return;
    const svg = svgRef.current;
    if (!svg || !anchorTargetBounds || !anchorTargetId) {
      onSelectionRect(null);
      return;
    }
    const rafId = window.requestAnimationFrame(() => {
      const svgRect = svg.getBoundingClientRect();
      if (svgRect.width <= 0 || svgRect.height <= 0) {
        onSelectionRect(null);
        return;
      }
      const leftFrac = (anchorTargetBounds.x - anchorTargetBounds.w / 2 + halfW) / frameW;
      const rightFrac = (anchorTargetBounds.x + anchorTargetBounds.w / 2 + halfW) / frameW;
      const topFrac = (halfH - (anchorTargetBounds.y + anchorTargetBounds.h / 2)) / frameH;
      const botFrac = (halfH - (anchorTargetBounds.y - anchorTargetBounds.h / 2)) / frameH;
      const x = svgRect.left + leftFrac * svgRect.width;
      const y = svgRect.top + topFrac * svgRect.height;
      const w = Math.max(8, (rightFrac - leftFrac) * svgRect.width);
      const h = Math.max(8, (botFrac - topFrac) * svgRect.height);
      onSelectionRect(new DOMRect(x, y, w, h));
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

  const stageOffset = useMemo(
    () => ({
      left: Math.max(0, (outerSize.w - fittedStage.w) / 2),
      top: Math.max(0, (outerSize.h - fittedStage.h) / 2),
    }),
    [outerSize.w, outerSize.h, fittedStage.w, fittedStage.h]
  );

  // Compute toolbar anchor in outer wrapper pixels (outside fitted stage overflow-hidden
  // so narrow 9:16 portrait stages NEVER clip the floating quick-action toolbar!)
  const toolbarPos = useMemo(() => {
    if (
      !isInteractive ||
      !selectedObj ||
      !selectedBounds ||
      dragHud ||
      outerSize.w <= 0 ||
      outerSize.h <= 0 ||
      fittedStage.w <= 0 ||
      fittedStage.h <= 0
    ) {
      return null;
    }
    const anchorXRaw =
      stageOffset.left + ((selectedBounds.x + halfW) / frameW) * fittedStage.w;
    const topEdgePx =
      stageOffset.top +
      ((halfH - (selectedBounds.y + selectedBounds.h / 2)) / frameH) *
        fittedStage.h;
    const botEdgePx =
      stageOffset.top +
      ((halfH - (selectedBounds.y - selectedBounds.h / 2)) / frameH) *
        fittedStage.h;

    const placeBelow = topEdgePx < 50;
    const anchorY = placeBelow
      ? Math.min(outerSize.h - 42, botEdgePx + 10)
      : Math.max(42, topEdgePx - 10);

    const guardX = Math.min(196, Math.max(24, outerSize.w / 2 - 8));
    const anchorX = clamp(anchorXRaw, guardX, outerSize.w - guardX);

    return {
      left: `${anchorX.toFixed(1)}px`,
      top: `${anchorY.toFixed(1)}px`,
      placeBelow,
    };
  }, [
    isInteractive,
    selectedObj,
    selectedBounds,
    dragHud,
    outerSize.w,
    outerSize.h,
    fittedStage.w,
    fittedStage.h,
    stageOffset.left,
    stageOffset.top,
    halfW,
    halfH,
    frameW,
    frameH,
  ]);

  const dragHudPos = useMemo(() => {
    if (
      !isInteractive ||
      !dragHud ||
      outerSize.w <= 0 ||
      outerSize.h <= 0 ||
      fittedStage.w <= 0 ||
      fittedStage.h <= 0
    ) {
      return null;
    }
    const rawX =
      stageOffset.left + ((dragHud.worldX + halfW) / frameW) * fittedStage.w;
    const rawY =
      stageOffset.top + ((halfH - dragHud.worldY) / frameH) * fittedStage.h;
    const guardX = Math.min(120, Math.max(24, outerSize.w / 2 - 8));
    return {
      left: `${clamp(rawX, guardX, outerSize.w - guardX).toFixed(1)}px`,
      top: `${clamp(rawY - 14, 52, outerSize.h - 24).toFixed(1)}px`,
    };
  }, [
    isInteractive,
    dragHud,
    outerSize.w,
    outerSize.h,
    fittedStage.w,
    fittedStage.h,
    stageOffset.left,
    stageOffset.top,
    halfW,
    halfH,
    frameW,
    frameH,
  ]);

  const stageStyle: React.CSSProperties =
    fittedStage.w > 0 && fittedStage.h > 0
      ? {
          width: `${fittedStage.w}px`,
          height: `${fittedStage.h}px`,
          backgroundColor: overlayMode
            ? "transparent"
            : document.settings.backgroundColor,
        }
      : {
          width: "100%",
          height: "100%",
          backgroundColor: overlayMode
            ? "transparent"
            : document.settings.backgroundColor,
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
        style={
          fillContainer
            ? {
                width: "100%",
                height: "100%",
                backgroundColor: overlayMode
                  ? "transparent"
                  : document.settings.backgroundColor,
              }
            : stageStyle
        }
      >
        {/* Layer 1: Exact Manim World-Space SVG Canvas */}
        <svg
          ref={svgRef}
          viewBox={`${-halfW} ${-halfH} ${frameW} ${frameH}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={
            lang === "en" ? "Manim stage canvas" : "Manim 舞台画布"
          }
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
          {/* Subtle 1-unit Manim world grid & origin crosshair */}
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

          {/* All Visual Scene Objects (strictly excluding isNonVisual objects like value_tracker) */}
          {document.objects.map((obj) => {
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
                      <circle cx={cx} cy={cy} r={0.055} fill="#A89CFF" pointerEvents="none" />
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
                for (let v = Math.ceil(xMin / xStep) * xStep; v <= xMax + 1e-6; v += xStep) {
                  xTickVals.push(Number(v.toFixed(3)));
                }
              }
              const yTickVals: number[] = [];
              if (ySpan / yStep <= 40) {
                for (let v = Math.ceil(yMin / yStep) * yStep; v <= yMax + 1e-6; v += yStep) {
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
                obj.type === "line" ? Math.max(0.06, obj.props.dashLength || 0.12) : 0;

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
                  {/* Tangent contact indicator when dynamic tangent is selected */}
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
                  {/* Draggable Start & End Endpoint Handles (static arrow / line only) */}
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
                for (let v = Math.ceil(xMin / xStep) * xStep; v <= xMax + 1e-6; v += xStep) {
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

            // 12. MATH_TEX (interactive SVG hit frame; razor-sharp KaTeX HTML rendered in Layer 2)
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
                      isSelected ? 0.042 : isHovered ? 0.028 : showBoxFrame ? 0.024 : 0.014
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

          {/* Concept A Unified Lavender Selection Frame & 4-Corner Handles (step1.png / step2.png) */}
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

          {/* Faulty Error Object Amber Highlight + '!' Badge (error.png) */}
          {!compact &&
            !overlayMode &&
            errorObjectId &&
            boundsMap.has(errorObjectId) && (() => {
              const eb = boundsMap.get(errorObjectId)!;
              const rx = eb.x - eb.w / 2 - 0.14;
              const ry = -eb.y - eb.h / 2 - 0.14;
              const rw = eb.w + 0.28;
              const rh = eb.h + 0.28;
              return (
                <g pointerEvents="none">
                  <rect
                    x={rx}
                    y={ry}
                    width={rw}
                    height={rh}
                    rx={0.16}
                    fill="rgba(244, 192, 78, 0.12)"
                    stroke="#F4C04E"
                    strokeWidth={0.042}
                    strokeDasharray="0.16 0.1"
                  />
                  <circle
                    cx={rx + rw}
                    cy={ry}
                    r={0.22}
                    fill="#F4C04E"
                    stroke="#0F172A"
                    strokeWidth={0.04}
                  />
                  <text
                    x={rx + rw}
                    y={ry + 0.08}
                    textAnchor="middle"
                    fontSize={0.25}
                    fontWeight="800"
                    fill="#2B2540"
                  >
                    !
                  </text>
                </g>
              );
            })()}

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
        </svg>

        {/* Layer 2: Synchronized Pointer-Transparent Real KaTeX Math Layer */}
        {!overlayMode && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            {document.objects.map((obj) => {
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
                        <div
                          dangerouslySetInnerHTML={{ __html: rendered.html }}
                        />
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
        )}
      </div>

      {/* Layer 3: Live Drag World-Coordinate HUD Chip (in outer full-width container to avoid 9:16 clipping) */}
      {isInteractive && dragHud && dragHudPos && (
        <div
          className="absolute z-30 pointer-events-none"
          style={{
            left: dragHudPos.left,
            top: dragHudPos.top,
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
      )}

      {/* Layer 4: Concept A Solid Lavender Selection Pill + Light Quick-Action Mini Toolbar */}
      {toolbarPos && selectedObj && (
        <div
          className="absolute z-20 pointer-events-auto"
          style={{
            left: toolbarPos.left,
            top: toolbarPos.top,
            transform: toolbarPos.placeBelow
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
                onClick={() => openDeriveWizard(selectedObj.id)}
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
                onClick={handleCenterSelected}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-ms-muted hover:text-primary-600 hover:bg-primary-25 transition-colors font-medium"
                title={`${t("stageCanvasCenter")} (0, 0)`}
              >
                <Crosshair className="w-3 h-3" />
                <span className="hidden sm:inline">{t("stageCanvasCenter")}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleDuplicateSelected}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-ms-muted hover:text-ms-ink hover:bg-ms-sunken transition-colors font-medium"
              title={t("outlinerDuplicateTooltip")}
            >
              <Copy className="w-3 h-3" />
              <span className="hidden sm:inline">{t("stageCanvasDuplicate")}</span>
            </button>

            <button
              type="button"
              onClick={handleDeleteSelected}
              className="inline-flex items-center justify-center w-6 h-6 rounded-full text-ms-muted hover:text-rose2-700 hover:bg-rose2-50 transition-colors"
              title={t("outlinerDeleteTooltip")}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const InteractiveStage = SchematicOverlay;
