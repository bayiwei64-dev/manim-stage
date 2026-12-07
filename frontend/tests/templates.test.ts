import { describe, expect, it } from "vitest";
import calculusDynamicJson from "../../examples/templates/calculus-dynamic.json";
import eulerShortsJson from "../../examples/templates/euler-shorts.json";
import geometryBasicsJson from "../../examples/templates/geometry-basics.json";
import numberLineIntervalJson from "../../examples/templates/number-line-interval.json";
import pythagoreanProofJson from "../../examples/templates/pythagorean-proof.json";
import quadraticExplorerJson from "../../examples/templates/quadratic-explorer.json";
import sineDerivativeJson from "../../examples/templates/sine-derivative.json";
import tangentAnalysisJson from "../../examples/templates/tangent-analysis.json";
import sceneSchemaJson from "../../schema/scene.v1.schema.json";
import { compileScene, parseSceneDocument } from "../src/core";
import {
  BUILTIN_TEMPLATES,
  DEFAULT_TEMPLATE_ID,
  getLocalizedTemplate,
  getLocalizedTemplates,
  getTemplateById,
} from "../src/templates";

const EXAMPLE_JSON_BY_ID: Record<string, unknown> = {
  "geometry-basics": geometryBasicsJson,
  "calculus-dynamic": calculusDynamicJson,
  "quadratic-explorer": quadraticExplorerJson,
  "tangent-analysis": tangentAnalysisJson,
  "number-line-interval": numberLineIntervalJson,
  "sine-derivative": sineDerivativeJson,
  "pythagorean-proof": pythagoreanProofJson,
  "euler-shorts": eulerShortsJson,
};

// eslint-disable-next-line no-control-regex
const PURE_ASCII_RE = /^[\x00-\x7F]*$/;

