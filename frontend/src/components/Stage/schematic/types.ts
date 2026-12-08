import type { SceneDocument, SceneObject } from "../../../core";
import type { SnapGuide, WorldBounds } from "../stageGeometry";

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

export type DragKind =
  | "move-placement"
  | "move-dot-axes"
  | "move-segment-body"
  | "handle-start"
  | "handle-end"
  | "handle-radius"
  | "handle-rect-size";

export interface DragSession {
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

export interface DragHudState {
  worldX: number;
  worldY: number;
  primaryText: string;
  subText?: string;
  convertedHint?: boolean;
  altPressed: boolean;
  guides: SnapGuide[];
}

export type RenderedLatex =
  | { ok: true; html: string }
  | { ok: false; raw: string };

export interface FittedStageMetrics {
  w: number;
  h: number;
  pxPerUnit: number;
}
