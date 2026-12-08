import { create } from "zustand";
import { compileScene, type AspectRatio, type RenderQuality } from "../core";
import { DEFAULT_TEMPLATE_ID } from "../templates";
import {
  persistLanguage,
  resolveInitialLanguage,
  t,
  type Language,
} from "../i18n/messages";
import {
  cancelRender,
  fetchEnvStatus,
  recheckEnvStatus,
  setApiLanguage,
  submitRender,
  subscribeRenderEvents,
  triggerMediaDownload,
  type EnvReport,
  type OutputFormat,
  type RenderError,
} from "../services/api";
import { migrateLegacyStorage } from "./storageMigration";
import { getInitialRestoredProject } from "./useProjectsStore";
import { useSceneStore } from "./useSceneStore";

migrateLegacyStorage();

export const ONBOARDING_STORAGE_KEY = "manim-stage:onboarding-dismissed:v1";
export const COACH_STORAGE_KEY = "manim-stage:coach:v1";
export const HINTS_STORAGE_KEY = "manim-stage:hints:v1";
export const DRAWER_COLLAPSED_STORAGE_KEY = "manim-stage:drawer-collapsed:v1";
export const PREFERRED_EXPORT_STORAGE_KEY = "manim-stage:export:v1";
export const QUALITY_STORAGE_KEY = "manim-stage:quality:v1";

const BUILD_PLAYGROUND_MODE =
  (import.meta as { env?: Record<string, string | undefined> }).env
    ?.VITE_PLAYGROUND_MODE === "true";

function getStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
    return null;
  } catch {
    return null;
  }
}

function readStorageItem(key: string): string | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorageItem(key: string, value: string | null): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    if (value === null) {
      storage.removeItem(key);
    } else {
      storage.setItem(key, value);
    }
  } catch {
    // ignore quota / restricted storage errors
  }
}

function readOnboardingDismissed(): boolean {
  return readStorageItem(ONBOARDING_STORAGE_KEY) === "1";
}

export type FlowStep = 1 | 2 | 3;
export type StepChangeReason = "user" | "auto";
export type DrawerPanel =
  | "blocks"
  | "animations"
  | "render"
  | "layers"
  | "moreBlocks";
export type RailTab = "blocks" | "animations" | "render" | "layers";
export type PreferredExportFormat =
  | "mp4"
  | "gif"
  | "webm_t"
  | "gif_t"
  | "png_t";
export type SaveStatus = "idle" | "saving" | "saved" | "error";
export type CoachStage = "none" | "pickBlock" | "openStep2" | "render" | "done";
export type EnvModalFocus = "cache" | "tinytex" | "tinytex-install" | null;

const VALID_COACH_STAGES = new Set<CoachStage>([
  "none",
  "pickBlock",
  "openStep2",
  "render",
  "done",
]);

const VALID_EXPORT_FORMATS = new Set<PreferredExportFormat>([
  "mp4",
  "gif",
  "webm_t",
  "gif_t",
  "png_t",
]);

const VALID_QUALITIES = new Set<RenderQuality>([
  "draft",
  "preview",
  "hd720",
  "hd1080",
]);

function readInitialCoachStage(): CoachStage {
  const saved = readStorageItem(COACH_STORAGE_KEY) as CoachStage | null;
  if (saved && VALID_COACH_STAGES.has(saved)) {
    return saved;
  }
  return readOnboardingDismissed() ? "done" : "pickBlock";
}

function readInitialHints(): Record<string, boolean> {
  const raw = readStorageItem(HINTS_STORAGE_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const out: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === "boolean") out[k] = v;
      }
      return out;
    }
  } catch {
    // ignore corrupt value
  }
  return {};
}

function readInitialDrawerCollapsed(): boolean {
  return readStorageItem(DRAWER_COLLAPSED_STORAGE_KEY) === "1";
}

function readInitialPreferredExport(): PreferredExportFormat {
  const saved = readStorageItem(
    PREFERRED_EXPORT_STORAGE_KEY
  ) as PreferredExportFormat | null;
  if (saved && VALID_EXPORT_FORMATS.has(saved)) {
    return saved;
  }
  return "mp4";
}

function readInitialQuality(): RenderQuality {
  const saved = readStorageItem(QUALITY_STORAGE_KEY) as RenderQuality | null;
  if (saved && VALID_QUALITIES.has(saved)) {
    return saved;
  }
  return "preview";
}

function stepToDrawerPanel(step: FlowStep): RailTab {
  if (step === 2) return "animations";
  if (step === 3) return "render";
  return "blocks";
}

const INITIAL_LANG: Language = resolveInitialLanguage();
setApiLanguage(INITIAL_LANG);
if (typeof document !== "undefined") {
  document.documentElement.lang = INITIAL_LANG === "zh" ? "zh-CN" : "en";
}

const HAS_RESTORED_PROJECT = getInitialRestoredProject() !== null;
const INITIAL_COACH_STAGE = readInitialCoachStage();

export type SelectionTarget =
  | { kind: "object"; objectId: string }
  | { kind: "action"; stepId: string; actionId: string }
  | { kind: "step"; stepId: string }
  | { kind: "settings" };

export type InspectorTab = "object" | "animation" | "scene";
export type StageView = "canvas" | "video" | "split" | "code";
export type RenderStatus =
  | "idle"
  | "queued"
  | "running"
  | "done"
  | "error"
  | "cancelled";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastMessage {
  id: number;
  message: string;
  tone: "info" | "success" | "warning" | "error";
  action?: ToastAction;
}

export interface SeekRequest {
  time: number;
  nonce: number;
}

export interface PlayRequest {
  nonce: number;
}

let activeUnsubscribeSse: (() => void) | null = null;
let exportUnsubscribeSse: (() => void) | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let toastCounter = 0;
let seekNonceCounter = 0;
let playNonceCounter = 0;

function cleanupSse() {
  if (activeUnsubscribeSse) {
    activeUnsubscribeSse();
    activeUnsubscribeSse = null;
  }
}

