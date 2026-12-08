import { sanitizeIdentifier } from "../codegen/pyFormat";
import type {
  AnimationType,
  Language,
  ObjectType,
  SceneObject,
  TimelineAction,
} from "../ir/types";
import { circumscribeDescriptor } from "./animations/circumscribe";
import { createDescriptor } from "./animations/create";
import { fadeInDescriptor } from "./animations/fadeIn";
import { fadeOutDescriptor } from "./animations/fadeOut";
import { growFromCenterDescriptor } from "./animations/growFromCenter";
import { indicateDescriptor } from "./animations/indicate";
import { moveToDescriptor } from "./animations/moveTo";
import { scaleDescriptor } from "./animations/scale";
import { setColorDescriptor } from "./animations/setColor";
import { setValueDescriptor } from "./animations/setValue";
import { shiftDescriptor } from "./animations/shift";
import { transformMatchingTexDescriptor } from "./animations/transformMatchingTex";
import { writeDescriptor } from "./animations/write";
import { areaDescriptor } from "./objects/area";
import { arrowDescriptor } from "./objects/arrow";
import { axesDescriptor } from "./objects/axes";
import { braceDescriptor } from "./objects/brace";
import { circleDescriptor } from "./objects/circle";
import { dotDescriptor } from "./objects/dot";
import { functionPlotDescriptor } from "./objects/functionPlot";
import { lineDescriptor } from "./objects/line";
import { mathTexDescriptor } from "./objects/mathTex";
import { numberLineDescriptor } from "./objects/numberLine";
import { rectangleDescriptor } from "./objects/rectangle";
import { surroundingRectangleDescriptor } from "./objects/surroundingRectangle";
import { textDescriptor } from "./objects/text";
import { valueTrackerDescriptor } from "./objects/valueTracker";
import type { AnimationDescriptor, ObjectDescriptor } from "./types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const objectRegistry: Record<ObjectType, ObjectDescriptor<any, any>> = {
  math_tex: mathTexDescriptor,
  text: textDescriptor,
  axes: axesDescriptor,
  function_plot: functionPlotDescriptor,
  area: areaDescriptor,
  number_line: numberLineDescriptor,
  value_tracker: valueTrackerDescriptor,
  circle: circleDescriptor,
  rectangle: rectangleDescriptor,
  dot: dotDescriptor,
  line: lineDescriptor,
  arrow: arrowDescriptor,
  surrounding_rectangle: surroundingRectangleDescriptor,
  brace: braceDescriptor,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const OBJECT_LIST: ObjectDescriptor<any, any>[] = [
  mathTexDescriptor,
  textDescriptor,
  axesDescriptor,
  functionPlotDescriptor,
  areaDescriptor,
  numberLineDescriptor,
  valueTrackerDescriptor,
  circleDescriptor,
  rectangleDescriptor,
  dotDescriptor,
  lineDescriptor,
  arrowDescriptor,
  surroundingRectangleDescriptor,
  braceDescriptor,
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const animationRegistry: Record<AnimationType, AnimationDescriptor<any>> = {
  write: writeDescriptor,
  create: createDescriptor,
  fade_in: fadeInDescriptor,
  grow_from_center: growFromCenterDescriptor,
  transform_matching_tex: transformMatchingTexDescriptor,
  indicate: indicateDescriptor,
  circumscribe: circumscribeDescriptor,
  set_color: setColorDescriptor,
  move_to: moveToDescriptor,
  shift: shiftDescriptor,
  scale: scaleDescriptor,
  set_value: setValueDescriptor,
  fade_out: fadeOutDescriptor,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const ANIMATION_LIST: AnimationDescriptor<any>[] = [
  writeDescriptor,
  createDescriptor,
  fadeInDescriptor,
  growFromCenterDescriptor,
  transformMatchingTexDescriptor,
  indicateDescriptor,
  circumscribeDescriptor,
  setColorDescriptor,
  moveToDescriptor,
  shiftDescriptor,
  scaleDescriptor,
  setValueDescriptor,
  fadeOutDescriptor,
];

export function doesObjectRequireLatex(obj: SceneObject): boolean {
  const descriptor = objectRegistry[obj.type];
  if (!descriptor) {
    return false;
  }
  if (typeof descriptor.requiresLatex === "function") {
    return descriptor.requiresLatex(obj.props);
  }
  return Boolean(descriptor.requiresLatex);
}

export function isObjectNonVisual(obj: SceneObject): boolean {
  return Boolean(objectRegistry[obj.type]?.isNonVisual);
}

/**
 * Returns the linked `value_tracker` ID if an object uses `always_redraw` driven by a tracker
 * (`area` with trackerId, dynamic curve `dot` with axesId+functionPlotId+trackerId, or
 * dynamic tangent `line` with mode="tangent"+axesId+functionPlotId+trackerId).
 */
export function getBoundTrackerId(obj: SceneObject): string | undefined {
  if (obj.type === "area") {
    const tid = obj.props.trackerId?.trim();
    return tid || undefined;
  }
  if (obj.type === "dot") {
    const axesId = obj.props.axesId?.trim();
    const plotId = obj.props.functionPlotId?.trim();
    const tid = obj.props.trackerId?.trim();
    if (axesId && plotId && tid) {
      return tid;
    }
    return undefined;
  }
  if (obj.type === "line" && obj.props.mode === "tangent") {
    const axesId = obj.props.axesId?.trim();
    const plotId = obj.props.functionPlotId?.trim();
    const tid = obj.props.trackerId?.trim();
    if (axesId && plotId && tid) {
      return tid;
    }
    return undefined;
  }
  return undefined;
}

export function getRecommendedEntranceAnimation(obj: SceneObject): AnimationType {
  return objectRegistry[obj.type]?.defaultEntranceAnimation ?? "fade_in";
}

export function getLocalizedObjectName(
  descriptor: Pick<ObjectDescriptor, "displayName" | "displayNameEn">,
  lang: Language = "zh",
): string {
  return lang === "en" ? descriptor.displayNameEn : descriptor.displayName;
}

export function getLocalizedObjectDescription(
  descriptor: Pick<ObjectDescriptor, "description" | "descriptionEn">,
  lang: Language = "zh",
): string {
  return lang === "en" ? descriptor.descriptionEn : descriptor.description;
}

export function getLocalizedAnimationName(
  descriptor: Pick<AnimationDescriptor, "displayName" | "displayNameEn">,
  lang: Language = "zh",
): string {
  return lang === "en" ? descriptor.displayNameEn : descriptor.displayName;
}

export function getLocalizedAnimationDescription(
  descriptor: Pick<AnimationDescriptor, "description" | "descriptionEn">,
  lang: Language = "zh",
): string {
  return lang === "en" ? descriptor.descriptionEn : descriptor.description;
}

function cloneValue<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function nextUniqueId(prefix: string, existingIds: Set<string>): string {
  let idx = 1;
  while (existingIds.has(`${prefix}_${idx}`)) {
    idx += 1;
  }
  return `${prefix}_${idx}`;
}

function nextUniqueDisplayName(prefix: string, existingNames: Set<string>): string {
  let idx = 1;
  while (existingNames.has(`${prefix} ${idx}`)) {
    idx += 1;
  }
  return `${prefix} ${idx}`;
}

let actionSeqCounter = 1;

/**
 * Creates a ready-to-use default SceneObject with unique id, localized name,
 * sanitized unique Python varName, and smart reference auto-linking for
 * `function_plot`, `area`, `surrounding_rectangle`, and `brace`.
 */
export function createDefaultObject(
  type: ObjectType,
  existingObjects: SceneObject[] = [],
  lang: Language = "zh",
): SceneObject {
  const descriptor = objectRegistry[type];
  const existingIds = new Set(existingObjects.map((o) => o.id));
  const existingNames = new Set(existingObjects.map((o) => o.name));
  const existingVars = new Set(existingObjects.map((o) => o.varName));

  let id: string;
  let name: string;
  let cleanVarName: string;

  if (type === "value_tracker") {
    if (!existingIds.has("tracker_1") && !existingVars.has("t")) {
      id = "tracker_1";
      cleanVarName = sanitizeIdentifier("t", "tracker", existingVars);
      name = lang === "en" ? "Tracker t" : "参数追踪器 t";
    } else {
      id = nextUniqueId("tracker", existingIds);
      const namePrefix =
        lang === "en" ? descriptor.defaultNamePrefixEn : descriptor.defaultNamePrefix;
      name = nextUniqueDisplayName(namePrefix, existingNames);
      let n = 1;
      while (existingVars.has(`tracker_${n}`)) {
        n += 1;
      }
      cleanVarName = sanitizeIdentifier(`tracker_${n}`, "tracker", existingVars);
    }
  } else {
    id = nextUniqueId(descriptor.defaultVarPrefix, existingIds);
    const namePrefix =
      lang === "en" ? descriptor.defaultNamePrefixEn : descriptor.defaultNamePrefix;
    name = nextUniqueDisplayName(namePrefix, existingNames);
    let n = 1;
    while (existingVars.has(`${descriptor.defaultVarPrefix}_${n}`)) {
      n += 1;
    }
    cleanVarName = sanitizeIdentifier(
      `${descriptor.defaultVarPrefix}_${n}`,
      descriptor.defaultVarPrefix,
      existingVars,
    );
  }

  const props = cloneValue(descriptor.defaultProps);

  if (type === "text" && lang === "zh") {
    props.content = "ManimStage 教学演示";
  } else if (type === "brace" && lang === "zh") {
    props.label = "长度标注";
  }

  if (type === "function_plot") {
    const firstAxes = existingObjects.find((obj) => obj.type === "axes");
    if (firstAxes) {
      props.axesId = firstAxes.id;
    }
  } else if (type === "area") {
    const firstAxes = existingObjects.find((obj) => obj.type === "axes");
    const firstPlot = existingObjects.find((obj) => obj.type === "function_plot");
    const firstTracker = existingObjects.find((obj) => obj.type === "value_tracker");
    if (firstAxes) props.axesId = firstAxes.id;
    if (firstPlot) props.functionPlotId = firstPlot.id;
    if (firstTracker) props.trackerId = firstTracker.id;
  } else if (type === "surrounding_rectangle" || type === "brace") {
    const candidate = [...existingObjects]
      .reverse()
      .find(
        (obj) =>
          !objectRegistry[obj.type]?.isNonVisual &&
          obj.type !== "surrounding_rectangle" &&
          obj.type !== "brace",
      );
    if (candidate) {
      props.targetId = candidate.id;
    }
  }

  const base = {
    id,
    name,
    varName: cleanVarName,
    type,
    placement: descriptor.supportsPlacement
      ? descriptor.defaultPlacement
        ? cloneValue(descriptor.defaultPlacement)
        : { mode: "coordinates" as const, x: 0, y: 0 }
      : undefined,
    style: {
      color: descriptor.defaultColor,
      opacity: 1,
    },
    props,
  };

  return base as SceneObject;
}

/**
 * Creates a default TimelineAction with unique id and smart defaults
 * (auto-linking `toObjectId` for `transform_matching_tex` when another `math_tex` exists,
 * and sensible `targetValue` for `set_value` on a `value_tracker`).
 */
export function createDefaultAction(
  type: AnimationType,
  objectId: string,
  existingObjects: SceneObject[] = [],
): TimelineAction {
  const descriptor = animationRegistry[type];
  const params = cloneValue(descriptor.defaultParams);

  if (type === "transform_matching_tex") {
    const mathObjects = existingObjects.filter((obj) => obj.type === "math_tex");
    const currentIdx = mathObjects.findIndex((obj) => obj.id === objectId);
    const nextCandidate =
      currentIdx >= 0 && currentIdx + 1 < mathObjects.length
        ? mathObjects[currentIdx + 1]
        : mathObjects.find((obj) => obj.id !== objectId);

    if (nextCandidate) {
      params.toObjectId = nextCandidate.id;
    }
  } else if (type === "set_value") {
    const tracker = existingObjects.find(
      (obj) => obj.id === objectId && obj.type === "value_tracker",
    );
    if (tracker && tracker.type === "value_tracker") {
      const nextVal = Math.min(tracker.props.max, tracker.props.initialValue + 2);
      params.targetValue = Number(nextVal.toFixed(2));
    }
  }

  const rand = Math.random().toString(36).slice(2, 6);
  const id = `act_${actionSeqCounter++}_${rand}`;

  return {
    id,
    objectId,
    type,
    runTime: descriptor.defaultRunTime,
    easing: descriptor.defaultEasing,
    params,
  };
}
