import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  checkMoveActionToPrevious,
  type SceneDocument,
} from "../src/core";
import { useSceneStore } from "../src/store/useSceneStore";
import {
  ACTIVE_PROJECT_STORAGE_KEY,
  PROJECTS_STORAGE_KEY,
  getInitialRestoredProject,
  persistProjects,
  useProjectsStore,
} from "../src/store/useProjectsStore";

function makeBaseDoc(): SceneDocument {
  return {
    schemaVersion: "1.0",
    meta: { id: "test-doc", title: "Move Action Test" },
    settings: {
      sceneClassName: "MoveActionTestScene",
      backgroundColor: "#0F172A",
      aspectRatio: "16:9",
    },
    objects: [
      {
        id: "obj_a",
        name: "标题",
        varName: "title",
        type: "text",
        placement: { mode: "coordinates", x: 0, y: 2 },
        style: { color: "#FFFFFF", opacity: 1 },
        props: { content: "Hello", fontSize: 36, weight: "BOLD" },
      },
      {
        id: "obj_b",
        name: "圆形",
        varName: "circle_1",
        type: "circle",
        placement: { mode: "coordinates", x: 0, y: 0 },
        style: { color: "#38BDF8", opacity: 1 },
        props: { radius: 1, fillOpacity: 0.2, strokeWidth: 4 },
      },
      {
        id: "obj_c",
        name: "矩形",
        varName: "rect_1",
        type: "rectangle",
        placement: { mode: "coordinates", x: 2, y: 0 },
        style: { color: "#83C167", opacity: 1 },
        props: {
          width: 2,
          height: 1.2,
          cornerRadius: 0.1,
          fillOpacity: 0.2,
          strokeWidth: 4,
        },
      },
    ],
    timeline: [
      {
        id: "step_1",
        kind: "play",
        label: "第 1 幕",
        actions: [
          {
            id: "act_a1",
            objectId: "obj_a",
            type: "fade_in",
            runTime: 1,
            easing: "smooth",
            params: { shift: "NONE", shiftDistance: 0.5 },
          },
        ],
      },
      {
        id: "wait_1",
        kind: "wait",
        label: "停顿",
        duration: 0.6,
      },
      {
        id: "step_2",
        kind: "play",
        label: "第 2 幕",
        actions: [
          {
            id: "act_b1",
            objectId: "obj_b",
            type: "create",
            runTime: 1.2,
            easing: "smooth",
            params: {},
          },
          {
            id: "act_c1",
            objectId: "obj_c",
            type: "fade_in",
            runTime: 0.9,
            easing: "smooth",
            params: { shift: "NONE", shiftDistance: 0.5 },
          },
        ],
      },
      {
        id: "step_3",
        kind: "play",
        label: "第 3 幕",
        actions: [
          {
            id: "act_a2",
            objectId: "obj_a",
            type: "indicate",
            runTime: 1,
            easing: "smooth",
            params: { color: "#FACC15", scaleFactor: 1.15 },
          },
        ],
      },
    ],
  };
}

