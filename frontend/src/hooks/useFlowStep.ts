import { useEffect, useRef } from "react";
import { useSceneStore } from "../store/useSceneStore";
import { useWorkbenchStore } from "../store/useWorkbenchStore";

export interface FlowStepSummary {
  step1Done: boolean;
  step2Done: boolean;
  step3Done: boolean;
  nudgeStep2: boolean;
}

/**
 * Coordinates Concept A §4.2 step auto-advance and §4.4 coach stage transitions.
 * Steps are lenses (never locked): users can jump freely, while canvas/storyboard
 * selections smoothly guide the lens without jarring interruptions.
 */
export function useFlowStep(effectiveCode: string): FlowStepSummary {
  const objects = useSceneStore((s) => s.document.objects);
  const timeline = useSceneStore((s) => s.document.timeline);

  const selection = useWorkbenchStore((s) => s.selection);
  const activeStep = useWorkbenchStore((s) => s.activeStep);
  const visitedSteps = useWorkbenchStore((s) => s.visitedSteps);
  const setActiveStep = useWorkbenchStore((s) => s.setActiveStep);
  const renderStatus = useWorkbenchStore((s) => s.renderStatus);
  const videoUrl = useWorkbenchStore((s) => s.videoUrl);
  const lastRenderedCode = useWorkbenchStore((s) => s.lastRenderedCode);
  const lastExportedCode = useWorkbenchStore((s) => s.lastExportedCode);
  const coachStage = useWorkbenchStore((s) => s.coachStage);
  const setCoachStage = useWorkbenchStore((s) => s.setCoachStage);

  const prevSelectionKeyRef = useRef<string>("");
  const prevObjectCountRef = useRef<number>(objects.length);

  // §4.2: Selection-driven lens switching
  useEffect(() => {
    const selKey =
      selection.kind === "object"
        ? `obj:${selection.objectId}`
        : selection.kind === "action"
        ? `act:${selection.stepId}:${selection.actionId}`
        : selection.kind === "step"
        ? `step:${selection.stepId}`
        : "settings";

    if (prevSelectionKeyRef.current === "") {
      prevSelectionKeyRef.current = selKey;
      return;
    }
    if (prevSelectionKeyRef.current === selKey) return;
    prevSelectionKeyRef.current = selKey;

    if (selection.kind === "object") {
      // Object selected while in step 3 -> switch to step 1; in step 1 or 2 -> stay
      if (activeStep === 3) {
        setActiveStep(1, "auto");
      }
    } else if (selection.kind === "action" || selection.kind === "step") {
      // Storyboard item selected while in step 1 -> switch to step 2; in step 3 -> stay
      if (activeStep === 1) {
        setActiveStep(2, "auto");
      }
    }
  }, [selection, activeStep, setActiveStep]);

  // §4.4: Onboarding coach progression
  useEffect(() => {
    const prevCount = prevObjectCountRef.current;
    prevObjectCountRef.current = objects.length;

    if (coachStage === "pickBlock" && prevCount === 0 && objects.length >= 1) {
      setCoachStage("openStep2");
    }
  }, [objects.length, coachStage, setCoachStage]);

  useEffect(() => {
    if (coachStage === "openStep2" && activeStep === 2) {
      setCoachStage("render");
    }
  }, [activeStep, coachStage, setCoachStage]);

  useEffect(() => {
    if (
      coachStage === "render" &&
      (renderStatus === "queued" ||
        renderStatus === "running" ||
        renderStatus === "done")
    ) {
      setCoachStage("done");
    }
  }, [renderStatus, coachStage, setCoachStage]);

  const step1Done = objects.length >= 1;
  const step2Done = timeline.some((step) => !step.disabled);
  const step3Done =
    (Boolean(videoUrl) && lastRenderedCode === effectiveCode) ||
    (lastExportedCode !== null && lastExportedCode === effectiveCode);
  const nudgeStep2 = step1Done && !visitedSteps[2];

  return {
    step1Done,
    step2Done,
    step3Done,
    nudgeStep2,
  };
}
