import { describe, expect, it } from "vitest";
import {
  ANIMATION_LIST,
  OBJECT_LIST,
  compileScene,
  estimateRenderSeconds,
  getActiveVisualObjectIdsAtEnd,
  getEmittedStepIds,
  getVisibleObjectIdsAfterStep,
  parseRenderingStepIndex,
  type AnimationType,
  type EasingType,
  type ObjectType,
  type SceneDocument,
} from "../src/core";
import { BUILTIN_TEMPLATES, getTemplateById } from "../src/templates";
import {
  ANIM_FRIENDLY_NAMES,
  BLOCK_FRIENDLY_NAMES,
  EASING_FRIENDLY_LABELS,
  MESSAGES,
  getFriendlyAnimName,
  getFriendlyBlockName,
  getFriendlyEasingLabel,
} from "../src/i18n/messages";

describe("getVisibleObjectIdsAfterStep", () => {
  it("matches getActiveVisualObjectIdsAtEnd on the final step of all 8 built-in templates", () => {
    expect(BUILTIN_TEMPLATES).toHaveLength(8);
    for (const tpl of BUILTIN_TEMPLATES) {
      const doc = tpl.document;
      const expected = getActiveVisualObjectIdsAtEnd(doc);
      const lastIdx = doc.timeline.length - 1;
      const lastStepId = doc.timeline[lastIdx].id;

      expect(getVisibleObjectIdsAfterStep(doc, lastIdx)).toEqual(expected);
      expect(getVisibleObjectIdsAfterStep(doc, lastStepId)).toEqual(expected);
    }
  });

  it("tracks enter, morph_replace, keep-on-unborn, exit, disabled, wait, and ValueTracker accurately", () => {
    const doc: SceneDocument = {
      schemaVersion: "1.0",
      meta: { id: "vis-test", title: "Visibility Test" },
      settings: {
        sceneClassName: "VisTestScene",
        backgroundColor: "#0F172A",
        aspectRatio: "16:9",
      },
      objects: [
        {
          id: "tracker",
          name: "t",
          varName: "t",
          type: "value_tracker",
          style: { color: "#A78BFA", opacity: 1 },
          props: { initialValue: 0, min: -2, max: 2, step: 0.1 },
        },
        {
          id: "eq_1",
          name: "Formula 1",
          varName: "eq_1",
          type: "math_tex",
          placement: { mode: "coordinates", x: 0, y: 0 },
          style: { color: "#FFFFFF", opacity: 1 },
          props: { latex: "x = 1", fontSize: 40, substringsToIsolate: ["x", "="] },
        },
        {
          id: "eq_2",
          name: "Formula 2",
          varName: "eq_2",
          type: "math_tex",
          placement: { mode: "coordinates", x: 0, y: 0 },
          style: { color: "#FACC15", opacity: 1 },
          props: { latex: "x = 2", fontSize: 40, substringsToIsolate: ["x", "="] },
        },
        {
          id: "circle_unborn_keep",
          name: "Circle",
          varName: "c1",
          type: "circle",
          placement: { mode: "coordinates", x: 2, y: 0 },
          style: { color: "#38BDF8", opacity: 1 },
          props: { radius: 1, fillOpacity: 0.2, strokeWidth: 4 },
        },
      ],
      timeline: [
        {
          id: "s1",
          kind: "play",
          label: "Write eq_1",
          actions: [
            {
              id: "a1",
              objectId: "eq_1",
              type: "write",
              runTime: 1,
              easing: "smooth",
              params: {},
            },
          ],
        },
        {
          id: "s2_disabled",
          kind: "play",
          label: "Disabled fade out",
          disabled: true,
          actions: [
            {
              id: "a2",
              objectId: "eq_1",
              type: "fade_out",
              runTime: 0.5,
              easing: "smooth",
              params: { shift: "NONE", shiftDistance: 0.5 },
            },
          ],
        },
        {
          id: "s3_wait",
          kind: "wait",
          label: "Pause",
          duration: 0.5,
        },
        {
          id: "s4_morph",
          kind: "play",
          label: "Morph eq_1 -> eq_2",
          actions: [
            {
              id: "a3",
              objectId: "eq_1",
              type: "transform_matching_tex",
              runTime: 1.2,
              easing: "smooth",
              params: { toObjectId: "eq_2" },
            },
          ],
        },
        {
          id: "s5_keep_unborn",
          kind: "play",
          label: "Indicate unborn circle",
          actions: [
            {
              id: "a4",
              objectId: "circle_unborn_keep",
              type: "indicate",
              runTime: 1,
              easing: "smooth",
              params: { color: "#FACC15", scaleFactor: 1.2 },
            },
          ],
        },
        {
          id: "s6_exit",
          kind: "play",
          label: "Fade out eq_2",
          actions: [
            {
              id: "a5",
              objectId: "eq_2",
              type: "fade_out",
              runTime: 0.8,
              easing: "smooth",
              params: { shift: "NONE", shiftDistance: 0.5 },
            },
          ],
        },
      ],
    };

    // Before step 0: no visual objects, ValueTracker active if includeNonVisual
    expect(getVisibleObjectIdsAfterStep(doc, -1)).toEqual([]);
    expect(
      getVisibleObjectIdsAfterStep(doc, -1, { includeNonVisual: true })
    ).toEqual(["tracker"]);

    // Unknown step ID returns []
    expect(getVisibleObjectIdsAfterStep(doc, "nonexistent")).toEqual([]);

    // After s1: eq_1 active
    expect(getVisibleObjectIdsAfterStep(doc, "s1")).toEqual(["eq_1"]);
    // After s2_disabled & s3_wait: unchanged
    expect(getVisibleObjectIdsAfterStep(doc, "s2_disabled")).toEqual(["eq_1"]);
    expect(getVisibleObjectIdsAfterStep(doc, "s3_wait")).toEqual(["eq_1"]);
    // After s4_morph: eq_1 replaced, eq_2 active
    expect(getVisibleObjectIdsAfterStep(doc, "s4_morph")).toEqual(["eq_2"]);
    // After s5_keep_unborn: keep on UNBORN visual object activates it
    expect(getVisibleObjectIdsAfterStep(doc, "s5_keep_unborn")).toEqual([
      "eq_2",
      "circle_unborn_keep",
    ]);
    // After s6_exit: eq_2 exited, circle remains
    expect(getVisibleObjectIdsAfterStep(doc, "s6_exit")).toEqual([
      "circle_unborn_keep",
    ]);
    expect(getVisibleObjectIdsAfterStep(doc, "s6_exit")).toEqual(
      getActiveVisualObjectIdsAtEnd(doc)
    );
  });
});

