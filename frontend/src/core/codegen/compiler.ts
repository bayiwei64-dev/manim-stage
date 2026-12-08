/**
 * Scene JSON -> idiomatic Manim CE Python compiler.
 *
 * Pipeline: SceneDocument -> validateScene() -> emit objects & timeline -> { code, sourceMap, diagnostics }.
 *
 * Design decisions ("why"):
 * - **Zero marker comments in generated `.py`:** We NEVER inject `# @id:...` or tool metadata
 *   tags into the emitted Python file. Line-to-node mapping is recorded out-of-band in `SourceMap`
 *   via `BodyBuilder` (then shifted by `header.length`) so exported `.py` files stay 100% clean,
 *   idiomatic `from manim import *` scripts with zero vendor lock-in.
 * - **Top-level vs lazy emission:** Annotations like `SurroundingRectangle` / `Brace` use
 *   `emitTiming: "lazy"` so they are constructed immediately before their first timeline action,
 *   after any `TransformMatchingTex` target formulas they wrap have been positioned.
 * - **State-safe single-step preview:** `previewStepId` emits `self.next_section(skip_animations=...)`
 *   instead of deleting earlier steps so object state/positions remain faithful to the full scene.
 */
import { getFrameBounds } from "../helpers/frameBounds";
import type {
  CompileOptions,
  CompileResult,
  Diagnostic,
  PlayStep,
  SceneDocument,
  SceneObject,
  SourceMapEntry,
  TimelineAction,
  TimelineStep,
} from "../ir/types";
import {
  animationRegistry,
  doesObjectRequireLatex,
  objectRegistry,
} from "../registry";
import {
  pyNumber,
  pyRateFunc,
  pyString,
  sanitizeIdentifier,
  sanitizeSceneClassName,
} from "./pyFormat";
import { validateScene } from "./validator";

const INDENT = "        ";

const TANGENT_HELPER_LINES: string[] = [
  "def _build_tangent_line(axes, curve, x_val, length=2.4, eps=1e-3, dashed=False, dash_length=0.12, **kwargs):",
  "    x_c = float(np.clip(x_val, curve.t_min, curve.t_max))",
  "    x_l = float(np.clip(x_c - eps, curve.t_min, curve.t_max))",
  "    x_r = float(np.clip(x_c + eps, curve.t_min, curve.t_max))",
  "    p = axes.i2gp(x_c, curve)",
  "    if x_r <= x_l:",
  "        vec = RIGHT",
  "    else:",
  "        diff = axes.i2gp(x_r, curve) - axes.i2gp(x_l, curve)",
  "        norm = float(np.linalg.norm(diff))",
  "        vec = diff / norm if norm > 1e-9 else RIGHT",
  "    start = p - vec * (length / 2)",
  "    end = p + vec * (length / 2)",
  "    if dashed:",
  "        return DashedLine(start, end, dash_length=dash_length, **kwargs)",
  "    return Line(start, end, **kwargs)",
];

class BodyBuilder {
  readonly lines: string[] = [];
  readonly entries: SourceMapEntry[] = [];

  nextLine(): number {
    return this.lines.length + 1;
  }

  push(line: string): number {
    this.lines.push(line);
    return this.lines.length;
  }

  pushIndented(line: string): number {
    return this.push(`${INDENT}${line}`);
  }

  pushBlank(): void {
    if (this.lines.length > 0 && this.lines[this.lines.length - 1] !== "") {
      this.lines.push("");
    }
  }

  record(entry: SourceMapEntry): void {
    this.entries.push(entry);
  }
}

function collectActionLazyDeps(
  action: TimelineAction,
  lazyMap: Map<string, SceneObject>,
  emittedLazy: Set<string>,
  result: SceneObject[],
  visiting: Set<string>,
): void {
  const visit = (id: string) => {
    if (!id || emittedLazy.has(id) || visiting.has(id)) {
      return;
    }
    const lazyObj = lazyMap.get(id);
    if (!lazyObj) {
      return;
    }
    visiting.add(id);
    const deps = objectRegistry[lazyObj.type].getDependencies(lazyObj);
    for (const depId of deps) {
      visit(depId);
    }
    visiting.delete(id);
    if (!emittedLazy.has(id) && !result.some((item) => item.id === id)) {
      result.push(lazyObj);
    }
  };

  visit(action.objectId);
  if (typeof action.params.toObjectId === "string") {
    visit(action.params.toObjectId);
  }
}

function stepHasEmittableContent(
  step: TimelineStep,
  resolveObject: (id: string) => SceneObject | undefined,
  resolveVarName: (id: string) => string | undefined,
): boolean {
  if (step.disabled) {
    return false;
  }
  if (step.kind === "wait") {
    return true;
  }
  return step.actions.some((action) => {
    const obj = resolveObject(action.objectId);
    const varName = resolveVarName(action.objectId);
    const animDesc = animationRegistry[action.type];
    return Boolean(obj && varName && animDesc);
  });
}

