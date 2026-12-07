import type { Language, TemplateDescriptor } from "../core/ir/types";
import { calculusDynamicTemplate } from "./calculusDynamic";
import { eulerShortsTemplate } from "./eulerShorts";
import { geometryBasicsTemplate } from "./geometryBasics";
import { localizeTemplateDescriptor } from "./localize";
import { numberLineIntervalTemplate } from "./numberLineInterval";
import { pythagoreanProofTemplate } from "./pythagoreanProof";
import { quadraticExplorerTemplate } from "./quadraticExplorer";
import { sineDerivativeTemplate } from "./sineDerivative";
import { tangentAnalysisTemplate } from "./tangentAnalysis";

export const DEFAULT_TEMPLATE_ID = "geometry-basics";

export const BUILTIN_TEMPLATES: TemplateDescriptor[] = [
  geometryBasicsTemplate,
  calculusDynamicTemplate,
  quadraticExplorerTemplate,
  tangentAnalysisTemplate,
  numberLineIntervalTemplate,
  sineDerivativeTemplate,
  pythagoreanProofTemplate,
  eulerShortsTemplate,
];

export function getTemplateById(id: string): TemplateDescriptor | undefined {
  return getLocalizedTemplate(id, "zh");
}

export function getLocalizedTemplate(
  id: string,
  lang: Language = "en",
): TemplateDescriptor | undefined {
  const found = BUILTIN_TEMPLATES.find((tpl) => tpl.id === id);
  if (!found) {
    return undefined;
  }
  return localizeTemplateDescriptor(found, lang);
}

export function getLocalizedTemplates(
  lang: Language = "en",
): TemplateDescriptor[] {
  return BUILTIN_TEMPLATES.map((tpl) => localizeTemplateDescriptor(tpl, lang));
}

export {
  geometryBasicsTemplate,
  calculusDynamicTemplate,
  quadraticExplorerTemplate,
  tangentAnalysisTemplate,
  numberLineIntervalTemplate,
  sineDerivativeTemplate,
  pythagoreanProofTemplate,
  eulerShortsTemplate,
};