describe("getEmittedStepIds & parseRenderingStepIndex", () => {
  it("matches exact self.play + self.wait call count across all 8 built-in templates", () => {
    for (const tpl of BUILTIN_TEMPLATES) {
      const emitted = getEmittedStepIds(tpl.document);
      const compiled = compileScene(tpl.document, { latexAvailable: true });
      const callMatches = compiled.code.match(/\bself\.(play|wait)\(/g) ?? [];
      expect(emitted).toHaveLength(callMatches.length);
    }
  });

  it("skips disabled steps, empty play steps, and dangling-object play steps", () => {
    const doc = getTemplateById("geometry-basics")!.document;
    const modified: SceneDocument = {
      ...doc,
      timeline: [
        { ...doc.timeline[0], disabled: true },
        { id: "empty_play", kind: "play", label: "Empty", actions: [] },
        {
          id: "dangling_play",
          kind: "play",
          label: "Dangling",
          actions: [
            {
              id: "a_bad",
              objectId: "deleted_obj_id",
              type: "fade_in",
              runTime: 1,
              easing: "smooth",
              params: {},
            },
          ],
        },
        doc.timeline[1],
        { id: "w_ok", kind: "wait", label: "Pause", duration: 0.5 },
      ],
    };

    expect(getEmittedStepIds(modified)).toEqual([doc.timeline[1].id, "w_ok"]);
  });

  it("parses ZH and EN backend renderStage strings and maps them onto emittedStepIds", () => {
    const emitted = ["s1", "s2", "s3", "s4", "s5"];

    // Backend emits completed = N+1 when Animation N finishes -> active shot is min(completed+1, total)
    expect(
      parseRenderingStepIndex("正在渲染第 1/5 段动画...", emitted)
    ).toEqual({
      completed: 1,
      current: 2,
      total: 5,
      currentStepId: "s2",
      completedStepIds: ["s1"],
      queuedStepIds: ["s3", "s4", "s5"],
    });

    expect(
      parseRenderingStepIndex("Rendering animation 3/5...", emitted)
    ).toEqual({
      completed: 3,
      current: 4,
      total: 5,
      currentStepId: "s4",
      completedStepIds: ["s1", "s2", "s3"],
      queuedStepIds: ["s5"],
    });

    // Final animation clamps current to total
    expect(
      parseRenderingStepIndex("Rendering animation 5/5...", emitted)
    ).toEqual({
      completed: 5,
      current: 5,
      total: 5,
      currentStepId: "s5",
      completedStepIds: ["s1", "s2", "s3", "s4", "s5"],
      queuedStepIds: [],
    });

    // Works without emittedStepIds (1-arg call)
    expect(parseRenderingStepIndex("正在渲染第 2/4 幕…")).toEqual({
      completed: 2,
      current: 3,
      total: 4,
      currentStepId: null,
      completedStepIds: [],
      queuedStepIds: [],
    });
  });

  it("falls back cleanly to null on non-step stages, mismatches, invalid fractions, or transient previews", () => {
    const emitted = ["s1", "s2", "s3"];
    expect(parseRenderingStepIndex("", emitted)).toBeNull();
    expect(parseRenderingStepIndex("Muxing MP4 video...", emitted)).toBeNull();
    expect(
      parseRenderingStepIndex("正在排版 LaTeX 数学公式...", emitted)
    ).toBeNull();
    // Length mismatch (e.g. free-edited code)
    expect(
      parseRenderingStepIndex("Rendering animation 1/5...", emitted)
    ).toBeNull();
    // Transient step preview hides shot index
    expect(
      parseRenderingStepIndex("Rendering animation 1/3...", emitted, {
        isTransientStepRender: true,
      })
    ).toBeNull();
    // Out-of-bounds fractions
    expect(parseRenderingStepIndex("0/3", emitted)).toBeNull();
    expect(parseRenderingStepIndex("4/3", emitted)).toBeNull();
    expect(parseRenderingStepIndex("1/0")).toBeNull();
  });
});

describe("estimateRenderSeconds", () => {
  it("returns null when total duration is 0", () => {
    expect(estimateRenderSeconds(0, "hd1080")).toBeNull();
    const emptyDoc: SceneDocument = {
      schemaVersion: "1.0",
      meta: { id: "e", title: "Empty" },
      settings: {
        sceneClassName: "EmptyScene",
        backgroundColor: "#0F172A",
        aspectRatio: "16:9",
      },
      objects: [],
      timeline: [],
    };
    expect(estimateRenderSeconds(emptyDoc, "preview", "mp4")).toBeNull();
  });

  it("reuses lastRenderDurationMs only when lastRenderQuality matches effective quality", () => {
    expect(estimateRenderSeconds(6.8, "hd1080", 18400, "hd1080")).toBe(18);
    expect(estimateRenderSeconds(6.8, "hd1080", 18400, "preview")).toBe(
      Math.round(6.8 * 6 + 5)
    );
  });

  it("applies quality multipliers and format adjustments cleanly for document inputs", () => {
    const calc = getTemplateById("calculus-dynamic")!.document;
    const estDraft = estimateRenderSeconds(calc, "draft", "mp4")!;
    const estPreview = estimateRenderSeconds(calc, "preview", "mp4")!;
    const est720 = estimateRenderSeconds(calc, "hd720", "mp4")!;
    const est1080 = estimateRenderSeconds(calc, "hd1080", "mp4")!;
    expect(estDraft).toBeLessThan(estPreview);
    expect(estPreview).toBeLessThan(est720);
    expect(est720).toBeLessThan(est1080);

    // GIF caps hd1080 to hd720
    expect(estimateRenderSeconds(calc, "hd1080", "gif")).toBe(
      estimateRenderSeconds(calc, "hd720", "gif")
    );
    // PNG floors draft to preview
    expect(estimateRenderSeconds(calc, "draft", "png_t")).toBe(
      estimateRenderSeconds(calc, "preview", "png_t")
    );
  });
});

describe("Concept A i18n keys & exhaustive friendly-name maps", () => {
  it("keeps MESSAGES.en and MESSAGES.zh keys in 100% parity", () => {
    const enKeys = Object.keys(MESSAGES.en).sort();
    const zhKeys = Object.keys(MESSAGES.zh).sort();
    expect(zhKeys).toEqual(enKeys);
  });

  it("exhaustively covers all 14 blocks, 13 animations, and 5 easings in zh and en", () => {
    expect(OBJECT_LIST).toHaveLength(14);
    for (const desc of OBJECT_LIST) {
      const objType = desc.type as ObjectType;
      expect(BLOCK_FRIENDLY_NAMES.zh[objType].length).toBeGreaterThan(0);
      expect(BLOCK_FRIENDLY_NAMES.en[objType].length).toBeGreaterThan(0);
      expect(getFriendlyBlockName(objType, "zh")).toBe(
        BLOCK_FRIENDLY_NAMES.zh[objType]
      );
      expect(getFriendlyBlockName(objType, "en")).toBe(
        BLOCK_FRIENDLY_NAMES.en[objType]
      );
    }

    expect(ANIMATION_LIST).toHaveLength(13);
    for (const desc of ANIMATION_LIST) {
      const animType = desc.type as AnimationType;
      expect(ANIM_FRIENDLY_NAMES.zh[animType].length).toBeGreaterThan(0);
      expect(ANIM_FRIENDLY_NAMES.en[animType].length).toBeGreaterThan(0);
      expect(getFriendlyAnimName(animType, "zh")).toBe(
        ANIM_FRIENDLY_NAMES.zh[animType]
      );
      expect(getFriendlyAnimName(animType, "en")).toBe(
        ANIM_FRIENDLY_NAMES.en[animType]
      );
    }

    const easings: EasingType[] = [
      "linear",
      "smooth",
      "rush_from",
      "rush_into",
      "there_and_back",
    ];
    for (const e of easings) {
      expect(EASING_FRIENDLY_LABELS.zh[e].length).toBeGreaterThan(0);
      expect(EASING_FRIENDLY_LABELS.en[e].length).toBeGreaterThan(0);
      expect(getFriendlyEasingLabel(e, "zh")).toBe(EASING_FRIENDLY_LABELS.zh[e]);
      expect(getFriendlyEasingLabel(e, "en")).toBe(EASING_FRIENDLY_LABELS.en[e]);
    }
  });
});