/**
 * Deterministic compiler from SceneDocument IR -> clean, idiomatic Manim CE Python code,
 * out-of-band 1-based SourceMap, diagnostics, and LaTeX capability flag.
 */
export function compileScene(
  doc: SceneDocument,
  options?: CompileOptions,
): CompileResult {
  const latexAvailable = options?.latexAvailable ?? true;
  const includeComments = options?.includeComments ?? true;
  const omitBackgroundColor = options?.omitBackgroundColor ?? false;
  const previewStepId = options?.previewStepId;

  const validation = validateScene(doc);
  const diagnostics: Diagnostic[] = [...validation.diagnostics];

  const objectMap = new Map<string, SceneObject>();
  for (const obj of doc.objects) {
    if (!objectMap.has(obj.id)) {
      objectMap.set(obj.id, obj);
    }
  }

  // Assign deterministic, collision-free Python variable names to every object
  const usedVarNames = new Set<string>();
  const varNameMap = new Map<string, string>();
  for (const obj of doc.objects) {
    const desc = objectRegistry[obj.type];
    const fallback = desc?.defaultVarPrefix ?? "obj";
    const safeVar = sanitizeIdentifier(obj.varName || fallback, fallback, usedVarNames);
    varNameMap.set(obj.id, safeVar);
  }

  const resolveVarName = (objectId: string): string | undefined =>
    varNameMap.get(objectId);
  const resolveObject = (objectId: string): SceneObject | undefined =>
    objectMap.get(objectId);

  let usesNumpy = false;
  let needsTangentHelper = false;
  const markUsesNumpy = () => {
    usesNumpy = true;
  };
  const markNeedsTangentHelper = () => {
    needsTangentHelper = true;
  };
  const addDiagnostic = (d: Diagnostic) => {
    diagnostics.push(d);
  };

  const body = new BodyBuilder();

  // Settings block (omitted when rendering transparent media)
  if (!omitBackgroundColor) {
    const settingsStart = body.nextLine();
    body.pushIndented(
      `self.camera.background_color = ${pyString(doc.settings.backgroundColor)}`,
    );
    const settingsEnd = body.lines.length;
    body.record({
      kind: "settings",
      id: "settings",
      startLine: settingsStart,
      endLine: settingsEnd,
    });
  }

  const emitObject = (obj: SceneObject): void => {
    const descriptor = objectRegistry[obj.type];
    if (!descriptor) {
      return;
    }
    const varName = varNameMap.get(obj.id) ?? "obj";
    const emittedLines = descriptor.emitConstruction(obj, {
      varName,
      resolveVarName,
      resolveObject,
      latexAvailable,
      defaultFont: doc.settings.defaultFont,
      markUsesNumpy,
      markNeedsTangentHelper,
      addDiagnostic,
    });
    if (emittedLines.length === 0) {
      return;
    }
    const startLine = body.nextLine();
    for (const line of emittedLines) {
      body.pushIndented(line);
    }
    const endLine = body.lines.length;
    body.record({
      kind: "object",
      id: obj.id,
      startLine,
      endLine,
    });
  };

  // Resolve active emitted timeline steps (and optional previewStepId truncation)
  const activeEmittedSteps = doc.timeline.filter((step) =>
    stepHasEmittableContent(step, resolveObject, resolveVarName),
  );

  let previewTargetIndex = -1;
  let stepsToEmit = activeEmittedSteps;
  if (previewStepId) {
    const foundIdx = activeEmittedSteps.findIndex((s) => s.id === previewStepId);
    if (foundIdx !== -1) {
      previewTargetIndex = foundIdx;
      stepsToEmit = activeEmittedSteps.slice(0, foundIdx + 1);
    }
  }

  // Pre-scan which lazy objects are referenced by emitted timeline steps
  const lazyMap = new Map<string, SceneObject>();
  for (const lazyObj of validation.lazyObjects) {
    lazyMap.set(lazyObj.id, lazyObj);
  }

  const referencedLazyIds = new Set<string>();
  const scanLazyRefs = (id: string, visiting = new Set<string>()) => {
    if (!id || referencedLazyIds.has(id) || visiting.has(id)) {
      return;
    }
    const lazyObj = lazyMap.get(id);
    if (!lazyObj) {
      return;
    }
    visiting.add(id);
    referencedLazyIds.add(id);
    for (const depId of objectRegistry[lazyObj.type].getDependencies(lazyObj)) {
      scanLazyRefs(depId, visiting);
    }
  };

  for (const step of stepsToEmit) {
    if (step.kind !== "play") {
      continue;
    }
    for (const action of step.actions) {
      scanLazyRefs(action.objectId);
      if (typeof action.params.toObjectId === "string") {
        scanLazyRefs(action.params.toObjectId);
      }
    }
  }

  // If previewStepId truncated the timeline, don't dump future-only lazy objects at top
  const allTimelineReferencedLazyIds = new Set<string>();
  if (previewTargetIndex !== -1) {
    for (const step of activeEmittedSteps) {
      if (step.kind !== "play") continue;
      for (const action of step.actions) {
        const visitAll = (id: string, v = new Set<string>()) => {
          if (!id || allTimelineReferencedLazyIds.has(id) || v.has(id)) return;
          const lazyObj = lazyMap.get(id);
          if (!lazyObj) return;
          v.add(id);
          allTimelineReferencedLazyIds.add(id);
          for (const depId of objectRegistry[lazyObj.type].getDependencies(lazyObj)) {
            visitAll(depId, v);
          }
        };
        visitAll(action.objectId);
        if (typeof action.params.toObjectId === "string") {
          visitAll(action.params.toObjectId);
        }
      }
    }
  }

  const unreferencedLazy = validation.lazyObjects.filter((obj) =>
    previewTargetIndex !== -1
      ? !allTimelineReferencedLazyIds.has(obj.id)
      : !referencedLazyIds.has(obj.id),
  );

  // Objects section
  if (validation.topOrder.length > 0 || unreferencedLazy.length > 0) {
    body.pushBlank();
    if (includeComments) {
      body.pushIndented("# Objects");
    }
    for (let i = 0; i < validation.topOrder.length; i += 1) {
      if (i > 0) {
        body.pushBlank();
      }
      emitObject(validation.topOrder[i]);
    }
    for (const lazyObj of unreferencedLazy) {
      body.pushBlank();
      emitObject(lazyObj);
    }
  }

  // Timeline section
  const emittedLazy = new Set<string>(unreferencedLazy.map((o) => o.id));
  const injectNextSection = previewTargetIndex > 0;

  if (stepsToEmit.length > 0) {
    body.pushBlank();
    if (includeComments) {
      body.pushIndented("# Timeline");
    }

    if (injectNextSection) {
      body.pushIndented("self.next_section(skip_animations=True)");
    }

    for (let idx = 0; idx < stepsToEmit.length; idx += 1) {
      const step = stepsToEmit[idx];

      if (injectNextSection && idx === previewTargetIndex) {
        body.pushIndented("self.next_section(skip_animations=False)");
      }

      if (step.kind === "wait") {
        const line = body.pushIndented(`self.wait(${pyNumber(step.duration)})`);
        body.record({
          kind: "step",
          id: step.id,
          startLine: line,
          endLine: line,
        });
        continue;
      }

      // Emit any lazy objects needed for this PlayStep right before it executes
      const pendingLazy: SceneObject[] = [];
      for (const action of step.actions) {
        collectActionLazyDeps(
          action,
          lazyMap,
          emittedLazy,
          pendingLazy,
          new Set<string>(),
        );
      }
      for (const lazyObj of pendingLazy) {
        emitObject(lazyObj);
        emittedLazy.add(lazyObj.id);
      }

      emitPlayStep(step, body, {
        resolveVarName,
        resolveObject,
        addDiagnostic,
      });
    }
  } else if (body.lines.length === 0) {
    // Ensure construct(self) is always syntactically valid Python even on empty transparent scenes
    body.pushIndented("pass");
  }

  // Determine whether the generated code actually requires LaTeX
  const requiresLatex = doc.objects.some((obj) => {
    if (
      !latexAvailable &&
      (obj.type === "axes" || obj.type === "number_line" || obj.type === "brace")
    ) {
      return false;
    }
    return doesObjectRequireLatex(obj);
  });

  if (!latexAvailable && requiresLatex) {
    for (const obj of doc.objects) {
      if (obj.type === "math_tex") {
        diagnostics.push({
          severity: "warning",
          code: "LATEX_REQUIRED_UNAVAILABLE",
          nodeId: obj.id,
          message: `公式「${obj.name}」依赖 LaTeX，当前环境未检测到 LaTeX，渲染时请先安装 LaTeX 或改用免 LaTeX 的「文字标题」。`,
          messageEn: `Formula "${obj.name}" requires LaTeX, which is not installed in the current environment. Install LaTeX or use a Text block instead.`,
        });
      }
    }
  }

  // Build final file header and shift relative sourceMap line numbers
  const sceneClassName = sanitizeSceneClassName(
    doc.settings.sceneClassName,
    "GeneratedScene",
  );

  const header: string[] = ["from manim import *"];
  if (usesNumpy) {
    header.push("import numpy as np");
  }
  if (doc.settings.aspectRatio !== "16:9") {
    const bounds = getFrameBounds(doc.settings.aspectRatio);
    header.push("");
    if (includeComments) {
      // Emit a square-pixel CLI flag hint instead of hardcoding `config.pixel_width`,
      // which would override ManimStage's `--resolution` flag during preview/HD renders.
      if (doc.settings.aspectRatio === "9:16") {
        header.push(
          `# Portrait 9:16 (run standalone: manim -pql -r 480,854 scene.py ${sceneClassName})`,
        );
      } else {
        header.push(
          `# Square 1:1 (run standalone: manim -pql -r 600,600 scene.py ${sceneClassName})`,
        );
      }
    }
    header.push(`config.frame_width = ${pyNumber(bounds.width)}`);
    header.push(`config.frame_height = ${pyNumber(bounds.height)}`);
  }
  if (needsTangentHelper) {
    header.push("");
    header.push("");
    header.push(...TANGENT_HELPER_LINES);
  }
  header.push("");
  header.push("");
  header.push(`class ${sceneClassName}(Scene):`);
  header.push("    def construct(self):");

  const offset = header.length;
  const sourceMap: SourceMapEntry[] = body.entries.map((entry) => ({
    ...entry,
    startLine: entry.startLine + offset,
    endLine: entry.endLine + offset,
  }));

  const code = [...header, ...body.lines].join("\n") + "\n";
  const hasErrors = diagnostics.some((d) => d.severity === "error");

  return {
    code,
    sourceMap,
    diagnostics,
    requiresLatex,
    hasErrors,
  };
}

