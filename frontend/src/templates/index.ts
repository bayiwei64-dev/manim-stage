import type { SceneDocument, TemplateDescriptor } from "../core/ir/types";
import { eulerShortsTemplate } from "./eulerShorts";
import { geometryBasicsTemplate } from "./geometryBasics";
import { numberLineIntervalTemplate } from "./numberLineInterval";
import { pythagoreanProofTemplate } from "./pythagoreanProof";
import { quadraticExplorerTemplate } from "./quadraticExplorer";
import { sineDerivativeTemplate } from "./sineDerivative";
import { tangentAnalysisTemplate } from "./tangentAnalysis";

export const DEFAULT_TEMPLATE_ID = "geometry-basics";

export const BUILTIN_TEMPLATES: TemplateDescriptor[] = [
  geometryBasicsTemplate,
  quadraticExplorerTemplate,
  tangentAnalysisTemplate,
  numberLineIntervalTemplate,
  sineDerivativeTemplate,
  pythagoreanProofTemplate,
  eulerShortsTemplate,
];

function cloneDocument(doc: SceneDocument): SceneDocument {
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
    document: cloneDocument(found.document),
  };
}

export {
  geometryBasicsTemplate,
  quadraticExplorerTemplate,
  tangentAnalysisTemplate,
  numberLineIntervalTemplate,
  sineDerivativeTemplate,
  pythagoreanProofTemplate,
  eulerShortsTemplate,
};
