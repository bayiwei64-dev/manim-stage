# Adding a Manim Node in 5 Minutes / 5 分钟新增一个 Manim 积木

**ManimStage** (`2.1.0`) is driven by a **Registry Pattern**.  
To add a new Manim object (such as `Polygon`, `Sector`, `Angle`) or animation (such as `Flash`, `Wiggle`), you do **not** need to modify the Inspector form engine or the core Compiler loop — just create **1 Descriptor file** and register it!

---

## Part 1: Adding a New Manim Object (Example: `Star`)

### Step 1: Extend Scene IR Types & Schemas

1. Add `"star"` to `ObjectType`, define `StarProps` & `StarObject`, and add it to `SceneObject` in `frontend/src/core/ir/types.ts`:

```ts
export interface StarProps {
  n: number;
  outerRadius: number;
  fillOpacity: number;
  strokeWidth: number;
}

export type StarObject = SceneObjectBase<"star", StarProps>;
```

2. Add `starPropsSchema` and `starObjectSchema` to `frontend/src/core/ir/schema.ts`, and mirror the definition in `schema/scene.v1.schema.json`.

### Step 2: Create the Descriptor File

Create `frontend/src/core/registry/objects/star.ts` (including both Chinese and English metadata for full bilingual UI support):

```ts
import { emitPlacementSuffix, pyNumber, pyString } from "../../codegen/pyFormat";
import { starPropsSchema } from "../../ir/schema";
import type { StarProps } from "../../ir/types";
import type { ObjectDescriptor } from "../types";

export const starDescriptor: ObjectDescriptor<"star", StarProps> = {
  type: "star",
  displayName: "星形",
  displayNameEn: "Star",
  description: "可自定义角数与外半径的矢量星形",
  descriptionEn: "Customizable multi-point vector star polygon",
  category: "geometry", // "math" | "graph" | "geometry" | "annotation"
  icon: "Star",         // Lucide icon name
  isNonVisual: false,   // Set true only for controllers like ValueTracker
  requiresLatex: false, // boolean | ((props) => boolean)
  supportsPlacement: true,
  emitTiming: "top",    // Use "lazy" for target-hugging annotations (Brace, SurroundingRectangle)
  defaultNamePrefix: "星形",
  defaultNamePrefixEn: "Star",
  defaultVarPrefix: "star",
  defaultColor: "#FACC15",
  defaultPlacement: { mode: "coordinates", x: 0, y: 0 },
  defaultEntranceAnimation: "create",
  propsSchema: starPropsSchema,
  defaultProps: {
    n: 5,
    outerRadius: 1.2,
    fillOpacity: 0.25,
    strokeWidth: 4,
  },
  // The Right Inspector renders these controls automatically in EN & ZH!
  inspectorFields: [
    { key: "n", type: "slider", label: "角数", labelEn: "Points", min: 3, max: 12, step: 1 },
    { key: "outerRadius", type: "slider", label: "外半径", labelEn: "Outer Radius", min: 0.3, max: 4, step: 0.1 },
    { key: "fillOpacity", type: "slider", label: "填充透明度", labelEn: "Fill Opacity", min: 0, max: 1, step: 0.05 },
    { key: "strokeWidth", type: "slider", label: "描边宽度", labelEn: "Stroke Width", min: 0, max: 12, step: 0.5 },
  ],
  getDependencies: (obj) =>
    obj.placement?.mode === "next_to" && obj.placement.targetId
      ? [obj.placement.targetId]
      : [],
  emitConstruction: (obj, ctx) => {
    const args = [
      `n=${pyNumber(obj.props.n)}`,
      `outer_radius=${pyNumber(obj.props.outerRadius)}`,
      `color=${pyString(obj.style.color)}`,
      `fill_opacity=${pyNumber(obj.props.fillOpacity * obj.style.opacity)}`,
      `stroke_width=${pyNumber(obj.props.strokeWidth)}`,
    ];
    const lines = [`${ctx.varName} = Star(${args.join(", ")})`];
    const placement = emitPlacementSuffix(obj.placement, ctx.resolveVarName);
    if (placement) lines.push(`${ctx.varName}${placement}`);
    return lines;
  },
};
```

