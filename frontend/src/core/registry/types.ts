import type { z } from "zod";
import type {
  AnimationType,
  Diagnostic,
  EasingType,
  Language,
  ObjectType,
  PlacementSpec,
  SceneObject,
  SceneObjectBase,
  TimelineAction,
} from "../ir/types";

export type ObjectCategory = "math" | "graph" | "geometry" | "annotation";

export type AnimationCategory =
  | "entrance"
  | "morph"
  | "emphasis"
  | "motion"
  | "exit";

export type LifecycleEffect = "enter" | "keep" | "morph_replace" | "exit";

export interface InspectorFieldBase {
  key: string;
  label: string;
  labelEn?: string;
  description?: string;
  descriptionEn?: string;
  helperTextEn?: string;
  placeholder?: string;
  placeholderEn?: string;
  required?: boolean;
}

export type InspectorFieldSpec =
  | (InspectorFieldBase & {
      type: "text";
      multiline?: boolean;
      rows?: number;
    })
  | (InspectorFieldBase & {
      type: "latex";
      rows?: number;
    })
  | (InspectorFieldBase & {
      type: "expression";
      presets?: string[];
    })
  | (InspectorFieldBase & {
      type: "color";
    })
  | (InspectorFieldBase & {
      type: "number";
      min?: number;
      max?: number;
      step?: number;
      unit?: string;
    })
  | (InspectorFieldBase & {
      type: "slider";
      min: number;
      max: number;
      step: number;
      unit?: string;
    })
  | (InspectorFieldBase & {
      type: "boolean";
    })
  | (InspectorFieldBase & {
      type: "select";
      options: Array<{ value: string; label: string; labelEn?: string }>;
    })
  | (InspectorFieldBase & {
      type: "vec2";
      min?: number;
      max?: number;
      step?: number;
      labels?: [string, string];
      labelsEn?: [string, string];
    })
  | (InspectorFieldBase & {
      type: "range3";
      step?: number;
      labels?: [string, string, string];
      labelsEn?: [string, string, string];
    })
  | (InspectorFieldBase & {
      type: "range2";
      step?: number;
      labels?: [string, string];
      labelsEn?: [string, string];
      optional?: boolean;
    })
  | (InspectorFieldBase & {
      type: "stringList";
      itemPlaceholder?: string;
      itemPlaceholderEn?: string;
    })
  | (InspectorFieldBase & {
      type: "objectRef";
      allowedTypes?: ObjectType[];
      excludeSelf?: boolean;
      allowEmpty?: boolean;
    });

export interface ObjectEmitContext {
  varName: string;
  resolveVarName: (objectId: string) => string | undefined;
  resolveObject: (objectId: string) => SceneObject | undefined;
  latexAvailable: boolean;
  defaultFont?: string;
  markUsesNumpy: () => void;
  markNeedsTangentHelper: () => void;
  addDiagnostic: (diagnostic: Diagnostic) => void;
}

export interface ObjectDescriptor<
  TType extends ObjectType = ObjectType,
  TProps = Record<string, unknown>,
> {
  type: TType;
  displayName: string;
  displayNameEn: string;
  description: string;
  descriptionEn: string;
  category: ObjectCategory;
  icon: string;
  /** True for non-visual controllers such as ValueTracker that never render on canvas. */
  isNonVisual?: boolean;
  requiresLatex: boolean | ((props: TProps) => boolean);
  supportsPlacement: boolean;
  emitTiming: "top" | "lazy";
  defaultNamePrefix: string;
  defaultNamePrefixEn: string;
  defaultVarPrefix: string;
  defaultColor: string;
  defaultPlacement?: PlacementSpec;
  defaultEntranceAnimation: AnimationType;
  propsSchema: z.ZodType<TProps>;
  defaultProps: TProps;
  inspectorFields: InspectorFieldSpec[];
  getDependencies: (obj: SceneObjectBase<TType, TProps>) => string[];
  emitConstruction: (
    obj: SceneObjectBase<TType, TProps>,
    ctx: ObjectEmitContext,
  ) => string[];
}

export interface AnimationEmitContext {
  targetVarName: string;
  targetObject: SceneObject;
  resolveVarName: (objectId: string) => string | undefined;
  resolveObject: (objectId: string) => SceneObject | undefined;
  extraKwargs: string[];
  addDiagnostic: (diagnostic: Diagnostic) => void;
}

export interface AnimationDescriptor<TType extends AnimationType = AnimationType> {
  type: TType;
  displayName: string;
  displayNameEn: string;
  description: string;
  descriptionEn: string;
  category: AnimationCategory;
  icon: string;
  lifecycleEffect: LifecycleEffect;
  allowedObjectTypes?: ObjectType[];
  defaultRunTime: number;
  defaultEasing: EasingType;
  defaultParams: Record<string, unknown>;
  inspectorFields: InspectorFieldSpec[];
  emitAnimation: (action: TimelineAction, ctx: AnimationEmitContext) => string;
}

export function getLocalizedFieldLabel(
  field: InspectorFieldSpec,
  lang: Language = "zh",
): string {
  return lang === "en" ? field.labelEn ?? field.label : field.label;
}

export function getLocalizedFieldDescription(
  field: InspectorFieldSpec,
  lang: Language = "zh",
): string | undefined {
  return lang === "en"
    ? field.descriptionEn ?? field.helperTextEn ?? field.description
    : field.description;
}

export function getLocalizedFieldPlaceholder(
  field: InspectorFieldSpec,
  lang: Language = "zh",
): string | undefined {
  return lang === "en"
    ? field.placeholderEn ?? field.placeholder
    : field.placeholder;
}

export function getLocalizedDiagnosticMessage(
  diag: Diagnostic,
  lang: Language = "zh",
): string {
  return lang === "en" ? diag.messageEn ?? diag.message : diag.message;
}
