import type { AnimationDescriptor } from "../types";

export const transformMatchingTexDescriptor: AnimationDescriptor<"transform_matching_tex"> =
  {
    type: "transform_matching_tex",
    displayName: "公式平滑变形",
    displayNameEn: "Transform Matching Tex",
    description:
      "按相同符号自动匹配，将当前数学公式平滑演变为下一个目标公式（原公式将被替换）",
    descriptionEn:
      "Morph matching symbols smoothly into another MathTex formula (replaces the source)",
    category: "morph",
    icon: "Shuffle",
    lifecycleEffect: "morph_replace",
    allowedObjectTypes: ["math_tex"],
    defaultRunTime: 1.5,
    defaultEasing: "smooth",
    defaultParams: {
      toObjectId: "",
    },
    inspectorFields: [
      {
        key: "toObjectId",
        type: "objectRef",
        label: "变形目标公式",
        labelEn: "Target Formula",
        description:
          "选择要演变成的另一个数学公式对象；配合「隔离匹配子串」可获得 3Blue1Brown 风格的平滑飞移效果",
        descriptionEn:
          "Target MathTex to morph into; pair with isolated substrings for smooth 3B1B transitions",
        allowedTypes: ["math_tex"],
        excludeSelf: true,
        required: true,
      },
    ],
    emitAnimation: (action, ctx) => {
      const toObjectId =
        typeof action.params.toObjectId === "string" ? action.params.toObjectId : "";
      const toVarName = toObjectId ? ctx.resolveVarName(toObjectId) : undefined;
      if (!toVarName) {
        return `Wait(0.1)  # Missing valid transform target formula`;
      }
      const args = [ctx.targetVarName, toVarName, ...ctx.extraKwargs];
      return `TransformMatchingTex(${args.join(", ")})`;
    },
  };