function cleanupExportSse() {
  if (exportUnsubscribeSse) {
    exportUnsubscribeSse();
    exportUnsubscribeSse = null;
  }
}

export interface WorkbenchState {
  // Language & Playground
  lang: Language;
  isPlayground: boolean;
  isBuildPlayground: boolean;
  playgroundModalOpen: boolean;

  // Concept A Guided 3-Step Flow & Drawer (§4.1 / §5.23)
  activeStep: FlowStep;
  visitedSteps: Record<FlowStep, boolean>;
  drawerPanel: DrawerPanel;
  railTab: RailTab;
  drawerCollapsed: boolean;
  allBlocksOpen: boolean;
  preferredExport: PreferredExportFormat;
  saveStatus: SaveStatus;

  // Drawers & Modals (§5.12 / §5.17 / §5.19 / §5.23)
  codeDrawerOpen: boolean;
  codeDrawerMaximized: boolean;
  showLogDrawer: boolean;
  logDrawerOpen: boolean;
  sceneSettingsOpen: boolean;
  envModalFocus: EnvModalFocus;

  // Onboarding Coach & Contextual Hints (§4.4 / §5.23)
  coachStage: CoachStage;
  coachStep: CoachStage;
  hintDismissed: Record<string, boolean>;
  onboardingDismissed: boolean;

  // Selection & Navigation
  selection: SelectionTarget;
  activeInspectorTab: InspectorTab;
  stageView: StageView;
  showSchematicOverlay: boolean;
  activeTemplateId: string;
  focusMode: boolean;
  autoRender: boolean;

  // Video / Timeline Playback Sync
  playbackTime: number;
  seekRequest: SeekRequest | null;
  playRequest: PlayRequest | null;

  // Formula Derivation Wizard
  deriveTargetObjectId: string | null;

  // Modals
  templateGalleryOpen: boolean;
  projectsModalOpen: boolean;
  shortcutsModalOpen: boolean;

  // Code Free-Edit Mode
  codeEditUnlocked: boolean;
  customCode: string | null;

  // Render & Export State
  quality: RenderQuality;
  disableCache: boolean;
  renderStatus: RenderStatus;
  activeJobId: string | null;
  renderProgress: number;
  renderStage: string;
  renderLogs: string[];
  videoUrl: string | null;
  lastOutputFormat: OutputFormat;
  lastRenderTransparent: boolean;
  lastRenderQuality: RenderQuality | null;
  lastRenderedCode: string | null;
  lastExportedCode: string | null;
  lastRenderDurationMs: number | null;
  lastRenderCacheHit: boolean;
  isTransientRenderActive: boolean;
  renderError: RenderError | null;
  highlightedErrorLine: number | null;
  gifExporting: boolean;
  exportingMedia: boolean;
  exportJobId: string | null;
  exportProgress: number;

  // Env Doctor
  envReport: EnvReport | null;
  envLoading: boolean;
  envOfflineError: string | null;
  envModalOpen: boolean;

  // Toast
  toast: ToastMessage | null;

  // Actions — Language & Playground
  setLang: (lang: Language) => void;
  setPlaygroundModalOpen: (open: boolean) => void;

  // Actions — Concept A Step Flow, Drawer, Panels, Hints, Autosave
  setActiveStep: (step: FlowStep, reason?: StepChangeReason) => void;
  resetVisitedSteps: () => void;
  setDrawerPanel: (panel: DrawerPanel) => void;
  setRailTab: (tab: RailTab) => void;
  setDrawerCollapsed: (collapsed: boolean) => void;
  toggleDrawerCollapsed: () => void;
  setAllBlocksOpen: (open: boolean) => void;
  setPreferredExport: (format: PreferredExportFormat) => void;
  setSaveStatus: (status: SaveStatus) => void;
  setCodeDrawerOpen: (open: boolean, maximized?: boolean) => void;
  toggleCodeDrawer: (maximized?: boolean) => void;
  setLogDrawerOpen: (open: boolean) => void;
  setSceneSettingsOpen: (open: boolean) => void;
  setEnvModalFocus: (focus: EnvModalFocus) => void;
  setCoachStage: (stage: CoachStage) => void;
  setCoachStep: (stage: CoachStage) => void;
  replayTour: () => void;
  dismissHint: (hintId: string) => void;
  resetHints: () => void;

  // Actions — Selection & Navigation
  selectObject: (objectId: string) => void;
  selectAction: (stepId: string, actionId: string) => void;
  selectStep: (stepId: string) => void;
  selectSettings: () => void;
  clearSelection: () => void;
  setActiveInspectorTab: (tab: InspectorTab) => void;
  setStageView: (view: StageView) => void;
  setShowSchematicOverlay: (show: boolean) => void;
  setShowLogDrawer: (show: boolean) => void;
  setActiveTemplateId: (id: string) => void;
  setFocusMode: (focus: boolean) => void;
  toggleFocusMode: () => void;
  setAutoRender: (enabled: boolean) => void;

  // Actions — Playback
  setPlaybackTime: (t: number) => void;
  requestSeek: (t: number) => void;
  requestPlay: () => void;

  openDeriveWizard: (objectId: string | null) => void;

  setTemplateGalleryOpen: (open: boolean) => void;
  setProjectsModalOpen: (open: boolean) => void;
  setShortcutsModalOpen: (open: boolean) => void;
  dismissOnboarding: () => void;

  unlockCodeEdit: (initialCode: string) => void;
  setCustomCode: (code: string) => void;
  restoreVisualSync: () => void;
  resetForDocumentSwitch: () => void;

  setQuality: (quality: RenderQuality) => void;
  setDisableCache: (disable: boolean) => void;
  clearRenderError: () => void;
  setHighlightedErrorLine: (line: number | null) => void;

  setEnvModalOpen: (open: boolean, focus?: EnvModalFocus) => void;
  checkEnv: (opts?: {
    forceRecheck?: boolean;
    autoOpenOnMissing?: boolean;
  }) => Promise<boolean>;

