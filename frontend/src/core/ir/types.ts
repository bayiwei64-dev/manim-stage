export type Language = "en" | "zh";

export type ObjectType =
  | "math_tex"
  | "text"
  | "axes"
  | "function_plot"
  | "circle"
  | "rectangle"
  | "arrow"
  | "surrounding_rectangle"
  | "dot"
  | "line"
  | "brace"
  | "number_line"
  | "value_tracker"
  | "area";

export type AnimationType =
  | "write"
  | "create"
  | "fade_in"
  | "transform_matching_tex"
  | "indicate"
  | "circumscribe"
  | "move_to"
  | "shift"
  | "fade_out"
  | "grow_from_center"
  | "scale"
  | "set_color"
  | "set_value";

export type Direction2D = "UP" | "DOWN" | "LEFT" | "RIGHT";

export type Edge2D = Direction2D | "UL" | "UR" | "DL" | "DR";

export type EasingType =
  | "smooth"
  | "linear"
  | "rush_into"
  | "rush_from"
  | "there_and_back";

export type RenderQuality = "draft" | "preview" | "hd720" | "hd1080";

export type AspectRatio = "16:9" | "9:16" | "1:1";

export type PlacementSpec =
  | { mode: "coordinates"; x: number; y: number }
  | { mode: "edge"; edge: Edge2D; buff: number }
  | { mode: "next_to"; targetId: string; direction: Direction2D; buff: number };

export interface ObjectStyle {
  color: string;
  opacity: number;
}

export interface SceneMeta {
  id: string;
  title: string;
  description?: string;
}

export interface SceneSettings {
  sceneClassName: string;
  backgroundColor: string;
  aspectRatio: AspectRatio;
  defaultFont?: string;
}

export interface SceneObjectBase<TType extends ObjectType, TProps> {
  id: string;
  name: string;
  varName: string;
  type: TType;
  placement?: PlacementSpec;
  style: ObjectStyle;
  props: TProps;
}

export interface MathTexProps {
  latex: string;
  fontSize: number;
  substringsToIsolate: string[];
}

export interface TextProps {
  content: string;
  fontSize: number;
  font?: string;
  weight: "NORMAL" | "BOLD";
}

export interface AxesProps {
  xRange: [number, number, number];
  yRange: [number, number, number];
  xLength: number;
  yLength: number;
  tips: boolean;
  includeNumbers: boolean;
}

export interface FunctionPlotProps {
  axesId: string;
  expression: string;
  xRange?: [number, number];
  strokeWidth: number;
}

export interface CircleProps {
  radius: number;
  fillOpacity: number;
  strokeWidth: number;
}

export interface RectangleProps {
  width: number;
  height: number;
  cornerRadius: number;
  fillOpacity: number;
  strokeWidth: number;
}

export interface ArrowProps {
  start: [number, number];
  end: [number, number];
  buff: number;
  strokeWidth: number;
}

export interface SurroundingRectangleProps {
  targetId: string;
  buff: number;
  cornerRadius: number;
  strokeWidth: number;
  fillOpacity: number;
}

export interface DotProps {
  radius: number;
  fillOpacity: number;
  axesId?: string;
  dataCoords?: [number, number];
  functionPlotId?: string;
  trackerId?: string;
}

export interface LineProps {
  start: [number, number];
  end: [number, number];
  dashed: boolean;
  dashLength: number;
  strokeWidth: number;
  mode?: "points" | "tangent";
  axesId?: string;
  functionPlotId?: string;
  trackerId?: string;
  tangentLength?: number;
}

export interface BraceProps {
  targetId: string;
  direction: Direction2D;
  label: string;
  labelIsLatex: boolean;
  buff: number;
}

export interface NumberLineProps {
  xRange: [number, number, number];
  length: number;
  includeNumbers: boolean;
  includeTip: boolean;
  /** Rotation angle in degrees (0 = horizontal, 90 = vertical). */
  rotation: number;
}

export interface ValueTrackerProps {
  initialValue: number;
  min: number;
  max: number;
  step: number;
}

export interface AreaProps {
  axesId: string;
  functionPlotId: string;
  xMin: number;
  xMax: number;
  trackerId?: string;
  opacity: number;
}

