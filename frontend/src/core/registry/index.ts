import { sanitizeIdentifier } from "../codegen/pyFormat";
import type {
  AnimationType,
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
import { shiftDescriptor } from "./animations/shift";
import { transformMatchingTexDescriptor } from "./animations/transformMatchingTex";
import { writeDescriptor } from "./animations/write";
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
import type { AnimationDescriptor, ObjectDescriptor } from "./types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const objectRegistry: Record<ObjectType, ObjectDescriptor<any, any>> = {
  math_tex: mathTexDescriptor,
  text: textDescriptor,
  axes: axesDescriptor,
  function_plot: functionPlotDescriptor,
  number_line: numberLineDescriptor,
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
  numberLineDescriptor,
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

export function getRecommendedEntranceAnimation(obj: SceneObject): AnimationType {
  return objectRegistry[obj.type]?.defaultEntranceAnimation ?? "fade_in";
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
 * Creates a ready-to-use default SceneObject with unique id, Chinese name,
 * sanitized unique Python varName, and smart reference auto-linking for
 * `function_plot` (links first `axes`), `surrounding_rectangle` and `brace`
 * (links last suitable non-lazy object).
 */
export function createDefaultObject(
  type: ObjectType,
  existingObjects: SceneObject[] = [],
): SceneObject {
  const descriptor = objectRegistry[type];
  const existingIds = new Set(existingObjects.map((o) => o.id));
  const existingNames = new Set(existingObjects.map((o) => o.name));
  const existingVars = new Set(existingObjects.map((o) => o.varName));

  const id = nextUniqueId(descriptor.defaultVarPrefix, existingIds);
  const name = nextUniqueDisplayName(descriptor.defaultNamePrefix, existingNames);

  const cleanVarName = (() => {
    let n = 1;
    while (existingVars.has(`${descriptor.defaultVarPrefix}_${n}`)) {
      n += 1;
    }
    return sanitizeIdentifier(
      `${descriptor.defaultVarPrefix}_${n}`,
      descriptor.defaultVarPrefix,
      existingVars,
    );
  })();

  const props = cloneValue(descriptor.defaultProps);

  if (type === "function_plot") {
    const firstAxes = existingObjects.find((obj) => obj.type === "axes");
    if (firstAxes) {
      props.axesId = firstAxes.id;
    }
  } else if (type === "surrounding_rectangle" || type === "brace") {
    const candidate = [...existingObjects]
      .reverse()
      .find(
        (obj) =>
          obj.type !== "surrounding_rectangle" && obj.type !== "brace",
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
 * (auto-linking `toObjectId` for `transform_matching_tex` when another `math_tex` exists).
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
