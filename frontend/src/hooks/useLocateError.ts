import { useCallback, useMemo } from "react";
import {
  findSourceNodeByLine,
  type SourceMapEntry,
} from "../core";
import { useSceneStore } from "../store/useSceneStore";
import { useWorkbenchStore } from "../store/useWorkbenchStore";

export interface LocateErrorOptions {
  /**
   * "canvas" (Concept A §5.18 default): selects node, switches to canvas view,
   * jumps to step 1 (when available on store), and invokes optional flash/scroll callbacks.
   * "code": selects node and opens code drawer (or code view).
   */
  target?: "canvas" | "code";
  /** Optional callback invoked with the resolved SourceMapEntry after canvas focus. */
  onLocatedNode?: (node: SourceMapEntry) => void;
  /** Optional callback to override opening the code viewer/drawer. */
  onOpenCode?: () => void;
}

export interface LocateErrorInfo {
  /** Resolved source node from compiled.sourceMap when not in free-edit mode. */
  errorSourceNode: SourceMapEntry | null;
  /** Related SceneObject ID (direct object, or target object of an action). */
  errorObjectId: string | null;
  /** Related SceneObject display name, if found. */
  errorObjectName: string | null;
  /** Related timeline step ID, if resolvable. */
  errorStepId: string | null;
  /** 1-based play-step shot number for friendly copy ("第 N 幕"), if resolvable. */
  errorShotNumber: number | null;
  /** Whether clicking "Locate" can jump to a specific IR node. */
  canLocateNode: boolean;
  /** Whether a line number is available in the generated/custom code. */
  hasLineNumber: boolean;
  /** Locates the offending node on canvas (default per §5.18) or in code. */
  locateError: (options?: LocateErrorOptions) => void;
  /** Convenience wrapper that opens the code drawer/view scrolled to the error line. */
  locateErrorInCode: (onOpenCode?: () => void) => void;
}

/**
 * Resolves the current `renderError` against `compiled.sourceMap` and provides
 * canvas-first error navigation (§5.18, extracted from CenterStage.tsx L169-194).
 */
export function useLocateError(sourceMap: SourceMapEntry[]): LocateErrorInfo {
  const document = useSceneStore((s) => s.document);
  const renderError = useWorkbenchStore((s) => s.renderError);
  const codeEditUnlocked = useWorkbenchStore((s) => s.codeEditUnlocked);
  const stageView = useWorkbenchStore((s) => s.stageView);
  const selectObject = useWorkbenchStore((s) => s.selectObject);
  const selectAction = useWorkbenchStore((s) => s.selectAction);
  const selectStep = useWorkbenchStore((s) => s.selectStep);
  const selectSettings = useWorkbenchStore((s) => s.selectSettings);
  const setStageView = useWorkbenchStore((s) => s.setStageView);

  const errorSourceNode = useMemo<SourceMapEntry | null>(() => {
    if (!renderError || renderError.lineNumber === null || codeEditUnlocked) {
      return null;
    }
    return findSourceNodeByLine(sourceMap, renderError.lineNumber) ?? null;
  }, [renderError, sourceMap, codeEditUnlocked]);

  const resolvedContext = useMemo(() => {
    if (!errorSourceNode) {
      return {
        errorObjectId: null as string | null,
        errorObjectName: null as string | null,
        errorStepId: null as string | null,
        errorShotNumber: null as number | null,
      };
    }

    let objectId: string | null = null;
    let stepId: string | null = null;

    if (errorSourceNode.kind === "object") {
      objectId = errorSourceNode.id;
      // Find first timeline play step referencing this object
      for (const st of document.timeline) {
        if (st.kind !== "play") continue;
        if (
          st.actions.some(
            (a) =>
              a.objectId === objectId ||
              (typeof a.params?.toObjectId === "string" &&
                a.params.toObjectId === objectId)
          )
        ) {
          stepId = st.id;
          break;
        }
      }
    } else if (errorSourceNode.kind === "action") {
      stepId = errorSourceNode.stepId ?? null;
      const step = stepId
        ? document.timeline.find((s) => s.id === stepId)
        : null;
      if (step && step.kind === "play") {
        const act = step.actions.find((a) => a.id === errorSourceNode.id);
        if (act) {
          objectId = act.objectId;
        }
      }
    } else if (errorSourceNode.kind === "step") {
      stepId = errorSourceNode.id;
    }

    const obj = objectId
      ? document.objects.find((o) => o.id === objectId) ?? null
      : null;

    let shotNumber: number | null = null;
    if (stepId) {
      let playIdx = 0;
      for (const st of document.timeline) {
        if (st.kind === "play") {
          playIdx += 1;
          if (st.id === stepId) {
            shotNumber = playIdx;
            break;
          }
        }
      }
    }

    return {
      errorObjectId: objectId,
      errorObjectName: obj?.name ?? null,
      errorStepId: stepId,
      errorShotNumber: shotNumber,
    };
  }, [errorSourceNode, document.objects, document.timeline]);

  const selectResolvedNode = useCallback(
    (node: SourceMapEntry | null) => {
      if (!node) return;
      if (node.kind === "object") {
        selectObject(node.id);
      } else if (node.kind === "action" && node.stepId) {
        selectAction(node.stepId, node.id);
      } else if (node.kind === "step") {
        selectStep(node.id);
      } else if (node.kind === "settings") {
        selectSettings();
      }
    },
    [selectObject, selectAction, selectStep, selectSettings]
  );

  const locateError = useCallback(
    (options?: LocateErrorOptions) => {
      if (!renderError) return;
      const target = options?.target ?? "canvas";

      selectResolvedNode(errorSourceNode);

      // Optional store hooks introduced by Wave 1A (§5.23) accessed safely
      const storeAny = useWorkbenchStore.getState() as unknown as {
        setActiveStep?: (step: 1 | 2 | 3) => void;
        setCodeDrawerOpen?: (open: boolean) => void;
      };

      if (target === "canvas") {
        setStageView("canvas");
        if (typeof storeAny.setActiveStep === "function") {
          // §5.18: locate switches to canvas + step 1 for objects (or step 2 for action/step)
          if (
            errorSourceNode?.kind === "action" ||
            errorSourceNode?.kind === "step"
          ) {
            storeAny.setActiveStep(2);
          } else {
            storeAny.setActiveStep(1);
          }
        }
        if (errorSourceNode && options?.onLocatedNode) {
          options.onLocatedNode(errorSourceNode);
        }
        return;
      }

      // Code target
      if (options?.onOpenCode) {
        options.onOpenCode();
      } else if (typeof storeAny.setCodeDrawerOpen === "function") {
        storeAny.setCodeDrawerOpen(true);
      } else if (renderError.lineNumber !== null && stageView !== "split") {
        setStageView("code");
      }
    },
    [renderError, errorSourceNode, selectResolvedNode, setStageView, stageView]
  );

  const locateErrorInCode = useCallback(
    (onOpenCode?: () => void) => {
      locateError({ target: "code", onOpenCode });
    },
    [locateError]
  );

  return {
    errorSourceNode,
    ...resolvedContext,
    canLocateNode: errorSourceNode !== null,
    hasLineNumber: renderError?.lineNumber !== null && renderError !== null,
    locateError,
    locateErrorInCode,
  };
}
