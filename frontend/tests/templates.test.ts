import { describe, expect, it } from "vitest";
import eulerShortsJson from "../../examples/templates/euler-shorts.json";
import geometryBasicsJson from "../../examples/templates/geometry-basics.json";
import numberLineIntervalJson from "../../examples/templates/number-line-interval.json";
import pythagoreanProofJson from "../../examples/templates/pythagorean-proof.json";
import quadraticExplorerJson from "../../examples/templates/quadratic-explorer.json";
import sineDerivativeJson from "../../examples/templates/sine-derivative.json";
import tangentAnalysisJson from "../../examples/templates/tangent-analysis.json";
import sceneSchemaJson from "../../schema/scene.v1.schema.json";
import { compileScene, parseSceneDocument } from "../src/core";
import { BUILTIN_TEMPLATES, DEFAULT_TEMPLATE_ID, getTemplateById } from "../src/templates";

const EXAMPLE_JSON_BY_ID: Record<string, unknown> = {
  "geometry-basics": geometryBasicsJson,
  "quadratic-explorer": quadraticExplorerJson,
  "tangent-analysis": tangentAnalysisJson,
  "number-line-interval": numberLineIntervalJson,
  "sine-derivative": sineDerivativeJson,
  "pythagorean-proof": pythagoreanProofJson,
  "euler-shorts": eulerShortsJson,
};

describe("Built-in teaching templates & example JSONs", () => {
  it("provides 7 curated templates with a zero-LaTeX default template", () => {
    expect(BUILTIN_TEMPLATES).toHaveLength(7);
    expect(DEFAULT_TEMPLATE_ID).toBe("geometry-basics");

    const def = getTemplateById(DEFAULT_TEMPLATE_ID);
    expect(def).toBeDefined();
    expect(def!.requiresLatex).toBe(false);

    // Ensure getTemplateById returns an independent clone
    const def2 = getTemplateById(DEFAULT_TEMPLATE_ID)!;
    def!.document.meta.title = "MUTATED";
    expect(def2.document.meta.title).not.toBe("MUTATED");

    // Ensure vertical 9:16 showcase template is included
    const shorts = getTemplateById("euler-shorts");
    expect(shorts).toBeDefined();
    expect(shorts!.document.settings.aspectRatio).toBe("9:16");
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

      // Zero-LaTeX templates must also compile cleanly with zero warnings when latexAvailable=false
      if (!tpl.requiresLatex) {
        const basicCompiled = compileScene(tpl.document, { latexAvailable: false });
        expect(basicCompiled.hasErrors).toBe(false);
        expect(basicCompiled.diagnostics).toHaveLength(0);
        expect(basicCompiled.requiresLatex).toBe(false);
      }
    }
  });

  it("every examples/templates/*.json file parses cleanly and matches its built-in template", () => {
    for (const tpl of BUILTIN_TEMPLATES) {
      const jsonObj = EXAMPLE_JSON_BY_ID[tpl.id];
      expect(jsonObj, `Missing example JSON for ${tpl.id}`).toBeDefined();

      // Verify both object and serialized JSON string round-trip cleanly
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

  it("ships a valid Draft 2020-12 JSON Schema in schema/scene.v1.schema.json", () => {
    expect(sceneSchemaJson.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
    expect(sceneSchemaJson.title).toContain("SceneDocument v1.0");
    expect(sceneSchemaJson.required).toEqual([
      "schemaVersion",
      "meta",
      "settings",
      "objects",
      "timeline",
    ]);
  });
});