describe("Built-in teaching templates & example JSONs", () => {
  it("provides 8 curated templates including calculus-dynamic and 9:16 euler-shorts", () => {
    expect(BUILTIN_TEMPLATES).toHaveLength(8);
    expect(DEFAULT_TEMPLATE_ID).toBe("geometry-basics");

    const def = getTemplateById(DEFAULT_TEMPLATE_ID);
    expect(def).toBeDefined();
    expect(def!.requiresLatex).toBe(false);

    // Ensure getTemplateById returns an independent clone
    const def2 = getTemplateById(DEFAULT_TEMPLATE_ID)!;
    def!.document.meta.title = "MUTATED";
    expect(def2.document.meta.title).not.toBe("MUTATED");

    const shorts = getTemplateById("euler-shorts");
    expect(shorts).toBeDefined();
    expect(shorts!.document.settings.aspectRatio).toBe("9:16");

    const calc = getTemplateById("calculus-dynamic");
    expect(calc).toBeDefined();
    expect(calc!.requiresLatex).toBe(false);
  });

  it("every built-in template passes Zod schema validation and compiles with ZERO errors or warnings", () => {
    for (const tpl of BUILTIN_TEMPLATES) {
      const parsed = parseSceneDocument(tpl.document);
      expect(parsed.ok, `Template ${tpl.id} failed Zod validation`).toBe(true);

      const compiled = compileScene(tpl.document, { latexAvailable: true });
      expect(
        compiled.hasErrors,
        `Template ${tpl.id} had compile errors: ${JSON.stringify(compiled.diagnostics)}`,
      ).toBe(false);
      expect(
        compiled.diagnostics,
        `Template ${tpl.id} had unexpected diagnostics: ${JSON.stringify(compiled.diagnostics)}`,
      ).toHaveLength(0);
      expect(compiled.requiresLatex).toBe(tpl.requiresLatex);
      expect(compiled.code).toContain(`class ${tpl.document.settings.sceneClassName}(Scene):`);
      expect(compiled.sourceMap.length).toBeGreaterThan(0);

      if (!tpl.requiresLatex) {
        const basicCompiled = compileScene(tpl.document, { latexAvailable: false });
        expect(basicCompiled.hasErrors).toBe(false);
        expect(basicCompiled.diagnostics).toHaveLength(0);
        expect(basicCompiled.requiresLatex).toBe(false);
      }
    }
  });

  it("getLocalizedTemplate(id, 'en') returns 100% pure-ASCII English overlays and pure-ASCII Python for all 8 templates", () => {
    const enTemplates = getLocalizedTemplates("en");
    expect(enTemplates).toHaveLength(8);

    for (const tpl of enTemplates) {
      const single = getLocalizedTemplate(tpl.id, "en");
      expect(single).toBeDefined();

      expect(PURE_ASCII_RE.test(tpl.title), `Non-ASCII title in ${tpl.id}: ${tpl.title}`).toBe(true);
      expect(
        PURE_ASCII_RE.test(tpl.description),
        `Non-ASCII description in ${tpl.id}: ${tpl.description}`,
      ).toBe(true);
      expect(PURE_ASCII_RE.test(tpl.category), `Non-ASCII category in ${tpl.id}`).toBe(true);
      for (const tag of tpl.tags) {
        expect(PURE_ASCII_RE.test(tag), `Non-ASCII tag in ${tpl.id}: ${tag}`).toBe(true);
      }

      expect(PURE_ASCII_RE.test(tpl.document.meta.title)).toBe(true);
      if (tpl.document.meta.description) {
        expect(PURE_ASCII_RE.test(tpl.document.meta.description)).toBe(true);
      }

      for (const obj of tpl.document.objects) {
        expect(PURE_ASCII_RE.test(obj.name), `Non-ASCII obj.name in ${tpl.id}: ${obj.name}`).toBe(true);
        if (obj.type === "text") {
          expect(
            PURE_ASCII_RE.test(obj.props.content),
            `Non-ASCII text content in ${tpl.id}: ${obj.props.content}`,
          ).toBe(true);
        }
        if (obj.type === "brace") {
          expect(
            PURE_ASCII_RE.test(obj.props.label),
            `Non-ASCII brace label in ${tpl.id}: ${obj.props.label}`,
          ).toBe(true);
        }
      }

      for (const step of tpl.document.timeline) {
        if (step.label) {
          expect(
            PURE_ASCII_RE.test(step.label),
            `Non-ASCII step.label in ${tpl.id}: ${step.label}`,
          ).toBe(true);
        }
      }

      const compiled = compileScene(tpl.document, { latexAvailable: true });
      expect(compiled.hasErrors).toBe(false);
      expect(compiled.diagnostics).toHaveLength(0);
      expect(
        PURE_ASCII_RE.test(compiled.code),
        `Non-ASCII compiled Python for English template ${tpl.id}`,
      ).toBe(true);
    }
  });

  it("every examples/templates/*.json file parses cleanly and matches its built-in template", () => {
    for (const tpl of BUILTIN_TEMPLATES) {
      const jsonObj = EXAMPLE_JSON_BY_ID[tpl.id];
      expect(jsonObj, `Missing example JSON for ${tpl.id}`).toBeDefined();

      const parsed = parseSceneDocument(JSON.stringify(jsonObj));
      expect(parsed.ok, `Example JSON ${tpl.id}.json failed validation`).toBe(true);
      if (parsed.ok) {
        const compiled = compileScene(parsed.data);
        expect(compiled.hasErrors).toBe(false);
        expect(compiled.diagnostics).toHaveLength(0);
        expect(compiled.code).toBe(compileScene(tpl.document).code);
      }
    }
  });

  it("ships a valid neutral-ID Draft 2020-12 JSON Schema in schema/scene.v1.schema.json", () => {
    expect(sceneSchemaJson.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
    expect(sceneSchemaJson.$id).toBe("urn:manim-stage:scene:v1");
    expect(sceneSchemaJson.title).toContain("ManimStage SceneDocument v1.0");
    expect(sceneSchemaJson.required).toEqual([
      "schemaVersion",
      "meta",
      "settings",
      "objects",
      "timeline",
    ]);
  });
});