export type MathTexObject = SceneObjectBase<"math_tex", MathTexProps>;
export type TextObject = SceneObjectBase<"text", TextProps>;
export type AxesObject = SceneObjectBase<"axes", AxesProps>;
export type FunctionPlotObject = SceneObjectBase<"function_plot", FunctionPlotProps>;
export type CircleObject = SceneObjectBase<"circle", CircleProps>;
export type RectangleObject = SceneObjectBase<"rectangle", RectangleProps>;
export type ArrowObject = SceneObjectBase<"arrow", ArrowProps>;
export type SurroundingRectangleObject = SceneObjectBase<
  "surrounding_rectangle",
  SurroundingRectangleProps
>;
export type DotObject = SceneObjectBase<"dot", DotProps>;
export type LineObject = SceneObjectBase<"line", LineProps>;
export type BraceObject = SceneObjectBase<"brace", BraceProps>;
export type NumberLineObject = SceneObjectBase<"number_line", NumberLineProps>;
export type ValueTrackerObject = SceneObjectBase<"value_tracker", ValueTrackerProps>;
export type AreaObject = SceneObjectBase<"area", AreaProps>;

export type SceneObject =
  | MathTexObject
  | TextObject
  | AxesObject
  | FunctionPlotObject
  | CircleObject
  | RectangleObject
  | ArrowObject
  | SurroundingRectangleObject
  | DotObject
  | LineObject
  | BraceObject
  | NumberLineObject
  | ValueTrackerObject
  | AreaObject;

export interface SceneObjectPropsMap {
  math_tex: MathTexProps;
  text: TextProps;
  axes: AxesProps;
  function_plot: FunctionPlotProps;
  circle: CircleProps;
  rectangle: RectangleProps;
  arrow: ArrowProps;
  surrounding_rectangle: SurroundingRectangleProps;
  dot: DotProps;
  line: LineProps;
  brace: BraceProps;
  number_line: NumberLineProps;
  value_tracker: ValueTrackerProps;
  area: AreaProps;
}

export interface TimelineAction {
  id: string;
  objectId: string;
  type: AnimationType;
  runTime: number;
  easing: EasingType;
  params: Record<string, unknown>;
}

export interface PlayStep {
  id: string;
  kind: "play";
  label?: string;
  disabled?: boolean;
  actions: TimelineAction[];
}

export interface WaitStep {
  id: string;
  kind: "wait";
  label?: string;
  disabled?: boolean;
  duration: number;
}

export type TimelineStep = PlayStep | WaitStep;

export interface SceneDocument {
  schemaVersion: "1.0";
  meta: SceneMeta;
  settings: SceneSettings;
  objects: SceneObject[];
  timeline: TimelineStep[];
}

export interface TemplateDescriptor {
  id: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  requiresLatex: boolean;
  document: SceneDocument;
}

export interface SourceMapEntry {
  kind: "object" | "step" | "action" | "settings";
  id: string;
  stepId?: string;
  startLine: number;
  endLine: number;
}

export interface Diagnostic {
  severity: "error" | "warning";
  code: string;
  message: string;
  messageEn?: string;
  nodeId?: string;
  stepId?: string;
  actionId?: string;
}

export interface CompileOptions {
  latexAvailable?: boolean;
  includeComments?: boolean;
  previewStepId?: string;
  omitBackgroundColor?: boolean;
}

export interface CompileResult {
  code: string;
  sourceMap: SourceMapEntry[];
  diagnostics: Diagnostic[];
  requiresLatex: boolean;
  hasErrors: boolean;
}

export interface FrameBounds {
  width: number;
  height: number;
  halfW: number;
  halfH: number;
}

export interface TimelineStepSchedule {
  stepId: string;
  startTime: number;
  endTime: number;
  duration: number;
  disabled: boolean;
}

export interface TimelineSchedule {
  totalDuration: number;
  steps: TimelineStepSchedule[];
}

export interface ColorSwatch {
  name: string;
  label: string;
  labelEn: string;
  nameEn?: string;
  hex: string;
  manimName?: string;
}

export interface LatexSnippet {
  id: string;
  label: string;
  labelEn: string;
  category: string;
  categoryEn: string;
  snippet: string;
  description?: string;
  descriptionEn?: string;
}

export type SanitizeExpressionResult =
  | {
      ok: true;
      pythonExpr: string;
      normalizedExpr: string;
      usesNumpy: boolean;
    }
  | {
      ok: false;
      error: string;
      errorEn?: string;
      position?: number;
    };

export interface ParseSceneIssue {
  path: string;
  message: string;
}

export type ParseSceneResult =
  | { ok: true; data: SceneDocument }
  | { ok: false; error: string; errorEn?: string; issues: ParseSceneIssue[] };
