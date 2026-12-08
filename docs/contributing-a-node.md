# Contributing a Manim Node (Registry Guide)

ManimStage (`v2.2.0`) uses a **Registry Pattern** to connect Scene JSON IR, the bilingual Right Inspector, the TypeScript `.py` compiler, and out-of-band `SourceMap` highlighting.

This guide walks through adding a genuinely unimplemented Manim CE Mobject — **`Star`** (`manim.Star(n=..., outer_radius=..., inner_radius=...)`) — from Scene IR to interactive canvas preview and Vitest verification.

---

## Overview of Files to Touch

| Step | File | Responsibility |
| :--- | :--- | :--- |
| 1 | `frontend/src/core/ir/types.ts` | Add `"star"` to `ObjectType`, define `StarProps` & `StarObject`, update `SceneObject` and `SceneObjectPropsMap` |
| 2 | `frontend/src/core/ir/schema.ts` & `schema/scene.v1.schema.json` | Add Zod `starPropsSchema` / `starObjectSchema` to the `sceneObjectSchema` union and mirror in JSON Schema |
| 3 | `frontend/src/core/registry/objects/star.ts` | Implement `ObjectDescriptor<"star", StarProps>` (metadata, Inspector fields, Python codegen) |
| 4 | `frontend/src/core/registry/index.ts` & `frontend/src/components/common/IconByName.tsx` | Register `starDescriptor` and map the Lucide `Star` icon |
| 5 | `frontend/src/components/Stage/geometry/objectBounds.ts` & `frontend/src/components/Stage/schematic/ShapeLayer.tsx` | Add bounding-box estimation, direct-positioning eligibility, and SVG preview rendering on the interactive canvas |
| 6 | `frontend/tests/compiler.test.ts` | Add a Vitest unit & snapshot test covering compilation and zero diagnostics |

You do **not** need to modify the Inspector form renderer or the core compiler loop.

---

## Step 1: Extend Scene IR Types (`frontend/src/core/ir/types.ts`)

Add `"star"` to `ObjectType`, define `StarProps` and `StarObject`, and include them in `SceneObject` and `SceneObjectPropsMap`:

```ts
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
  | "area"
  | "star"; // <-- add

export interface StarProps {
  n: number;
  outerRadius: number;
  innerRadius: number;
  fillOpacity: number;
  strokeWidth: number;
}

export type StarObject = SceneObjectBase<"star", StarProps>;

// Add `| StarObject` to `SceneObject`
// Add `star: StarProps;` to `SceneObjectPropsMap`
```

---

## Step 2: Extend Zod Schema Union (`frontend/src/core/ir/schema.ts`)

1. Add `"star"` to `objectTypeSchema`.
2. Define `starPropsSchema` and `starObjectSchema`, then include `starObjectSchema` in the `sceneObjectSchema` discriminated union:

```ts
export const starPropsSchema = z.object({
  n: z.number().int().min(3).max(16),
  outerRadius: z.number().finite().positive("外半径必须大于 0").max(10),
  innerRadius: z.number().finite().positive("内半径必须大于 0").max(10),
  fillOpacity: z.number().finite().min(0).max(1),
  strokeWidth: z.number().finite().min(0).max(20),
});

export const starObjectSchema = z.object({
  ...baseObjectFields,
  type: z.literal("star"),
  props: starPropsSchema,
});

export const sceneObjectSchema = z.discriminatedUnion("type", [
  // ...existing 14 object schemas
  starObjectSchema,
]);
```

3. Mirror the `"star"` object variant in `schema/scene.v1.schema.json` so external JSON Schema validators stay in lockstep.

---

## Step 3: Create the Object Descriptor (`frontend/src/core/registry/objects/star.ts`)

Every object descriptor conforms to `ObjectDescriptor<TType, TProps>` in `frontend/src/core/registry/types.ts`. Provide both Chinese (`displayName`, `label`) and English (`displayNameEn`, `labelEn`) strings:

```ts
import { emitPlacementSuffix, pyNumber, pyString } from "../../codegen/pyFormat";
import { starPropsSchema } from "../../ir/schema";
import type { StarProps } from "../../ir/types";
import type { ObjectDescriptor } from "../types";

export const starDescriptor: ObjectDescriptor<"star", StarProps> = {
  type: "star",
  displayName: "星形",
  displayNameEn: "Star",
  description: "可自定义角数、外半径与内半径的矢量星形",
  descriptionEn: "Vector star polygon with configurable point count, outer radius, and inner radius",
  category: "geometry", // "math" | "graph" | "geometry" | "annotation"
  icon: "Star",         // Mapped in IconByName.tsx
  isNonVisual: false,   // Set true only for controllers such as ValueTracker
  requiresLatex: false, // boolean | ((props: StarProps) => boolean)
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
    innerRadius: 0.55,
    fillOpacity: 0.25,
    strokeWidth: 4,
  },
  inspectorFields: [
    {
      key: "n",
      type: "slider",
      label: "角数",
      labelEn: "Points",
      min: 3,
      max: 16,
      step: 1,
    },
    {
      key: "outerRadius",
      type: "slider",
      label: "外半径",
      labelEn: "Outer Radius",
      min: 0.3,
      max: 4,
      step: 0.1,
    },
    {
      key: "innerRadius",
      type: "slider",
      label: "内半径",
      labelEn: "Inner Radius",
      min: 0.1,
      max: 3.5,
      step: 0.05,
    },
    {
      key: "fillOpacity",
      type: "slider",
      label: "填充透明度",
      labelEn: "Fill Opacity",
      min: 0,
      max: 1,
      step: 0.05,
    },
    {
      key: "strokeWidth",
      type: "slider",
      label: "描边宽度",
      labelEn: "Stroke Width",
      min: 0,
      max: 12,
      step: 0.5,
    },
  ],
  getDependencies: (obj) =>
    obj.placement?.mode === "next_to" && obj.placement.targetId
      ? [obj.placement.targetId]
      : [],
  emitConstruction: (obj, ctx) => {
    const effectiveFill =
      obj.props.fillOpacity > 0 ? obj.props.fillOpacity * obj.style.opacity : 0;
    const clampedInner = Math.min(obj.props.innerRadius, obj.props.outerRadius * 0.95);

    const args: string[] = [
      `n=${pyNumber(obj.props.n)}`,
      `outer_radius=${pyNumber(obj.props.outerRadius)}`,
      `inner_radius=${pyNumber(clampedInner)}`,
      `color=${pyString(obj.style.color)}`,
      `fill_opacity=${pyNumber(effectiveFill)}`,
      `stroke_width=${pyNumber(obj.props.strokeWidth)}`,
    ];

    if (obj.style.opacity < 1) {
      args.push(`stroke_opacity=${pyNumber(obj.style.opacity)}`);
    }

    const lines: string[] = [`${ctx.varName} = Star(${args.join(", ")})`];

    const placement = emitPlacementSuffix(obj.placement, ctx.resolveVarName);
    if (placement) {
      lines.push(`${ctx.varName}${placement}`);
    }

    return lines;
  },
};
```

---

## Step 4: Register the Descriptor & Lucide Icon

1. **`frontend/src/core/registry/index.ts`**: Import `starDescriptor` and add it to both `objectRegistry` (`star: starDescriptor`) and `OBJECT_LIST`.
   Once registered, the Left Sidebar block palette, Right Inspector controls, live `.py` compiler, and bidirectional `SourceMap` highlighting activate automatically.

2. **`frontend/src/components/common/IconByName.tsx`**: Import `Star` from `lucide-react` and add `Star` and `star: Star` to `ICON_MAP` so the Left Sidebar and Outliner display the star icon instead of the fallback `Box` icon.

---

## Step 5: Wire Interactive Canvas Preview (`Stage/geometry/objectBounds.ts` & `Stage/schematic/ShapeLayer.tsx`)

1. **`frontend/src/components/Stage/geometry/objectBounds.ts`**: Add `"star"` to `isDirectlyPositionable(obj)` (so direct canvas dragging works) and add a `case "star"` branch in `estimateObjectSize(obj)` so edge/next-to placement, selection bounds, and snapping know the star's world-space footprint:

```ts
case "star": {
  const d = Math.max(0.3, obj.props.outerRadius * 2);
  return { w: d, h: d };
}
```

2. **`frontend/src/components/Stage/schematic/ShapeLayer.tsx`**: Add an SVG branch alongside `if (obj.type === "circle")` inside `ShapeLayer`'s object render loop. Note that the SVG stage uses `y`-down coordinates (`cy = -b.y`) while Manim world space is `y`-up:

```tsx
if (obj.type === "star") {
  const pointsCount = Math.max(3, Math.round(obj.props.n));
  const outerR = Math.max(0.08, obj.props.outerRadius);
  const innerR = Math.min(outerR * 0.95, Math.max(0.04, obj.props.innerRadius));
  const verts: string[] = [];

  for (let i = 0; i < pointsCount * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    // Start at top vertex (-PI / 2 in SVG y-down coordinates)
    const angle = -Math.PI / 2 + (i * Math.PI) / pointsCount;
    const vx = cx + r * Math.cos(angle);
    const vy = cy + r * Math.sin(angle);
    verts.push(`${vx.toFixed(3)},${vy.toFixed(3)}`);
  }

  return (
    <g key={obj.id} opacity={baseOpacity} {...placementDragHandlers}>
      <polygon
        points={verts.join(" ")}
        fill={strokeCol}
        fillOpacity={obj.props.fillOpacity * 0.65}
        stroke={strokeCol}
        strokeWidth={Math.max(0.032, obj.props.strokeWidth * 0.012)}
        strokeLinejoin="round"
      />
      {(isSelected || isHovered) && (
        <circle
          cx={cx}
          cy={cy}
          r={outerR + 0.12}
          fill="none"
          stroke="#A89CFF"
          strokeWidth={isSelected ? 0.036 : 0.022}
          strokeDasharray="0.14 0.09"
          opacity={isSelected ? 0.95 : 0.55}
        />
      )}
    </g>
  );
}
```