### Step 3: Register It

Import `starDescriptor` in `frontend/src/core/registry/index.ts` and add it to `objectRegistry` and `OBJECT_LIST`. Left Sidebar, Right Inspector, Live `.py` codegen, and out-of-band `SourceMap` highlighting activate automatically!

---

## Part 2: Adding a New Manim Animation (Example: `Flash`)

1. Add `"flash"` to `AnimationType` (`ir/types.ts`), `animationTypeSchema` (`ir/schema.ts`), and `schema/scene.v1.schema.json`.
2. Create `frontend/src/core/registry/animations/flash.ts`:

```ts
import { pyNumber, pyString } from "../../codegen/pyFormat";
import type { AnimationDescriptor } from "../types";

export const flashDescriptor: AnimationDescriptor<"flash"> = {
  type: "flash",
  displayName: "星芒闪烁",
  displayNameEn: "Flash",
  description: "以放射状光线短促闪烁强调对象位置",
  descriptionEn: "Radiate crisp burst lines around an object for emphasis",
  category: "emphasis",      // "entrance" | "morph" | "emphasis" | "motion" | "exit"
  icon: "Sparkles",
  lifecycleEffect: "keep",   // "enter" | "keep" | "morph_replace" | "exit"
  defaultRunTime: 0.8,
  defaultEasing: "smooth",
  defaultParams: { color: "#FACC15", lineLength: 0.25 },
  inspectorFields: [
    { key: "color", type: "color", label: "闪烁颜色", labelEn: "Flash Color" },
    { key: "lineLength", type: "slider", label: "光芒长度", labelEn: "Line Length", min: 0.1, max: 1.0, step: 0.05 },
  ],
  emitAnimation: (action, ctx) => {
    const color = typeof action.params.color === "string" ? action.params.color : "#FACC15";
    const lineLength = typeof action.params.lineLength === "number" ? action.params.lineLength : 0.25;
    return `Flash(${[ctx.targetVarName, `color=${pyString(color)}`, `line_length=${pyNumber(lineLength)}`, ...ctx.extraKwargs].join(", ")})`;
  },
};
```

3. Register `flashDescriptor` in `frontend/src/core/registry/index.ts`, add a unit test in `frontend/tests/compiler.test.ts`, and run `cd frontend && npm test`.

---

## Descriptor Quick Reference

| Field | Scope | Purpose |
| :--- | :--- | :--- |
| `isNonVisual` | Object | `true` for parameter controllers like `ValueTracker` (excluded from canvas, Clear Stage, and visual animations) |
| `requiresLatex` | Object | `true`, `false`, or `(props) => boolean` (e.g. `Axes`, `NumberLine`, `Brace`) |
| `supportsPlacement` | Object | Shows Free Coordinates / 3×3 Edge / `next_to` controls in Inspector |
| `emitTiming` | Object | `"top"` declares under `# Objects`; `"lazy"` declares right before its first referencing timeline step |
| `ctx.markUsesNumpy()` | Object | Conditionally adds `import numpy as np` only when actually used |
| `ctx.markNeedsTangentHelper()` | Object | Conditionally emits `_build_tangent_line(...)` once when dynamic tangent lines are present |
| `lifecycleEffect` | Animation | Drives lifecycle validation (`UNBORN -> ACTIVE -> REPLACED \| EXITED`) |
| `allowedObjectTypes` | Animation | Restricts an animation to specific object types (e.g. `set_value` -> `["value_tracker"]`) |
| `ctx.extraKwargs` | Animation | Per-action `run_time`/`rate_func` when parallel step actions have heterogeneous timing |
