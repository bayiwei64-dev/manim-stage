import type { Diagnostic, SceneObject } from "../../ir/types";
import { objectRegistry } from "../../registry";

/**
 * Stable Kahn topological sort that preserves original author order among ready nodes.
 * Any nodes remaining with non-zero in-degree belong to or depend on a cycle and are
 * appended at the end so downstream codegen can still produce a best-effort preview.
 */
export function topologicalSortSubset(
  subset: SceneObject[],
  getDeps: (obj: SceneObject) => string[],
): { ordered: SceneObject[]; cycleNodes: SceneObject[] } {
  const indexMap = new Map<string, number>();
  const subsetMap = new Map<string, SceneObject>();
  subset.forEach((obj, idx) => {
    indexMap.set(obj.id, idx);
    subsetMap.set(obj.id, obj);
  });

  const inDegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();

  for (const obj of subset) {
    inDegree.set(obj.id, 0);
    dependents.set(obj.id, []);
  }

  for (const obj of subset) {
    const uniqueDeps = new Set(getDeps(obj));
    for (const depId of uniqueDeps) {
      if (depId === obj.id || !subsetMap.has(depId)) {
        continue;
      }
      dependents.get(depId)!.push(obj.id);
      inDegree.set(obj.id, (inDegree.get(obj.id) ?? 0) + 1);
    }
  }

  const ready: SceneObject[] = subset.filter((obj) => (inDegree.get(obj.id) ?? 0) === 0);
  const ordered: SceneObject[] = [];

  while (ready.length > 0) {
    ready.sort((a, b) => (indexMap.get(a.id) ?? 0) - (indexMap.get(b.id) ?? 0));
    const current = ready.shift()!;
    ordered.push(current);

    for (const nextId of dependents.get(current.id) ?? []) {
      const deg = (inDegree.get(nextId) ?? 1) - 1;
      inDegree.set(nextId, deg);
      if (deg === 0) {
        ready.push(subsetMap.get(nextId)!);
      }
    }
  }

  if (ordered.length === subset.length) {
    return { ordered, cycleNodes: [] };
  }

  const emittedIds = new Set(ordered.map((o) => o.id));
  const cycleNodes = subset.filter((o) => !emittedIds.has(o.id));
  return {
    ordered: [...ordered, ...cycleNodes],
    cycleNodes,
  };
}

export function sortObjectDependencies(
  topCandidates: SceneObject[],
  lazyCandidates: SceneObject[],
  diagnostics: Diagnostic[],
): { topOrder: SceneObject[]; lazyObjects: SceneObject[]; hasCycle: boolean } {
  const getDeps = (obj: SceneObject) => objectRegistry[obj.type].getDependencies(obj);
  const topSort = topologicalSortSubset(topCandidates, getDeps);
  const lazySort = topologicalSortSubset(lazyCandidates, getDeps);

  const hasCycle = topSort.cycleNodes.length > 0 || lazySort.cycleNodes.length > 0;
  for (const node of [...topSort.cycleNodes, ...lazySort.cycleNodes]) {
    diagnostics.push({
      severity: "error",
      code: "DEPENDENCY_CYCLE",
      nodeId: node.id,
      message: `对象「${node.name}」存在循环依赖关系，请检查相对定位 (next_to) 或引用目标。`,
      messageEn: `Dependency cycle detected involving "${node.name}". Check next_to or linked object references.`,
    });
  }

  return {
    topOrder: topSort.ordered,
    lazyObjects: lazySort.ordered,
    hasCycle,
  };
}