function emitPlayStep(
  step: PlayStep,
  body: BodyBuilder,
  helpers: {
    resolveVarName: (id: string) => string | undefined;
    resolveObject: (id: string) => SceneObject | undefined;
    addDiagnostic: (d: Diagnostic) => void;
  },
): void {
  const validActions = step.actions.filter((action) => {
    const obj = helpers.resolveObject(action.objectId);
    const varName = helpers.resolveVarName(action.objectId);
    const animDesc = animationRegistry[action.type];
    return Boolean(obj && varName && animDesc);
  });

  if (validActions.length === 0) {
    return;
  }

  const firstRunTime = validActions[0].runTime;
  const firstEasing = validActions[0].easing;
  const allSameRunTime = validActions.every((a) => a.runTime === firstRunTime);
  const allSameEasing = validActions.every((a) => a.easing === firstEasing);
  const useStepLevelTiming = allSameRunTime && allSameEasing;

  const renderActionExpr = (action: TimelineAction): string => {
    const obj = helpers.resolveObject(action.objectId)!;
    const varName = helpers.resolveVarName(action.objectId)!;
    const animDesc = animationRegistry[action.type];

    const extraKwargs: string[] = [];
    if (!useStepLevelTiming) {
      extraKwargs.push(`run_time=${pyNumber(action.runTime)}`);
      if (action.easing !== "smooth") {
        extraKwargs.push(`rate_func=${pyRateFunc(action.easing)}`);
      }
    }

    return animDesc.emitAnimation(action, {
      targetVarName: varName,
      targetObject: obj,
      resolveVarName: helpers.resolveVarName,
      resolveObject: helpers.resolveObject,
      extraKwargs,
      addDiagnostic: helpers.addDiagnostic,
    });
  };

  if (validActions.length === 1) {
    const action = validActions[0];
    const expr = renderActionExpr(action);
    const playArgs: string[] = [expr];
    if (useStepLevelTiming) {
      playArgs.push(`run_time=${pyNumber(firstRunTime)}`);
      if (firstEasing !== "smooth") {
        playArgs.push(`rate_func=${pyRateFunc(firstEasing)}`);
      }
    }
    const line = body.pushIndented(`self.play(${playArgs.join(", ")})`);
    body.record({
      kind: "step",
      id: step.id,
      startLine: line,
      endLine: line,
    });
    body.record({
      kind: "action",
      id: action.id,
      stepId: step.id,
      startLine: line,
      endLine: line,
    });
    return;
  }

  const stepStartLine = body.pushIndented("self.play(");
  for (const action of validActions) {
    const expr = renderActionExpr(action);
    const actLine = body.pushIndented(`    ${expr},`);
    body.record({
      kind: "action",
      id: action.id,
      stepId: step.id,
      startLine: actLine,
      endLine: actLine,
    });
  }
  if (useStepLevelTiming) {
    body.pushIndented(`    run_time=${pyNumber(firstRunTime)},`);
    if (firstEasing !== "smooth") {
      body.pushIndented(`    rate_func=${pyRateFunc(firstEasing)},`);
    }
  }
  const stepEndLine = body.pushIndented(")");

  body.record({
    kind: "step",
    id: step.id,
    startLine: stepStartLine,
    endLine: stepEndLine,
  });
}
