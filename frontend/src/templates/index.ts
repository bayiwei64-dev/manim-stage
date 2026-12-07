import type { SceneDocument, TemplateDescriptor } from "../core/ir/types";
import { geometryBasicsTemplate } from "./geometryBasics";
import { pythagoreanProofTemplate } from "./pythagoreanProof";
import { quadraticExplorerTemplate } from "./quadraticExplorer";
import { sineDerivativeTemplate } from "./sineDerivative";

export const DEFAULT_TEMPLATE_ID = "geometry-basics";

export const BUILTIN_TEMPLATES: TemplateDescriptor[] = [
  geometryBasicsTemplate,
  quadraticExplorerTemplate,
  sineDerivativeTemplate,
  pythagoreanProofTemplate,
];

export function cloneTemplateDocument(doc: SceneDocument): SceneDocument {
  return JSON.parse(JSON.stringify(doc)) as SceneDocument;
}

export function getTemplateById(id: string): TemplateDescriptor | undefined {
  const found = BUILTIN_TEMPLATES.find((tpl) => tpl.id === id);
  if (!found) {
    return undefined;
  }
  return {
    ...found,
    tags: [...found.tags],
    document: cloneTemplateDocument(found.document),
  };
}

export {
  geometryBasicsTemplate,
  quadraticExplorerTemplate,
  sineDerivativeTemplate,
  pythagoreanProofTemplate,
};
