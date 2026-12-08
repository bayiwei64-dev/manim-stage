import katex from "katex";
import type { SceneDocument, SceneObject } from "../../../core";
import type { SelectionTarget } from "../../../store/useWorkbenchStore";
import type { RenderedLatex } from "./types";

export function renderLatexSafe(
  latex: string,
  displayMode = true
): RenderedLatex {
  const trimmed = latex.trim();
  if (!trimmed) return { ok: true, html: "" };
  try {
    const html = katex.renderToString(trimmed, {
      displayMode,
      throwOnError: true,
      strict: false,
    });
    return { ok: true, html };
  } catch {
    return { ok: false, raw: trimmed };
  }
}

/**
 * Pre-renders KaTeX HTML for all `math_tex` and LaTeX `brace` labels so 60fps
 * dragging never re-parses KaTeX on every pointermove frame.
 */
export function buildKatexCache(
  objects: SceneObject[],
  overlayMode: boolean
): Map<string, RenderedLatex> {
  const cache = new Map<string, RenderedLatex>();
  if (overlayMode) return cache;
  for (const obj of objects) {
    if (obj.type === "math_tex") {
      cache.set(obj.id, renderLatexSafe(obj.props.latex, true));
    } else if (
      obj.type === "brace" &&
      obj.props.labelIsLatex &&
      obj.props.label?.trim()
    ) {
      cache.set(obj.id, renderLatexSafe(obj.props.label, false));
    }
  }
  return cache;
}

/**
 * Deduplicates overlapping `TransformMatchingTex` sibling formulas on the static
 * layout canvas: within each morph chain, keeps only the actively selected member
 * (or the chain's initial source formula when none is selected) visible.
 */
export function computeHiddenMorphIds(
  document: SceneDocument,
  byId: Map<string, SceneObject>,
  selectedObjectId: string | null,
  selection: SelectionTarget,
  compact: boolean,
  overlayMode: boolean
): Set<string> {
  const hidden = new Set<string>();
  const adj = new Map<string, Set<string>>();
  const hasIncoming = new Set<string>();

  for (const step of document.timeline) {
    if (step.kind !== "play") continue;
    for (const act of step.actions) {
      if (act.type !== "transform_matching_tex") continue;
      const fromId = act.objectId;
      const toId =
        typeof act.params?.toObjectId === "string" ? act.params.toObjectId : "";
      if (!fromId || !toId || fromId === toId) continue;
      if (!byId.has(fromId) || !byId.has(toId)) continue;
      if (!adj.has(fromId)) adj.set(fromId, new Set());
      if (!adj.has(toId)) adj.set(toId, new Set());
      adj.get(fromId)!.add(toId);
      adj.get(toId)!.add(fromId);
      hasIncoming.add(toId);
    }
  }

  if (adj.size === 0) return hidden;

  const orderIdx = new Map<string, number>(
    document.objects.map((o, idx) => [o.id, idx])
  );

  let preferredId: string | null = null;
  if (!compact && !overlayMode) {
    if (selectedObjectId) {
      const selObj = byId.get(selectedObjectId);
      if (adj.has(selectedObjectId)) {
        preferredId = selectedObjectId;
      } else if (
        selObj &&
        (selObj.type === "surrounding_rectangle" || selObj.type === "brace") &&
        adj.has(selObj.props.targetId)
      ) {
        preferredId = selObj.props.targetId;
      }
    } else if (selection.kind === "action") {
      const st = document.timeline.find(
        (s) => s.kind === "play" && s.id === selection.stepId
      );
      if (st && st.kind === "play") {
        const act = st.actions.find((a) => a.id === selection.actionId);
        if (act) {
          const toId =
            act.type === "transform_matching_tex" &&
            typeof act.params?.toObjectId === "string"
              ? act.params.toObjectId
              : null;
          if (toId && adj.has(toId)) {
            preferredId = toId;
          } else if (adj.has(act.objectId)) {
            preferredId = act.objectId;
          }
        }
      }
    }
  }

  const visited = new Set<string>();
  for (const startId of adj.keys()) {
    if (visited.has(startId)) continue;
    const component: string[] = [];
    const queue: string[] = [startId];
    visited.add(startId);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      component.push(cur);
      for (const nxt of adj.get(cur) ?? []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }
    if (component.length < 2) continue;

    component.sort((a, b) => (orderIdx.get(a) ?? 0) - (orderIdx.get(b) ?? 0));
    let activeId: string | null = null;
    if (preferredId && component.includes(preferredId)) {
      activeId = preferredId;
    } else {
      activeId = component.find((id) => !hasIncoming.has(id)) ?? component[0];
    }

    for (const id of component) {
      if (id !== activeId) {
        hidden.add(id);
      }
    }
  }

  return hidden;
}