describe("useSceneStore.moveActionToStep", () => {
  beforeEach(() => {
    useSceneStore.getState().loadDocument(makeBaseDoc());
    useSceneStore.temporal.getState().clear();
  });

  it("merges an action into the nearest earlier play step (skipping wait) as a single undo entry", () => {
    const res = useSceneStore
      .getState()
      .moveActionToStep("step_2", "act_b1", { kind: "previous" });

    expect(res).toEqual({
      moved: true,
      targetStepId: "step_1",
      actionId: "act_b1",
    });

    // Exactly 1 Zundo undo snapshot
    expect(useSceneStore.temporal.getState().pastStates).toHaveLength(1);

    const tl = useSceneStore.getState().document.timeline;
    expect(tl).toHaveLength(4); // step_2 still has act_c1, wait_1 preserved
    expect(tl[0].kind === "play" && tl[0].actions.map((a) => a.id)).toEqual([
      "act_a1",
      "act_b1",
    ]);
    expect(tl[1].id).toBe("wait_1");
    expect(tl[2].kind === "play" && tl[2].actions.map((a) => a.id)).toEqual([
      "act_c1",
    ]);

    // Single undo restores the original timeline verbatim
    useSceneStore.temporal.getState().undo();
    const restored = useSceneStore.getState().document.timeline;
    expect(restored[0].kind === "play" && restored[0].actions.map((a) => a.id)).toEqual([
      "act_a1",
    ]);
    expect(restored[2].kind === "play" && restored[2].actions.map((a) => a.id)).toEqual([
      "act_b1",
      "act_c1",
    ]);
  });

  it("deletes the emptied source play step atomically in 1 undo step", () => {
    const res = useSceneStore
      .getState()
      .moveActionToStep("step_3", "act_a2", "previous");

    expect(res).toEqual({
      moved: true,
      targetStepId: "step_2",
      actionId: "act_a2",
    });
    expect(useSceneStore.temporal.getState().pastStates).toHaveLength(1);

    const tl = useSceneStore.getState().document.timeline;
    expect(tl.map((s) => s.id)).toEqual(["step_1", "wait_1", "step_2"]);
    expect(tl[2].kind === "play" && tl[2].actions.map((a) => a.id)).toEqual([
      "act_b1",
      "act_c1",
      "act_a2",
    ]);

    useSceneStore.temporal.getState().undo();
    expect(useSceneStore.getState().document.timeline.map((s) => s.id)).toEqual([
      "step_1",
      "wait_1",
      "step_2",
      "step_3",
    ]);
  });

  it("splits a parallel action into a new step immediately after with friendly label in 1 undo step", () => {
    const res = useSceneStore
      .getState()
      .moveActionToStep("step_2", "act_c1", { kind: "newAfter" }, "zh");

    expect(res.moved).toBe(true);
    expect(res.targetStepId).toBeTruthy();
    expect(useSceneStore.temporal.getState().pastStates).toHaveLength(1);

    const tl = useSceneStore.getState().document.timeline;
    expect(tl).toHaveLength(5);
    expect(tl[2].id).toBe("step_2");
    expect(tl[2].kind === "play" && tl[2].actions.map((a) => a.id)).toEqual([
      "act_b1",
    ]);
    const inserted = tl[3];
    expect(inserted.id).toBe(res.targetStepId);
    expect(inserted.kind).toBe("play");
    expect(inserted.label).toBe("淡入 · 矩形");
    expect(inserted.kind === "play" && inserted.actions.map((a) => a.id)).toEqual([
      "act_c1",
    ]);

    useSceneStore.temporal.getState().undo();
    expect(useSceneStore.getState().document.timeline).toHaveLength(4);
  });

  it("supports English labels when splitting with string shorthand 'new'", () => {
    const res = useSceneStore
      .getState()
      .moveActionToStep("step_2", "act_c1", "new", "en");

    expect(res.moved).toBe(true);
    const inserted = useSceneStore
      .getState()
      .document.timeline.find((s) => s.id === res.targetStepId);
    expect(inserted?.label).toBe("Fade in · 矩形");
  });

  it("rejects splitting an already-solo action without pushing an undo entry", () => {
    const res = useSceneStore
      .getState()
      .moveActionToStep("step_1", "act_a1", "new");

    expect(res).toEqual({
      moved: false,
      reason: "already_solo",
      targetStepId: "step_1",
      actionId: "act_a1",
    });
    expect(useSceneStore.temporal.getState().pastStates).toHaveLength(0);
  });

  it("rejects moving to previous when no earlier play step exists", () => {
    const res = useSceneStore
      .getState()
      .moveActionToStep("step_1", "act_a1", "previous");

    expect(res).toEqual({
      moved: false,
      reason: "no_target_play_step",
      targetStepId: null,
      actionId: "act_a1",
    });
    expect(useSceneStore.temporal.getState().pastStates).toHaveLength(0);
  });

  it("guards wait steps when targeting an explicit wait step ID", () => {
    const res = useSceneStore
      .getState()
      .moveActionToStep("step_1", "act_a1", "wait_1");

    expect(res).toEqual({
      moved: false,
      reason: "target_is_wait",
      targetStepId: null,
      actionId: "act_a1",
    });
    expect(useSceneStore.temporal.getState().pastStates).toHaveLength(0);
  });

  it("guards duplicate-object conflicts in target play steps without pushing an undo entry", () => {
    // step_1 has obj_a, step_3 also has obj_a
    const resExplicit = useSceneStore
      .getState()
      .moveActionToStep("step_3", "act_a2", "step_1");
    expect(resExplicit).toEqual({
      moved: false,
      reason: "duplicate_object",
      targetStepId: "step_1",
      actionId: "act_a2",
    });
    expect(useSceneStore.temporal.getState().pastStates).toHaveLength(0);

    // Move act_b1 into step_1 first, remove step_2, then step_3's previous is step_1 (which has obj_a!)
    useSceneStore.getState().deleteStep("step_2");
    useSceneStore.temporal.getState().clear();

    const check = checkMoveActionToPrevious(
      useSceneStore.getState().document,
      "step_3",
      "act_a2"
    );
    expect(check).toEqual({
      canMove: false,
      reason: "duplicate_object",
      targetStepId: "step_1",
    });

    const resPrev = useSceneStore
      .getState()
      .moveActionToStep("step_3", "act_a2", "previous");
    expect(resPrev).toEqual({
      moved: false,
      reason: "duplicate_object",
      targetStepId: "step_1",
      actionId: "act_a2",
    });
    expect(useSceneStore.temporal.getState().pastStates).toHaveLength(0);
  });

  it("moves forward with 'next' skipping intermediate wait steps", () => {
    const res = useSceneStore
      .getState()
      .moveActionToStep("step_1", "act_a1", "next");

    expect(res).toEqual({
      moved: true,
      targetStepId: "step_2",
      actionId: "act_a1",
    });
    expect(useSceneStore.temporal.getState().pastStates).toHaveLength(1);
    const tl = useSceneStore.getState().document.timeline;
    expect(tl.map((s) => s.id)).toEqual(["wait_1", "step_2", "step_3"]);
    expect(tl[1].kind === "play" && tl[1].actions.map((a) => a.id)).toEqual([
      "act_b1",
      "act_c1",
      "act_a1",
    ]);
  });
});