Because `starDescriptor.supportsPlacement` is `true`, `placementDragHandlers` automatically enables 60fps dragging, magnetic snapping, and coalesced Undo with zero extra store code.

---

## Step 6: Add a Vitest Unit & Snapshot Test (`frontend/tests/compiler.test.ts`)

Verify that `createDefaultObject`, Zod validation, and `compileScene` produce exact, clean Manim CE Python with zero diagnostics:

```ts
it("compiles a Star object into clean Manim CE code", () => {
  const star = createDefaultObject("star", [], "en");
  const action = createDefaultAction("create", star.id, [star]);
  const doc = createBaseDoc({
    settings: {
      sceneClassName: "StarDemoScene",
      backgroundColor: "#0F172A",
      aspectRatio: "16:9",
      defaultFont: "",
    },
    objects: [star],
    timeline: [{ id: "step_1", kind: "play", actions: [action] }],
  });

  const result = compileScene(doc);
  expect(result.hasErrors).toBe(false);
  expect(result.requiresLatex).toBe(false);
  expect(result.diagnostics).toEqual([]);
  expect(result.code).toMatchInlineSnapshot(`
    "from manim import *


    class StarDemoScene(Scene):
        def construct(self):
            self.camera.background_color = "#0F172A"

            # Objects
            star_1 = Star(n=5, outer_radius=1.2, inner_radius=0.55, color="#FACC15", fill_opacity=0.25, stroke_width=4)

            # Timeline
            self.play(Create(star_1), run_time=1.2)
    "
  `);
});
```

Run the frontend test suite and typechecker:

```bash
cd frontend
npm test
npx tsc --noEmit
```

---

## Adding a New Animation (Quick Summary)

Animations follow the same Registry pattern via `AnimationDescriptor<TType>` (`frontend/src/core/registry/types.ts`):

1. Add the animation type to `AnimationType` (`frontend/src/core/ir/types.ts`), `animationTypeSchema` (`frontend/src/core/ir/schema.ts`), and `schema/scene.v1.schema.json`.
2. Create `frontend/src/core/registry/animations/<name>.ts` implementing `AnimationDescriptor`:
   - `lifecycleEffect`: `"enter" | "keep" | "morph_replace" | "exit"` (drives static lifecycle validation)
   - `allowedObjectTypes`: optional whitelist (for example, `set_value` restricts to `["value_tracker"]`)
   - `emitAnimation(action, ctx)`: return the Python animation expression, spreading `...ctx.extraKwargs` so heterogeneous parallel steps keep per-action `run_time` / `rate_func`.
3. Register the descriptor in `animationRegistry` and `ANIMATION_LIST` (`frontend/src/core/registry/index.ts`), map its icon in `IconByName.tsx`, and add a test in `frontend/tests/compiler.test.ts`.

---

## `ObjectDescriptor` & `AnimationDescriptor` Field Reference

| Field / Context Helper | Scope | Purpose |
| :--- | :--- | :--- |
| `isNonVisual` | Object | Set `true` for parameter controllers like `ValueTracker` (excluded from canvas, Clear Stage, and visual animations) |
| `requiresLatex` | Object | `true`, `false`, or `(props) => boolean` (used by `Axes`, `NumberLine`, `Brace` when LaTeX labels are enabled) |
| `supportsPlacement` | Object | Enables Free Coordinates / 3×3 Edge / `next_to` placement in the Inspector and canvas dragging |
| `emitTiming` | Object | `"top"` emits before timeline steps; `"lazy"` emits immediately before the first step referencing the object |
| `getDependencies(obj)` | Object | Returns referenced object IDs for topological sort and cycle detection |
| `ctx.markUsesNumpy()` | Object | Conditionally adds `import numpy as np` only when needed |
| `ctx.markNeedsTangentHelper()` | Object | Conditionally emits the `_build_tangent_line` helper once for screen-space tangent lines |
| `lifecycleEffect` | Animation | Drives `UNBORN -> ACTIVE -> REPLACED \| EXITED` static validation |
| `allowedObjectTypes` | Animation | Restricts an animation to compatible object types |
| `ctx.extraKwargs` | Animation | Carries per-action `run_time` / `rate_func` when parallel actions differ in timing |
