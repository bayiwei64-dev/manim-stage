# 5 分钟新增一个 Manim 积木（Object / Animation）

Manim Studio 采用 **Registry Pattern（注册表驱动架构）**。  
无论是新增一种 Manim 图形对象（如 `Dot`、`Line`、`Polygon`），还是新增一种动画效果（如 `Flash`、`GrowFromCenter`），你都**无需修改右侧属性面板（Inspector）或编译器核心主流程**——只需编写 **1 个 Descriptor 描述文件**并注册即可！

下面以新增一个「**点（Dot）**」对象积木和「**闪光强调（Flash）**」动画积木为例，带你 5 分钟完成扩展。

---

## 第一部分：新增一个 Manim 对象（以 `Dot` 为例）

### 第 1 步：扩展 IR 类型与 Zod Schema

1. 在 `frontend/src/core/ir/types.ts` 中：
   - 将 `"dot"` 加入 `ObjectType` 联合类型；
   - 定义 `DotProps` 接口与 `DotObject` 类型并加入 `SceneObject` 联合类型：

```ts
export interface DotProps {
  radius: number;
}

export type DotObject = SceneObjectBase<"dot", DotProps>;
```

2. 在 `frontend/src/core/ir/schema.ts` 中添加对应的 Zod Schema（同步更新 `schema/scene.v1.schema.json`）：

```ts
export const dotPropsSchema = z.object({
  radius: z.number().finite().positive().max(2),
});

export const dotObjectSchema = z.object({
  ...baseObjectFields,
  type: z.literal("dot"),
  props: dotPropsSchema,
});
```

### 第 2 步：创建 Descriptor 文件

新建 `frontend/src/core/registry/objects/dot.ts`：

```ts
import { emitPlacementSuffix, pyNumber, pyString } from "../../codegen/pyFormat";
import { dotPropsSchema } from "../../ir/schema";
import type { DotProps } from "../../ir/types";
import type { ObjectDescriptor } from "../types";

export const dotDescriptor: ObjectDescriptor<"dot", DotProps> = {
  type: "dot",
  displayName: "标点 (Dot)",
  description: "用于标记关键坐标点、交点或圆心",
  category: "geometry", // "math" | "graph" | "geometry" | "annotation"
  icon: "CircleDot",    // Lucide 图标名
  requiresLatex: false, // 若需 LaTeX 可填 true 或 (props) => boolean
  supportsPlacement: true,
  emitTiming: "top",    // 若需跟随目标实时位置（如高亮框）可设为 "lazy"
  defaultNamePrefix: "标点",
  defaultVarPrefix: "dot",
  defaultColor: "#FACC15",
  defaultPlacement: { mode: "coordinates", x: 0, y: 0 },
  defaultEntranceAnimation: "fade_in",
  propsSchema: dotPropsSchema,
  defaultProps: {
    radius: 0.12,
  },
  // 右侧属性面板会自动根据此配置渲染表单控件！
  inspectorFields: [
    {
      key: "radius",
      type: "slider",
      label: "点半径",
      min: 0.04,
      max: 0.6,
      step: 0.02,
    },
  ],
  // 声明依赖的其他对象 ID（用于拓扑排序）
  getDependencies: (obj) =>
    obj.placement?.mode === "next_to" && obj.placement.targetId
      ? [obj.placement.targetId]
      : [],
  // 确定性输出标准 Manim CE Python 代码行（不带缩进，编译器自动处理缩进与 SourceMap）
  emitConstruction: (obj, ctx) => {
    const args = [
      `radius=${pyNumber(obj.props.radius)}`,
      `color=${pyString(obj.style.color)}`,
    ];
    const lines = [`${ctx.varName} = Dot(${args.join(", ")})`];

    if (obj.style.opacity < 1) {
      lines.push(`${ctx.varName}.set_opacity(${pyNumber(obj.style.opacity)})`);
    }

    const placement = emitPlacementSuffix(obj.placement, ctx.resolveVarName);
    if (placement) {
      lines.push(`${ctx.varName}${placement}`);
    }
    return lines;
  },
};
```

