import React, { useRef } from "react";
import { Check, Lock } from "lucide-react";
import type { CompileResult, RenderQuality } from "../../core";
import { useBreakpoint } from "../../hooks/useBreakpoint";
import { useI18n } from "../../i18n";
import { useWorkbenchStore, type FlowStep } from "../../store/useWorkbenchStore";
import { RenderButton } from "./RenderButton";

export interface StepBarProps {
  compiled: CompileResult;
  effectiveCode: string;
  step1Done: boolean;
  step2Done: boolean;
  step3Done: boolean;
  nudgeStep2: boolean;
  onTriggerRender: (opts?: { qualityOverride?: RenderQuality }) => void;
}

/**
 * Concept A Guided 3-Step horizontal navigation bar + primary RenderButton (§5.4;
 * design-a/index.html L433-448). Uses `role="tablist"` with keyboard ←/→ support.
 */
export const StepBar: React.FC<StepBarProps> = ({
  compiled,
  effectiveCode,
  step1Done,
  step2Done,
  step3Done,
  nudgeStep2,
  onTriggerRender,
}) => {
  const { t } = useI18n();
  const bp = useBreakpoint();

  const activeStep = useWorkbenchStore((s) => s.activeStep);
  const setActiveStep = useWorkbenchStore((s) => s.setActiveStep);
  const codeEditUnlocked = useWorkbenchStore((s) => s.codeEditUnlocked);
  const coachStage = useWorkbenchStore((s) => s.coachStage);

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const steps: Array<{
    n: FlowStep;
    title: string;
    subtitle: string;
    done: boolean;
    nudge: boolean;
    lockedByCode: boolean;
  }> = [
    {
      n: 1,
      title: t("step1Title"),
      subtitle: t("step1Sub"),
      done: step1Done,
      nudge: false,
      lockedByCode: codeEditUnlocked,
    },
    {
      n: 2,
      title: t("step2Title"),
      subtitle: t("step2Sub"),
      done: step2Done,
      nudge: nudgeStep2 || coachStage === "openStep2",
      lockedByCode: codeEditUnlocked,
    },
    {
      n: 3,
      title: t("step3Title"),
      subtitle: t("step3Sub"),
      done: step3Done,
      nudge: false,
      lockedByCode: false,
    },
  ];

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const dir = e.key === "ArrowRight" ? 1 : -1;
    const nextIdx = (idx + dir + steps.length) % steps.length;
    const nextStep = steps[nextIdx].n;
    setActiveStep(nextStep, "user");
    tabRefs.current[nextIdx]?.focus();
  };

  const arrowSvg = (
    <svg
      className="text-[#D9CDBF] shrink-0 hidden xl:block"
      width="28"
      height="14"
      viewBox="0 0 34 14"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M1 7h28M24 2l6 5-6 5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );

  return (
    <div
      style={{ height: `${bp.metrics.stepBarHeight}px` }}
      className="w-full bg-ms-surface rounded-ms-xl shadow-ms-1 px-3.5 flex items-center gap-2 select-none"
    >
      <div
        role="tablist"
        aria-label={t("stepBarLabel")}
        className="flex items-center gap-1.5 xl:gap-2.5 min-w-0"
      >
        {steps.map((step, idx) => {
          const isActive = activeStep === step.n;
          const isDone = step.done && !isActive;

          return (
            <React.Fragment key={step.n}>
              {idx > 0 ? arrowSvg : null}
              <button
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls="drawer-panel"
                tabIndex={isActive ? 0 : -1}
                title={
                  step.lockedByCode
                    ? t("stepCodeUnlockedTip")
                    : bp.isCompact
                    ? step.subtitle
                    : undefined
                }
                onClick={() => setActiveStep(step.n, "user")}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`relative flex items-center gap-2.5 xl:gap-3 rounded-[17px] text-left transition-all duration-fast ease-ms ${
                  bp.isCompact
                    ? "h-[46px] px-3 min-w-[140px]"
                    : "h-[56px] pl-2.5 pr-4 xl:pr-5 min-w-[196px] xl:min-w-[238px]"
                } ${
                  isActive
                    ? "bg-primary-50 shadow-[inset_0_0_0_2px_var(--ms-primary-ring)]"
                    : "hover:bg-[#FBF6EF]"
                }`}
              >
                {/* Number / Check tile */}
                <span
                  aria-hidden="true"
                  className={`rounded-ms-sm grid place-items-center font-extrabold shrink-0 transition-all ${
                    bp.isCompact
                      ? "w-8 h-8 text-[14px]"
                      : "w-9 h-9 text-[16px]"
                  } ${
                    isActive
                      ? "bg-primary text-white shadow-[0_4px_10px_rgba(124,108,242,0.4)]"
                      : isDone
                      ? "bg-mint-50 text-mint-700"
                      : "bg-[#F6F0E8] text-ms-muted"
                  }`}
                >
                  {isDone ? (
                    <Check className="w-4 h-4" strokeWidth={3} />
                  ) : (
                    step.n
                  )}
                </span>

                {/* Step title + subtitle */}
                <span className="min-w-0">
                  <span
                    className={`flex items-center gap-1.5 text-[15px] xl:text-[16px] font-bold leading-tight whitespace-nowrap ${
                      isActive ? "text-primary-700" : "text-ms-ink"
                    }`}
                  >
                    <span>{step.title}</span>
                    {isActive ? (
                      <span className="text-[11px] font-bold text-white bg-peach-700 px-2 py-[2px] rounded-full leading-tight">
                        {t("stepCurrentChip")}
                      </span>
                    ) : null}
                    {step.lockedByCode ? (
                      <span
                        title={t("stepCodeUnlockedTip")}
                        className="inline-flex items-center text-sun-800 bg-sun-50 p-1 rounded-full"
                      >
                        <Lock className="w-3 h-3" />
                      </span>
                    ) : null}
                  </span>

                  {!bp.isCompact ? (
                    <span
                      className={`block text-[12.5px] mt-0.5 truncate ${
                        isActive ? "text-[#5E52A8]" : "text-ms-muted"
                      }`}
                    >
                      {step.subtitle}
                    </span>
                  ) : null}
                </span>

                {/* Subtle nudge dot on Step 2 when objects exist & step 2 unvisited (§4.2) */}
                {step.nudge && !isActive ? (
                  <span
                    aria-label={t("stepNextNudge")}
                    className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-peach-700 animate-ms-pulse"
                  />
                ) : null}
              </button>
            </React.Fragment>
          );
        })}
      </div>

      <RenderButton
        compiled={compiled}
        effectiveCode={effectiveCode}
        step3Done={step3Done}
        onTriggerRender={onTriggerRender}
      />
    </div>
  );
};