describe("useProjectsStore persistence & quota reporting", () => {
  const hadWindow = "window" in globalThis;
  const originalWindow = (globalThis as { window?: unknown }).window;

  function installMemoryStorage(opts?: { throwOnSet?: boolean }) {
    const map = new Map<string, string>();
    const storage: Storage = {
      get length() {
        return map.size;
      },
      clear: () => map.clear(),
      key: (idx) => Array.from(map.keys())[idx] ?? null,
      getItem: (k) => (map.has(k) ? map.get(k)! : null),
      removeItem: (k) => {
        map.delete(k);
      },
      setItem: (k, v) => {
        if (opts?.throwOnSet) {
          throw new Error("QuotaExceededError");
        }
        map.set(k, v);
      },
    };
    (globalThis as { window?: { localStorage: Storage } }).window = {
      localStorage: storage,
    };
    return { map, storage };
  }

  afterEach(() => {
    if (hadWindow) {
      (globalThis as { window?: unknown }).window = originalWindow;
    } else {
      delete (globalThis as { window?: unknown }).window;
    }
    useProjectsStore.setState({
      projects: [],
      activeProjectId: null,
      lastPersistOk: true,
    });
  });

  it("persists activeProjectId and restores the last saved project on startup", () => {
    const { map } = installMemoryStorage();
    useProjectsStore.setState({
      projects: [],
      activeProjectId: null,
      lastPersistOk: true,
    });

    const doc = makeBaseDoc();
    const { project, ok } = useProjectsStore
      .getState()
      .saveCurrentProjectWithStatus(doc);

    expect(ok).toBe(true);
    expect(useProjectsStore.getState().lastPersistOk).toBe(true);
    expect(map.get(ACTIVE_PROJECT_STORAGE_KEY)).toBe(project.id);
    expect(map.has(PROJECTS_STORAGE_KEY)).toBe(true);

    const restored = getInitialRestoredProject();
    expect(restored).not.toBeNull();
    expect(restored?.project.id).toBe(project.id);
    expect(restored?.document.meta.title).toBe("Move Action Test");

    // Switching away clears persisted activeProjectId
    useProjectsStore.getState().setActiveProjectId(null);
    expect(map.has(ACTIVE_PROJECT_STORAGE_KEY)).toBe(false);
    expect(getInitialRestoredProject()).toBeNull();
  });

  it("returns false from persistProjects when storage quota throws instead of swallowing", () => {
    installMemoryStorage({ throwOnSet: true });
    expect(persistProjects([])).toBe(false);

    const { ok } = useProjectsStore
      .getState()
      .saveCurrentProjectWithStatus(makeBaseDoc());
    expect(ok).toBe(false);
    expect(useProjectsStore.getState().lastPersistOk).toBe(false);
  });
});
