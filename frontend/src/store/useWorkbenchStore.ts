import { create } from "zustand";
import { DEFAULT_TEMPLATE_ID } from "../templates";
import {
  persistLanguage,
  resolveInitialLanguage,
  type Language,
} from "../i18n/messages";
import { setApiLanguage } from "../services/api";
import { migrateLegacyStorage } from "./storageMigration";
import { getInitialRestoredProject } from "./useProjectsStore";
import { createEnvActions } from "./workbench/envSlice";
import {
  cancelOutstandingRenderJobs,
  createRenderActions,
} from "./workbench/renderSlice";
import {
  BUILD_PLAYGROUND_MODE,
  COACH_STORAGE_KEY,
  DRAWER_COLLAPSED_STORAGE_KEY,
  HINTS_STORAGE_KEY,
  ONBOARDING_STORAGE_KEY,
  PREFERRED_EXPORT_STORAGE_KEY,
  QUALITY_STORAGE_KEY,
  readInitialCoachStage,
  readInitialDrawerCollapsed,
  readInitialHints,
  readInitialPreferredExport,
  readInitialQuality,
  stepToDrawerPanel,
  writeStorageItem,
} from "./workbench/storage";
import type { CoachStage, WorkbenchState } from "./workbench/types";

export {
  COACH_STORAGE_KEY,
  DRAWER_COLLAPSED_STORAGE_KEY,
  HINTS_STORAGE_KEY,
  ONBOARDING_STORAGE_KEY,
  PREFERRED_EXPORT_STORAGE_KEY,
  QUALITY_STORAGE_KEY,
};

export type {
  CoachStage,
  DrawerPanel,
  EnvModalFocus,
  FlowStep,
  PlayRequest,
  PreferredExportFormat,
  RailTab,
  RenderStatus,
  SaveStatus,
  SeekRequest,
  SelectionTarget,
  StageView,
  StepChangeReason,
  ToastAction,
  ToastMessage,
  WorkbenchState,
} from "./workbench/types";

migrateLegacyStorage();

const INITIAL_LANG: Language = resolveInitialLanguage();
setApiLanguage(INITIAL_LANG);
if (typeof document !== "undefined") {
  document.documentElement.lang = INITIAL_LANG === "zh" ? "zh-CN" : "en";
}

const HAS_RESTORED_PROJECT = getInitialRestoredProject() !== null;
const INITIAL_COACH_STAGE = readInitialCoachStage();

let toastTimer: ReturnType<typeof setTimeout> | null = null;
let toastCounter = 0;
let seekNonceCounter = 0;
let playNonceCounter = 0;

export const useWorkbenchStore = create<WorkbenchState>((set, get) => ({
  lang: INITIAL_LANG,
  isPlayground: BUILD_PLAYGROUND_MODE,
  isBuildPlayground: BUILD_PLAYGROUND_MODE,
  playgroundModalOpen: false,

  activeStep: 1,
  visitedSteps: { 1: true, 2: false, 3: false },
  drawerPanel: "blocks",
  drawerCollapsed: readInitialDrawerCollapsed(),
  allBlocksOpen: false,
  preferredExport: readInitialPreferredExport(),
  saveStatus: HAS_RESTORED_PROJECT ? "saved" : "idle",

  codeDrawerOpen: false,
  codeDrawerMaximized: false,
  showLogDrawer: false,
  sceneSettingsOpen: false,
  envModalFocus: null,

  coachStage: INITIAL_COACH_STAGE,
  hintDismissed: readInitialHints(),

  selection: { kind: "settings" },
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
        allBlocksOpen: false,
        drawerCollapsed: shouldReopenDrawer ? false : state.drawerCollapsed,
        coachStage: nextCoach,
      };
    });
  },

  resetVisitedSteps: () =>
    set({ visitedSteps: { 1: true, 2: false, 3: false } }),

  setDrawerPanel: (panel) => {
    writeStorageItem(DRAWER_COLLAPSED_STORAGE_KEY, "0");
    set({
      drawerPanel: panel,
      allBlocksOpen: panel === "moreBlocks",
      drawerCollapsed: false,
    });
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
        drawerCollapsed: false,
      });
      return;
    }
    set((state) => {
      const panel = stepToDrawerPanel(state.activeStep);
      return {
        allBlocksOpen: false,
        drawerPanel: state.drawerPanel === "moreBlocks" ? panel : state.drawerPanel,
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

  setSceneSettingsOpen: (open) => set({ sceneSettingsOpen: open }),

  setCoachStage: (stage) => {
    writeStorageItem(COACH_STORAGE_KEY, stage);
    const dismissed = stage === "done";
    writeStorageItem(ONBOARDING_STORAGE_KEY, dismissed ? "1" : null);
    set({ coachStage: stage });
  },

  replayTour: () => {
    writeStorageItem(COACH_STORAGE_KEY, "pickBlock");
    writeStorageItem(ONBOARDING_STORAGE_KEY, null);
    writeStorageItem(HINTS_STORAGE_KEY, "{}");
    set({
      coachStage: "pickBlock",
      hintDismissed: {},
    });
  },

  dismissHint: (hintId) => {
    const next = { ...get().hintDismissed, [hintId]: true };
    writeStorageItem(HINTS_STORAGE_KEY, JSON.stringify(next));
    set({ hintDismissed: next });
  },

  selectObject: (objectId) =>
    set((state) => ({
      selection: { kind: "object", objectId },
      deriveTargetObjectId:
        state.deriveTargetObjectId === objectId
          ? state.deriveTargetObjectId
          : null,
    })),

  selectAction: (stepId, actionId) =>
    set({
      selection: { kind: "action", stepId, actionId },
      deriveTargetObjectId: null,
    }),

  selectStep: (stepId) =>
    set({
      selection: { kind: "step", stepId },
      deriveTargetObjectId: null,
    }),

  selectSettings: () =>
    set({
      selection: { kind: "settings" },
      deriveTargetObjectId: null,
    }),

  setStageView: (view) => set({ stageView: view }),
  setShowSchematicOverlay: (show) => set({ showSchematicOverlay: show }),
  setShowLogDrawer: (show) => set({ showLogDrawer: show }),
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
      deriveTargetObjectId: objectId,
      focusMode: false,
    });
  },

  setTemplateGalleryOpen: (open) => set({ templateGalleryOpen: open }),
  setProjectsModalOpen: (open) => set({ projectsModalOpen: open }),
  setShortcutsModalOpen: (open) => set({ shortcutsModalOpen: open }),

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
    cancelOutstandingRenderJobs(get());
    set({
      activeStep: 1,
      visitedSteps: { 1: true, 2: false, 3: false },
      drawerPanel: "blocks",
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

  ...createEnvActions(set, get),
  ...createRenderActions(set, get),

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