  startRender: (params: {
    code: string;
    sceneClassName: string;
    requiresLatex: boolean;
    aspectRatio?: AspectRatio;
    outputFormat?: OutputFormat;
    transparent?: boolean;
    qualityOverride?: RenderQuality;
    isTransientStepRender?: boolean;
  }) => Promise<void>;
  renderStepPreview: (stepId: string) => Promise<void>;
  renderStepStillFrame: (stepId: string, transparent?: boolean) => Promise<void>;
  exportTransparentMedia: (
    format: "webm" | "gif" | "png",
    opts?: { transparent?: boolean }
  ) => Promise<void>;
  exportGif: (params: {
    code: string;
    sceneClassName: string;
    requiresLatex: boolean;
    aspectRatio?: AspectRatio;
    filename: string;
    transparent?: boolean;
  }) => Promise<void>;
  stopRender: () => Promise<void>;
  cancelExport: () => Promise<void>;

  showToast: (
    message: string,
    tone?: ToastMessage["tone"],
    action?: ToastAction
  ) => void;
  dismissToast: () => void;
}

export const useWorkbenchStore = create<WorkbenchState>((set, get) => ({
  lang: INITIAL_LANG,
  isPlayground: BUILD_PLAYGROUND_MODE,
  isBuildPlayground: BUILD_PLAYGROUND_MODE,
  playgroundModalOpen: false,

  activeStep: 1,
  visitedSteps: { 1: true, 2: false, 3: false },
  drawerPanel: "blocks",
  railTab: "blocks",
  drawerCollapsed: readInitialDrawerCollapsed(),
  allBlocksOpen: false,
  preferredExport: readInitialPreferredExport(),
  saveStatus: HAS_RESTORED_PROJECT ? "saved" : "idle",

  codeDrawerOpen: false,
  codeDrawerMaximized: false,
  showLogDrawer: false,
  logDrawerOpen: false,
  sceneSettingsOpen: false,
  envModalFocus: null,

  coachStage: INITIAL_COACH_STAGE,
  coachStep: INITIAL_COACH_STAGE,
  hintDismissed: readInitialHints(),
  onboardingDismissed: readOnboardingDismissed() || INITIAL_COACH_STAGE === "done",

  selection: { kind: "settings" },
  activeInspectorTab: "object",
  stageView: "canvas",
  showSchematicOverlay: false,
  activeTemplateId: HAS_RESTORED_PROJECT ? "custom" : DEFAULT_TEMPLATE_ID,
  focusMode: false,
  autoRender: false,

  playbackTime: 0,
  seekRequest: null,
  playRequest: null,

  deriveTargetObjectId: null,

  templateGalleryOpen: false,
  projectsModalOpen: false,
  shortcutsModalOpen: false,

  codeEditUnlocked: false,
  customCode: null,

  quality: readInitialQuality(),
  disableCache: false,
  renderStatus: "idle",
  activeJobId: null,
  renderProgress: 0,
  renderStage: "",
  renderLogs: [],
  videoUrl: null,
  lastOutputFormat: "mp4",
  lastRenderTransparent: false,
  lastRenderQuality: null,
  lastRenderedCode: null,
  lastExportedCode: null,
  lastRenderDurationMs: null,
  lastRenderCacheHit: false,
  isTransientRenderActive: false,
  renderError: null,
  highlightedErrorLine: null,
  gifExporting: false,
  exportingMedia: false,
  exportJobId: null,
  exportProgress: 0,

  envReport: null,
  envLoading: false,
  envOfflineError: null,
  envModalOpen: false,

  toast: null,

  setLang: (lang) => {
    persistLanguage(lang);
    setApiLanguage(lang);
    set({ lang });
    if (!get().isPlayground && !BUILD_PLAYGROUND_MODE) {
      void get().checkEnv({ forceRecheck: false, autoOpenOnMissing: false });
    }
  },

  setPlaygroundModalOpen: (open) => set({ playgroundModalOpen: open }),

  setActiveStep: (step, reason = "user") => {
    const nextPanel = stepToDrawerPanel(step);
    const shouldReopenDrawer = reason === "user";
    if (shouldReopenDrawer) {
      writeStorageItem(DRAWER_COLLAPSED_STORAGE_KEY, "0");
    }
    set((state) => {
      const nextCoach: CoachStage =
        step === 2 && state.coachStage === "openStep2"
          ? "render"
          : state.coachStage;
      if (nextCoach !== state.coachStage) {
        writeStorageItem(COACH_STORAGE_KEY, nextCoach);
      }
      return {
        activeStep: step,
        visitedSteps: { ...state.visitedSteps, [step]: true },
        drawerPanel: nextPanel,
        railTab: nextPanel,
        allBlocksOpen: false,
        drawerCollapsed: shouldReopenDrawer ? false : state.drawerCollapsed,
        coachStage: nextCoach,
        coachStep: nextCoach,
      };
    });
  },

  resetVisitedSteps: () =>
    set({ visitedSteps: { 1: true, 2: false, 3: false } }),

  setDrawerPanel: (panel) => {
    writeStorageItem(DRAWER_COLLAPSED_STORAGE_KEY, "0");
    const nextRail: RailTab = panel === "moreBlocks" ? "blocks" : panel;
    set({
      drawerPanel: panel,
      railTab: nextRail,
      allBlocksOpen: panel === "moreBlocks",
      drawerCollapsed: false,
    });
  },

  setRailTab: (tab) => {
    if (tab === "layers") {
      writeStorageItem(DRAWER_COLLAPSED_STORAGE_KEY, "0");
      set({
        drawerPanel: "layers",
        railTab: "layers",
        allBlocksOpen: false,
        drawerCollapsed: false,
      });
      return;
    }
    const step: FlowStep =
      tab === "animations" ? 2 : tab === "render" ? 3 : 1;
    get().setActiveStep(step, "user");
  },

  setDrawerCollapsed: (collapsed) => {
    writeStorageItem(DRAWER_COLLAPSED_STORAGE_KEY, collapsed ? "1" : "0");
    set((state) => {
      const fallbackPanel = stepToDrawerPanel(state.activeStep);
      return {
        drawerCollapsed: collapsed,
        allBlocksOpen: collapsed ? false : state.allBlocksOpen,
        drawerPanel:
          collapsed && state.drawerPanel === "moreBlocks"
            ? fallbackPanel
            : state.drawerPanel,
      };
    });
  },

  toggleDrawerCollapsed: () => {
    get().setDrawerCollapsed(!get().drawerCollapsed);
  },

  setAllBlocksOpen: (open) => {
    if (open) {
      writeStorageItem(DRAWER_COLLAPSED_STORAGE_KEY, "0");
      set({
        allBlocksOpen: true,
        drawerPanel: "moreBlocks",
        railTab: "blocks",
        drawerCollapsed: false,
      });
      return;
    }
    set((state) => {
      const panel = stepToDrawerPanel(state.activeStep);
      return {
        allBlocksOpen: false,
        drawerPanel: state.drawerPanel === "moreBlocks" ? panel : state.drawerPanel,
        railTab: state.drawerPanel === "moreBlocks" ? panel : state.railTab,
      };
    });
  },

  setPreferredExport: (format) => {
    writeStorageItem(PREFERRED_EXPORT_STORAGE_KEY, format);
    set({ preferredExport: format });
  },

  setSaveStatus: (status) => set({ saveStatus: status }),

  setCodeDrawerOpen: (open, maximized) =>
    set((state) => ({
      codeDrawerOpen: open,
      codeDrawerMaximized: open
        ? (maximized ?? state.codeDrawerMaximized)
        : false,
    })),

  toggleCodeDrawer: (maximized = false) =>
    set((state) => {
      if (state.codeDrawerOpen && state.codeDrawerMaximized === maximized) {
        return { codeDrawerOpen: false, codeDrawerMaximized: false };
      }
      return { codeDrawerOpen: true, codeDrawerMaximized: maximized };
    }),

  setLogDrawerOpen: (open) => set({ showLogDrawer: open, logDrawerOpen: open }),
  setSceneSettingsOpen: (open) => set({ sceneSettingsOpen: open }),
  setEnvModalFocus: (focus) => set({ envModalFocus: focus }),

  setCoachStage: (stage) => {
    writeStorageItem(COACH_STORAGE_KEY, stage);
    const dismissed = stage === "done";
    writeStorageItem(ONBOARDING_STORAGE_KEY, dismissed ? "1" : null);
    set({
      coachStage: stage,
      coachStep: stage,
      onboardingDismissed: dismissed,
    });
  },

  setCoachStep: (stage) => {
    get().setCoachStage(stage);
  },

  replayTour: () => {
    writeStorageItem(COACH_STORAGE_KEY, "pickBlock");
    writeStorageItem(ONBOARDING_STORAGE_KEY, null);
    writeStorageItem(HINTS_STORAGE_KEY, "{}");
    set({
      coachStage: "pickBlock",
      coachStep: "pickBlock",
      onboardingDismissed: false,
      hintDismissed: {},
    });
  },

  dismissHint: (hintId) => {
    const next = { ...get().hintDismissed, [hintId]: true };
    writeStorageItem(HINTS_STORAGE_KEY, JSON.stringify(next));
    set({ hintDismissed: next });
  },

  resetHints: () => {
    writeStorageItem(HINTS_STORAGE_KEY, "{}");
    set({ hintDismissed: {} });
  },

  selectObject: (objectId) =>
    set((state) => ({
      selection: { kind: "object", objectId },
      activeInspectorTab: "object",
      deriveTargetObjectId:
        state.deriveTargetObjectId === objectId
          ? state.deriveTargetObjectId
          : null,
    })),

  selectAction: (stepId, actionId) =>
    set({
      selection: { kind: "action", stepId, actionId },
      activeInspectorTab: "animation",
      deriveTargetObjectId: null,
    }),

  selectStep: (stepId) =>
    set({
      selection: { kind: "step", stepId },
      activeInspectorTab: "animation",
      deriveTargetObjectId: null,
    }),

  selectSettings: () =>
    set({
      selection: { kind: "settings" },
      activeInspectorTab: "scene",
      deriveTargetObjectId: null,
    }),

  clearSelection: () => {
    get().selectSettings();
  },

  setActiveInspectorTab: (tab) => set({ activeInspectorTab: tab }),
  setStageView: (view) => set({ stageView: view }),
  setShowSchematicOverlay: (show) => set({ showSchematicOverlay: show }),
  setShowLogDrawer: (show) => set({ showLogDrawer: show, logDrawerOpen: show }),
  setActiveTemplateId: (id) => set({ activeTemplateId: id }),
  setFocusMode: (focus) => set({ focusMode: focus }),
  toggleFocusMode: () => set((s) => ({ focusMode: !s.focusMode })),
  setAutoRender: (enabled) => {
    if (get().isPlayground && enabled) {
      set({ autoRender: false, playgroundModalOpen: true });
      return;
    }
    set({ autoRender: enabled });
  },

  setPlaybackTime: (time) => set({ playbackTime: Math.max(0, time) }),
  requestSeek: (time) => {
    seekNonceCounter += 1;
    set({
      playbackTime: Math.max(0, time),
      seekRequest: { time: Math.max(0, time), nonce: seekNonceCounter },
    });
  },
  requestPlay: () => {
    playNonceCounter += 1;
    set({ playRequest: { nonce: playNonceCounter } });
  },

  openDeriveWizard: (objectId) => {
    if (!objectId) {
      set({ deriveTargetObjectId: null });
      return;
    }
    set({
      selection: { kind: "object", objectId },
      activeInspectorTab: "object",
      deriveTargetObjectId: objectId,
      focusMode: false,
    });
  },

  setTemplateGalleryOpen: (open) => set({ templateGalleryOpen: open }),
  setProjectsModalOpen: (open) => set({ projectsModalOpen: open }),
  setShortcutsModalOpen: (open) => set({ shortcutsModalOpen: open }),
  dismissOnboarding: () => {
    writeStorageItem(ONBOARDING_STORAGE_KEY, "1");
    writeStorageItem(COACH_STORAGE_KEY, "done");
    set({
      onboardingDismissed: true,
      coachStage: "done",
      coachStep: "done",
    });
  },

  unlockCodeEdit: (initialCode) =>
    set({
      codeEditUnlocked: true,
      customCode: initialCode,
    }),

  setCustomCode: (code) => set({ customCode: code }),

  restoreVisualSync: () =>
    set({
      codeEditUnlocked: false,
      customCode: null,
    }),

  resetForDocumentSwitch: () => {
    const { activeJobId, exportJobId, renderStatus, lang } = get();
    cleanupSse();
    cleanupExportSse();
    const jobsToCancel = new Set<string>();
    if (
      activeJobId &&
      (renderStatus === "queued" || renderStatus === "running")
    ) {
      jobsToCancel.add(activeJobId);
    }
    if (exportJobId) {
      jobsToCancel.add(exportJobId);
    }
    for (const jobId of jobsToCancel) {
      void cancelRender(jobId, lang);
    }
    set({
      activeStep: 1,
      visitedSteps: { 1: true, 2: false, 3: false },
      drawerPanel: "blocks",
      railTab: "blocks",
      allBlocksOpen: false,
      codeEditUnlocked: false,
      customCode: null,
      renderStatus: "idle",
      activeJobId: null,
      renderProgress: 0,
      renderStage: "",
      renderLogs: [],
      videoUrl: null,
      lastOutputFormat: "mp4",
      lastRenderTransparent: false,
      lastRenderQuality: null,
      lastRenderedCode: null,
      lastExportedCode: null,
      lastRenderDurationMs: null,
      lastRenderCacheHit: false,
      isTransientRenderActive: false,
      renderError: null,
      highlightedErrorLine: null,
      gifExporting: false,
      exportingMedia: false,
      exportJobId: null,
      exportProgress: 0,
      playbackTime: 0,
      seekRequest: null,
      playRequest: null,
      deriveTargetObjectId: null,
    });
  },

  setQuality: (quality) => {
    writeStorageItem(QUALITY_STORAGE_KEY, quality);
    set({ quality });
  },
  setDisableCache: (disable) => set({ disableCache: disable }),
  clearRenderError: () => set({ renderError: null, highlightedErrorLine: null }),
  setHighlightedErrorLine: (line) => set({ highlightedErrorLine: line }),

  setEnvModalOpen: (open, focus) =>
    set((state) => ({
      envModalOpen: open,
      envModalFocus: !open ? null : (focus !== undefined ? focus : state.envModalFocus),
    })),

  checkEnv: async (opts = {}) => {
    // Build-time Online Playground mode: completely skip /api/env fetch (0 network calls, 0 console errors)
    if (BUILD_PLAYGROUND_MODE) {
      set({
        isPlayground: true,
        autoRender: false,
        envLoading: false,
        envReport: null,
        envOfflineError: null,
      });
      return false;
    }

    const lang = get().lang;
    set({ envLoading: true, envOfflineError: null });
    const res = opts.forceRecheck
      ? await recheckEnvStatus(lang)
      : await fetchEnvStatus(false, lang);

    if (res.playground) {
      // Calm runtime degradation to Playground mode (no red banner, no forced modal)
      set({
        isPlayground: true,
        autoRender: false,
        envReport: null,
        envLoading: false,
        envOfflineError: null,
      });
      return false;
    }

    set({
      isPlayground: false,
      envReport: res.report,
      envLoading: false,
      envOfflineError: null,
      envModalOpen:
        opts.autoOpenOnMissing && !res.report.readyForBasic
          ? true
          : get().envModalOpen,
    });
    return true;
  },

  startRender: async ({
    code,
    sceneClassName,
    requiresLatex,
    aspectRatio = "16:9",
    outputFormat = "mp4",
    transparent = false,
    qualityOverride,
    isTransientStepRender = false,
  }) => {
    const state = get();
    if (state.isPlayground) {
      set({ playgroundModalOpen: true });
      return;
    }

    const lang = state.lang;
    const effectiveQuality = qualityOverride ?? state.quality;
    cleanupSse();
    cleanupExportSse();

    const jobsToCancel = new Set<string>();
    if (
      state.activeJobId &&
      (state.renderStatus === "queued" || state.renderStatus === "running")
    ) {
      jobsToCancel.add(state.activeJobId);
    }
    if (state.exportJobId) {
      jobsToCancel.add(state.exportJobId);
    }
    for (const jobId of jobsToCancel) {
      void cancelRender(jobId, lang);
    }

    const nextCoach: CoachStage =
      state.coachStage === "render" ? "done" : state.coachStage;
    if (nextCoach !== state.coachStage) {
      writeStorageItem(COACH_STORAGE_KEY, nextCoach);
      if (nextCoach === "done") {
        writeStorageItem(ONBOARDING_STORAGE_KEY, "1");
      }
    }

    set({
      renderStatus: "queued",
      activeJobId: null,
      exportJobId: null,
      exportProgress: 0,
      exportingMedia: false,
      gifExporting: false,
      renderProgress: 5,
      renderStage:
        lang === "zh" ? "正在提交渲染任务..." : "Submitting render job...",
      renderLogs: [],
      renderError: null,
      highlightedErrorLine: null,
      lastRenderQuality: effectiveQuality,
      isTransientRenderActive: isTransientStepRender,
      coachStage: nextCoach,
      coachStep: nextCoach,
      onboardingDismissed:
        nextCoach === "done" ? true : state.onboardingDismissed,
    });

    const result = await submitRender(
      {
        code,
        sceneClassName,
        quality: effectiveQuality,
        aspectRatio,
        outputFormat,
        transparent,
        requiresLatex,
        disableCache: state.disableCache,
      },
      lang
    );

    if (!result.ok) {
      set({
        renderStatus: "error",
        activeJobId: null,
        renderProgress: 0,
        renderStage: "",
        isTransientRenderActive: false,
        renderError: result.error,
        highlightedErrorLine: result.error.lineNumber,
      });
      return;
    }

    const { jobId, status, cacheHit, videoUrl, durationMs } = result.data;
    const doneFormat = result.data.outputFormat ?? outputFormat;
    const doneTransparent = Boolean(result.data.transparent ?? transparent);

    if (status === "cached" && videoUrl) {
      const nextView = get().stageView === "canvas" ? "video" : get().stageView;
      set({
        renderStatus: "done",
        activeJobId: null,
        renderProgress: 100,
        renderStage:
          lang === "zh"
            ? "命中本地缓存，极速就绪"
            : "Cache hit — instant preview ready",
        videoUrl,
        lastOutputFormat: doneFormat,
        lastRenderTransparent: doneTransparent,
        lastRenderQuality: effectiveQuality,
        ...(isTransientStepRender ? {} : { lastRenderedCode: code }),
        lastRenderDurationMs: durationMs ?? 0,
        lastRenderCacheHit: cacheHit,
        isTransientRenderActive: false,
        renderError: null,
        highlightedErrorLine: null,
        stageView: nextView,
      });
      get().showToast(t(lang, "toastCacheHit"), "success");
      return;
    }

    set({
      activeJobId: jobId,
      renderStatus: "running",
      renderProgress: 12,
      renderStage:
        lang === "zh"
          ? "已进入渲染队列，等待 Manim 启动..."
          : "Queued — starting Manim CE...",
    });

    activeUnsubscribeSse = subscribeRenderEvents(
      jobId,
      {
        onStatus: (evt) => {
          if (get().activeJobId !== evt.jobId) return;
          set({
            renderStatus: evt.status === "queued" ? "queued" : "running",
            renderProgress: Math.max(5, Math.min(99, evt.progress)),
            renderStage:
              evt.stage ||
              (lang === "zh" ? "Manim 渲染中..." : "Rendering with Manim..."),
          });
        },
        onLog: (evt) => {
          if (get().activeJobId !== evt.jobId) return;
          set((prev) => {
            const next = [...prev.renderLogs, evt.line];
            if (next.length > 400) {
              next.splice(0, next.length - 400);
            }
            return { renderLogs: next };
          });
        },
        onDone: (evt) => {
          if (get().activeJobId !== evt.jobId) return;
          cleanupSse();
          const nextView =
            get().stageView === "canvas" ? "video" : get().stageView;
          set({
            renderStatus: "done",
            activeJobId: null,
            renderProgress: 100,
            renderStage: lang === "zh" ? "渲染完成" : "Render complete",
            videoUrl: evt.videoUrl,
            lastOutputFormat: evt.outputFormat ?? outputFormat,
            lastRenderTransparent: Boolean(evt.transparent ?? transparent),
            lastRenderQuality: effectiveQuality,
            ...(isTransientStepRender ? {} : { lastRenderedCode: code }),
            lastRenderDurationMs: evt.durationMs,
            lastRenderCacheHit: evt.cacheHit,
            isTransientRenderActive: false,
            renderError: null,
            highlightedErrorLine: null,
            stageView: nextView,
          });
          const sec = (evt.durationMs / 1000).toFixed(1);
          get().showToast(t(get().lang, "toastRenderDone", { sec }), "success");
        },
        onError: (evt) => {
          if (get().activeJobId !== evt.jobId) return;
          cleanupSse();
          set({
            renderStatus: "error",
            activeJobId: null,
            renderProgress: 0,
            renderStage: "",
            isTransientRenderActive: false,
            renderError: evt.error,
            highlightedErrorLine: evt.error.lineNumber,
          });
        },
        onCancelled: (evt) => {
          if (get().activeJobId !== evt.jobId) return;
          cleanupSse();
          set({
            renderStatus: "cancelled",
            activeJobId: null,
            renderProgress: 0,
            renderStage: evt.reason || t(get().lang, "toastRenderCancelled"),
            isTransientRenderActive: false,
          });
          get().showToast(
            evt.reason || t(get().lang, "toastRenderCancelled"),
            "info"
          );
        },
        onConnectionError: (err) => {
          cleanupSse();
          set({
            renderStatus: "error",
            activeJobId: null,
            renderProgress: 0,
            renderStage: "",
            isTransientRenderActive: false,
            renderError: err,
          });
        },
      },
      lang
    );
  },

  renderStepPreview: async (stepId) => {
    const state = get();
    if (state.isPlayground) {
      set({ playgroundModalOpen: true });
      return;
    }
    if (state.codeEditUnlocked) {
      state.showToast(t(state.lang, "timelineFreeCodeDisabledTip"), "warning");
      return;
    }
    const doc = useSceneStore.getState().document;
    const target = doc.timeline.find((s) => s.id === stepId);
    if (
      !target ||
      target.disabled ||
      (target.kind === "play" && target.actions.length === 0)
    ) {
      state.showToast(t(state.lang, "toastStepPreviewEmpty"), "warning");
      return;
    }

    const transient = compileScene(doc, {
      latexAvailable: state.envReport ? state.envReport.readyForLatex : true,
      previewStepId: stepId,
    });
    if (transient.hasErrors) {
      const first = transient.diagnostics.find((d) => d.severity === "error");
      state.showToast(
        first
          ? t(state.lang, "toastCompileError", { message: first.message })
          : t(state.lang, "toastFixErrorsFirst"),
        "error"
      );
      return;
    }

    await state.startRender({
      code: transient.code,
      sceneClassName: doc.settings.sceneClassName,
      aspectRatio: doc.settings.aspectRatio,
      outputFormat: "mp4",
      transparent: false,
      requiresLatex: transient.requiresLatex,
      qualityOverride: "draft",
      isTransientStepRender: true,
    });
  },

  renderStepStillFrame: async (stepId, transparent = false) => {
    const state = get();
    if (state.isPlayground) {
      set({ playgroundModalOpen: true });
      return;
    }
    if (state.codeEditUnlocked) {
      state.showToast(t(state.lang, "timelineFreeCodeDisabledTip"), "warning");
      return;
    }
    const doc = useSceneStore.getState().document;
    const target = doc.timeline.find((s) => s.id === stepId);
    if (
      !target ||
      target.disabled ||
      (target.kind === "play" && target.actions.length === 0)
    ) {
      state.showToast(t(state.lang, "toastStepPreviewEmpty"), "warning");
      return;
    }

    const transient = compileScene(doc, {
      latexAvailable: state.envReport ? state.envReport.readyForLatex : true,
      previewStepId: stepId,
      omitBackgroundColor: transparent,
    });
    if (transient.hasErrors) {
      const first = transient.diagnostics.find((d) => d.severity === "error");
      state.showToast(
        first
          ? t(state.lang, "toastCompileError", { message: first.message })
          : t(state.lang, "toastFixErrorsFirst"),
        "error"
      );
      return;
    }

    await state.startRender({
      code: transient.code,
      sceneClassName: doc.settings.sceneClassName,
      aspectRatio: doc.settings.aspectRatio,
      outputFormat: "png",
      transparent,
      requiresLatex: transient.requiresLatex,
      qualityOverride: "preview",
      isTransientStepRender: true,
    });
  },

  exportTransparentMedia: async (format, opts) => {
    const state = get();
    if (state.isPlayground) {
      set({ playgroundModalOpen: true });
      return;
    }
    if (state.exportingMedia || state.gifExporting) return;

    const transparent = opts?.transparent ?? true;
    const lang = state.lang;
    const doc = useSceneStore.getState().document;
    const latexAvailable = state.envReport
      ? state.envReport.readyForLatex
      : true;

    let codeToRender: string;
    let canonicalEffectiveCode: string;
    let requiresLatex: boolean;

    if (state.codeEditUnlocked && state.customCode !== null) {
      codeToRender = state.customCode;
      canonicalEffectiveCode = state.customCode;
      requiresLatex = /\b(MathTex|Tex)\s*\(/.test(codeToRender);
    } else {
      const compiled = compileScene(doc, {
        latexAvailable,
        omitBackgroundColor: transparent,
      });
      if (compiled.hasErrors) {
        state.showToast(t(lang, "toastFixErrorsFirst"), "error");
        return;
      }
      codeToRender = compiled.code;
      requiresLatex = compiled.requiresLatex;
      // Compute canonical effectiveCode so Step ③'s `lastExportedCode === effectiveCode`
      // check succeeds even when transparent export omitted background_color (§5.23).
      canonicalEffectiveCode = transparent
        ? compileScene(doc, { latexAvailable, omitBackgroundColor: false }).code
        : compiled.code;
    }

    const label =
      format === "webm"
        ? transparent
          ? lang === "zh"
            ? "透明 WebM"
            : "Transparent WebM"
          : "WebM"
        : format === "png"
          ? transparent
            ? lang === "zh"
              ? "透明静帧 PNG"
              : "Transparent PNG"
            : "PNG"
          : transparent
            ? lang === "zh"
              ? "透明 GIF"
              : "Transparent GIF"
            : "GIF";

    cleanupSse();
    cleanupExportSse();

    if (
      state.activeJobId &&
      (state.renderStatus === "queued" || state.renderStatus === "running")
    ) {
      void cancelRender(state.activeJobId, lang);
    }

    const exportQuality: RenderQuality =
      format === "gif" && state.quality === "hd1080"
        ? "hd720"
        : format === "png" && state.quality === "draft"
          ? "preview"
          : state.quality;

    const nextCoach: CoachStage =
      state.coachStage === "render" ? "done" : state.coachStage;
    if (nextCoach !== state.coachStage) {
      writeStorageItem(COACH_STORAGE_KEY, nextCoach);
      if (nextCoach === "done") {
        writeStorageItem(ONBOARDING_STORAGE_KEY, "1");
      }
    }

    set({
      exportingMedia: true,
      gifExporting: format === "gif",
      exportJobId: null,
      exportProgress: 5,
      renderStatus: "queued",
      activeJobId: null,
      renderProgress: 5,
      renderStage:
        lang === "zh"
          ? `正在提交 ${label} 导出任务...`
          : `Submitting ${label} export job...`,
      renderLogs: [],
      renderError: null,
      highlightedErrorLine: null,
      lastRenderQuality: exportQuality,
      isTransientRenderActive: false,
      coachStage: nextCoach,
      coachStep: nextCoach,
      onboardingDismissed:
        nextCoach === "done" ? true : state.onboardingDismissed,
    });
    state.showToast(t(lang, "toastExportStarted", { label }), "info");

    const safeBase = (
      doc.meta.title ||
      doc.settings.sceneClassName ||
      "animation"
    )
      .replace(/[\\/:*?"<>|]/g, "_")
      .trim();
    const filename = `${safeBase || "animation"}${transparent ? "_alpha" : ""}.${format}`;

    const result = await submitRender(
      {
        code: codeToRender,
        sceneClassName: doc.settings.sceneClassName,
        quality: exportQuality,
        aspectRatio: doc.settings.aspectRatio,
        outputFormat: format,
        transparent,
        requiresLatex,
        disableCache: state.disableCache,
      },
      lang
    );

    if (!result.ok) {
      set({
        exportingMedia: false,
        gifExporting: false,
        exportJobId: null,
        exportProgress: 0,
        renderStatus: "error",
        activeJobId: null,
        renderProgress: 0,
        renderStage: "",
        renderError: result.error,
        highlightedErrorLine: result.error.lineNumber,
      });
      state.showToast(
        t(lang, "toastExportFailed", { label, title: result.error.title }),
        "error"
      );
      return;
    }

    if (result.data.status === "cached" && result.data.videoUrl) {
      const nextView = get().stageView === "canvas" ? "video" : get().stageView;
      set({
        exportingMedia: false,
        gifExporting: false,
        exportJobId: null,
        exportProgress: 100,
        activeJobId: null,
        videoUrl: result.data.videoUrl,
        lastOutputFormat: format,
        lastRenderTransparent: transparent,
        lastRenderQuality: exportQuality,
        lastExportedCode: canonicalEffectiveCode,
        renderStatus: "done",
        renderProgress: 100,
        renderStage:
          lang === "zh"
            ? "命中本地缓存，极速就绪"
            : "Cache hit — instant export ready",
        lastRenderCacheHit: true,
        lastRenderDurationMs: result.data.durationMs ?? 0,
        renderError: null,
        highlightedErrorLine: null,
        stageView: nextView,
      });
      triggerMediaDownload(result.data.videoUrl, filename);
      get().showToast(t(lang, "toastExportReadyCache", { label }), "success");
      return;
    }

    const jobId = result.data.jobId;
    set({
      activeJobId: jobId,
      exportJobId: jobId,
      renderStatus: "running",
      renderProgress: 12,
      exportProgress: 12,
      renderStage:
        lang === "zh"
          ? `正在生成 ${label}...`
          : `Generating ${label}...`,
    });

    exportUnsubscribeSse = subscribeRenderEvents(
      jobId,
      {
        onStatus: (evt) => {
          if (get().exportJobId !== evt.jobId) return;
          const pct = Math.max(5, Math.min(99, evt.progress));
          set({
            renderStatus: evt.status === "queued" ? "queued" : "running",
            renderProgress: pct,
            exportProgress: pct,
            renderStage:
              evt.stage ||
              (lang === "zh"
                ? `正在生成 ${label}...`
                : `Generating ${label}...`),
          });
        },
        onLog: (evt) => {
          if (get().exportJobId !== evt.jobId) return;
          set((prev) => {
            const next = [...prev.renderLogs, evt.line];
            if (next.length > 400) {
              next.splice(0, next.length - 400);
            }
            return { renderLogs: next };
          });
        },
        onDone: (evt) => {
          if (get().exportJobId !== evt.jobId) return;
          cleanupExportSse();
          const nextView =
            get().stageView === "canvas" ? "video" : get().stageView;
          set({
            exportingMedia: false,
            gifExporting: false,
            exportJobId: null,
            exportProgress: 100,
            activeJobId: null,
            videoUrl: evt.videoUrl,
            lastOutputFormat: evt.outputFormat ?? format,
            lastRenderTransparent: Boolean(evt.transparent ?? transparent),
            lastRenderQuality: exportQuality,
            lastExportedCode: canonicalEffectiveCode,
            renderStatus: "done",
            renderProgress: 100,
            renderStage: lang === "zh" ? "导出完成" : "Export complete",
            lastRenderCacheHit: evt.cacheHit,
            lastRenderDurationMs: evt.durationMs,
            renderError: null,
            highlightedErrorLine: null,
            stageView: nextView,
          });
          triggerMediaDownload(evt.videoUrl, filename);
          const sec = (evt.durationMs / 1000).toFixed(1);
          get().showToast(
            t(get().lang, "toastExportDone", { label, sec }),
            "success"
          );
        },
        onError: (evt) => {
          if (get().exportJobId !== evt.jobId) return;
          cleanupExportSse();
          set({
            exportingMedia: false,
            gifExporting: false,
            exportJobId: null,
            exportProgress: 0,
            activeJobId: null,
            renderStatus: "error",
            renderProgress: 0,
            renderStage: "",
            renderError: evt.error,
            highlightedErrorLine: evt.error.lineNumber,
          });
          get().showToast(
            t(get().lang, "toastExportFailed", { label, title: evt.error.title }),
            "error"
          );
        },
        onCancelled: (evt) => {
          if (get().exportJobId !== evt.jobId) return;
          cleanupExportSse();
          set({
            exportingMedia: false,
            gifExporting: false,
            exportJobId: null,
            exportProgress: 0,
            activeJobId: null,
            renderStatus: "cancelled",
            renderProgress: 0,
            renderStage: evt.reason || t(get().lang, "toastRenderCancelled"),
          });
          get().showToast(
            evt.reason || t(get().lang, "toastRenderCancelled"),
            "info"
          );
        },
        onConnectionError: (err) => {
          cleanupExportSse();
          set({
            exportingMedia: false,
            gifExporting: false,
            exportJobId: null,
            exportProgress: 0,
            activeJobId: null,
            renderStatus: "error",
            renderProgress: 0,
            renderStage: "",
            renderError: err,
          });
          get().showToast(
            t(get().lang, "toastExportFailed", { label, title: err.title }),
            "error"
          );
        },
      },
      lang
    );
  },

  exportGif: async ({ transparent = false }) => {
    await get().exportTransparentMedia("gif", { transparent });
  },

  stopRender: async () => {
    const { activeJobId, exportJobId, lang } = get();
    cleanupSse();
    cleanupExportSse();
    const jobsToCancel = new Set<string>();
    if (activeJobId) jobsToCancel.add(activeJobId);
    if (exportJobId) jobsToCancel.add(exportJobId);

    set({
      renderStatus: "cancelled",
      activeJobId: null,
      exportJobId: null,
      renderProgress: 0,
      exportProgress: 0,
      exportingMedia: false,
      gifExporting: false,
      isTransientRenderActive: false,
      renderStage: lang === "zh" ? "正在取消..." : "Cancelling...",
    });

    for (const jobId of jobsToCancel) {
      await cancelRender(jobId, lang);
    }

    set({ renderStage: lang === "zh" ? "已取消" : "Cancelled" });
    get().showToast(t(lang, "toastRenderCancelled"), "info");
  },

  cancelExport: async () => {
    await get().stopRender();
  },

  showToast: (message, tone = "info", action) => {
    if (toastTimer) clearTimeout(toastTimer);
    toastCounter += 1;
    const id = toastCounter;
    set({ toast: { id, message, tone, action } });
    const timeoutMs = action ? 6000 : 3400;
    toastTimer = setTimeout(() => {
      if (get().toast?.id === id) {
        set({ toast: null });
      }
    }, timeoutMs);
  },

  dismissToast: () => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: null });
  },
}));