### 第 3 步：在注册表中挂载

打开 `frontend/src/core/registry/index.ts`，导入 `dotDescriptor` 并加入到 `objectRegistry` 与 `OBJECT_LIST` 中：

```ts
export const objectRegistry = {
  // ...已有对象
  dot: dotDescriptor,
};

export const OBJECT_LIST = [
  // ...已有对象
  dotDescriptor,
];
```

**完成！** 左侧积木库、对象新建逻辑、右侧属性面板、Live `.py` 源码生成、双向 SourceMap 高亮全部自动生效！

---

## 第二部分：新增一个 Manim 动画（以 `Flash` 为例）

### 第 1 步：将 `"flash"` 加入 `AnimationType` 与 `animationTypeSchema`

分别更新 `frontend/src/core/ir/types.ts` 和 `frontend/src/core/ir/schema.ts`。

### 第 2 步：创建 Animation Descriptor

新建 `frontend/src/core/registry/animations/flash.ts`：

```ts
import { pyNumber, pyString } from "../../codegen/pyFormat";
import type { AnimationDescriptor } from "../types";

export const flashDescriptor: AnimationDescriptor<"flash"> = {
  type: "flash",
  displayName: "星芒闪烁",
  description: "以放射状光线短促闪烁强调对象位置",
  category: "emphasis",      // "entrance" | "morph" | "emphasis" | "motion" | "exit"
  icon: "Sparkles",
  lifecycleEffect: "keep",   // "enter" | "keep" | "morph_replace" | "exit"
  defaultRunTime: 0.8,
  defaultEasing: "smooth",
  defaultParams: {
    color: "#FACC15",
    lineLength: 0.25,
  },
  inspectorFields: [
    { key: "color", type: "color", label: "闪烁颜色" },
    {
      key: "lineLength",
      type: "slider",
      label: "光芒长度",
      min: 0.1,
      max: 1.0,
      step: 0.05,
    },
  ],
  emitAnimation: (action, ctx) => {
    const color =
      typeof action.params.color === "string" ? action.params.color : "#FACC15";
    const lineLength =
      typeof action.params.lineLength === "number" ? action.params.lineLength : 0.25;

    const args = [
      ctx.targetVarName,
      `color=${pyString(color)}`,
      `line_length=${pyNumber(lineLength)}`,
      ...ctx.extraKwargs, // 当同步骤并行动画时长/缓动不同时，编译器自动注入 run_time / rate_func
    ];
    return `Flash(${args.join(", ")})`;
  },
};
```

### 第 3 步：注册并编写单元测试

1. 在 `frontend/src/core/registry/index.ts` 中将 `flashDescriptor` 加入 `animationRegistry` 与 `ANIMATION_LIST`。
2. 在 `frontend/tests/compiler.test.ts` 中补充测试用例，运行 `npm test` 验证生成代码与 `sourceMap` 均无误即可！

---

## Descriptor 关键字段速查

| 字段 | 适用 | 说明 |
| :--- | :--- | :--- |
| `requiresLatex` | Object | `true`、`false` 或 `(props) => boolean`（如 `Axes` 仅在 `includeNumbers: true` 时依赖 LaTeX） |
| `supportsPlacement` | Object | 设为 `true` 时右侧面板自动显示「自由坐标 / 九宫格边缘 / 相对定位」布局控件 |
| `emitTiming` | Object | `"top"` 在 `# Objects` 顶部声明；`"lazy"` 在首次引用它的时间轴步骤前声明（适合 `SurroundingRectangle`） |
| `lifecycleEffect` | Animation | 控制生命周期校验器状态转移：`UNBORN -> ACTIVE -> REPLACED \| EXITED` |
| `allowedObjectTypes` | Animation | 限制动画仅对特定对象类型可用（例如 `TransformMatchingTex` 仅限 `["math_tex"]`） |
| `ctx.extraKwargs` | Animation | 并行步骤中各动画时长/缓动不一致时自动包含 `run_time=...`、`rate_func=...`；对 `.animate` 链式语法需传入 `.animate(...extraKwargs)` |
