import type { MessageKey } from "../../i18n/messages";
import type { EnvReport } from "../../services/api";

export type EnvStatusKind =
  | "playground"
  | "checking"
  | "offline"
  | "missing"
  | "no_latex"
  | "ready";

export type EnvStatusTone = "primary" | "muted" | "sun" | "mint";

export interface EnvStatusInput {
  isPlayground: boolean;
  envLoading: boolean;
  envReport: EnvReport | null;
}

export interface EnvStatusBadge {
  kind: EnvStatusKind;
  tone: EnvStatusTone;
  /**
   * Concept A §5.2 rule: TopBar EnvChip is hidden when `ready` or `checking`
   * (quiet by default), and visible for Playground or actionable env issues.
   */
  showTopBarChip: boolean;
  /** True when the AppMenu Environment Check item should display a warning dot. */
  needsAttention: boolean;
  /** Which modal clicking the badge should open. */
  targetModal: "playground" | "env";
  /** Existing i18n MessageKey for the badge label. */
  labelKey: MessageKey;
  /** Existing i18n MessageKey for the badge tooltip. */
  tooltipKey: MessageKey;
  /** Concept A warm-light chip classes (WCAG AA contrast). */
  chipClass: string;
  /** Indicator dot color token for AppMenu status row. */
  dotColor: string;
  /** Legacy dark-theme classes preserved for TopBar until Wave 2 replacement. */
  legacyClass: string;
}

/**
 * Pure derivation of environment health badge state for TopBar EnvChip and
 * AppMenu environment status row.
 * Extracted from TopBar.tsx L214-258 (§5.24).
 */
export function resolveEnvStatus({
  isPlayground,
  envLoading,
  envReport,
}: EnvStatusInput): EnvStatusBadge {
  if (isPlayground) {
    return {
      kind: "playground",
      tone: "primary",
      showTopBarChip: true,
      needsAttention: false,
      targetModal: "playground",
      labelKey: "playgroundBadge",
      tooltipKey: "playgroundBadgeTooltip",
      chipClass:
        "bg-primary-50 text-primary-700 border border-primary-ring hover:bg-primary-50/80",
      dotColor: "var(--ms-primary)",
      legacyClass:
        "bg-indigo-500/15 text-indigo-200 border-indigo-400/35 hover:bg-indigo-500/25",
    };
  }

  if (envLoading && !envReport) {
    return {
      kind: "checking",
      tone: "muted",
      showTopBarChip: false,
      needsAttention: false,
      targetModal: "env",
      labelKey: "envChecking",
      tooltipKey: "envBadgeTooltip",
      chipClass: "bg-ms-sunken text-ms-muted border border-ms-line",
      dotColor: "var(--ms-muted)",
      legacyClass: "bg-slate-800/80 text-slate-300 border-slate-600/50",
    };
  }

  if (!envReport || !envReport.readyForBasic) {
    const isOffline = !envReport;
    return {
      kind: isOffline ? "offline" : "missing",
      tone: "sun",
      showTopBarChip: true,
      needsAttention: true,
      targetModal: "env",
      labelKey: isOffline ? "envOffline" : "envMissing",
      tooltipKey: "envBadgeTooltip",
      // §5.18 & §8.1: No red walls; warnings use sun-50 + sun-800 (7.1:1 AAA)
      chipClass:
        "bg-sun-50 text-sun-800 border border-sun/60 hover:bg-sun-50/80",
      dotColor: "var(--ms-sun)",
      legacyClass:
        "bg-rose-500/15 text-rose-300 border-rose-500/35 hover:bg-rose-500/25",
    };
  }

  if (!envReport.readyForLatex) {
    return {
      kind: "no_latex",
      tone: "sun",
      showTopBarChip: true,
      needsAttention: true,
      targetModal: "env",
      labelKey: "envBasic",
      tooltipKey: "envBadgeTooltip",
      chipClass:
        "bg-sun-50 text-sun-800 border border-sun/60 hover:bg-sun-50/80",
      dotColor: "var(--ms-sun)",
      legacyClass:
        "bg-amber-500/15 text-amber-300 border-amber-500/35 hover:bg-amber-500/25",
    };
  }

  return {
    kind: "ready",
    tone: "mint",
    showTopBarChip: false,
    needsAttention: false,
    targetModal: "env",
    labelKey: "envReady",
    tooltipKey: "envBadgeTooltip",
    chipClass:
      "bg-mint-50 text-mint-700 border border-mint/40 hover:bg-mint-50/80",
    dotColor: "var(--ms-mint)",
    legacyClass:
      "bg-emerald-500/15 text-emerald-300 border-emerald-500/35 hover:bg-emerald-500/25",
  };
}
