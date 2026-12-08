import type { AspectRatio, RenderQuality } from "../../core";
import type { Language } from "../../i18n/messages";
import type { EnvReport, OutputFormat, RenderError } from "../../services/api";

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

export type SelectionTarget =
  | { kind: "object"; objectId: string }
  | { kind: "action"; stepId: string; actionId: string }
  | { kind: "step"; stepId: string }
  | { kind: "settings" };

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

export interface StartRenderParams {
  code: string;
  sceneClassName: string;
  requiresLatex: boolean;
  aspectRatio?: AspectRatio;
  outputFormat?: OutputFormat;
  transparent?: boolean;
  qualityOverride?: RenderQuality;
  isTransientStepRender?: boolean;
}

export interface ExportGifParams {
  code: string;
  sceneClassName: string;
  requiresLatex: boolean;
  aspectRatio?: AspectRatio;
  filename: string;
  transparent?: boolean;
}

export interface WorkbenchState {
  // Language & Playground
  lang: Language;
  isPlayground: boolean;
  isBuildPlayground: boolean;
  playgroundModalOpen: boolean;

  // Guided 3-Step Flow & Drawer
  activeStep: FlowStep;
  visitedSteps: Record<FlowStep, boolean>;
  drawerPanel: DrawerPanel;
  drawerCollapsed: boolean;
  allBlocksOpen: boolean;
  preferredExport: PreferredExportFormat;
  saveStatus: SaveStatus;

  // Drawers & Modals
  codeDrawerOpen: boolean;
  codeDrawerMaximized: boolean;
  showLogDrawer: boolean;
  sceneSettingsOpen: boolean;
  envModalFocus: EnvModalFocus;

  // Onboarding Coach & Contextual Hints
  coachStage: CoachStage;
  hintDismissed: Record<string, boolean>;

  // Selection & Navigation
  selection: SelectionTarget;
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

  // Actions — Step Flow, Drawer, Panels, Hints, Autosave
  setActiveStep: (step: FlowStep, reason?: StepChangeReason) => void;
  resetVisitedSteps: () => void;
  setDrawerPanel: (panel: DrawerPanel) => void;
  setDrawerCollapsed: (collapsed: boolean) => void;
  toggleDrawerCollapsed: () => void;
  setAllBlocksOpen: (open: boolean) => void;
  setPreferredExport: (format: PreferredExportFormat) => void;
  setSaveStatus: (status: SaveStatus) => void;
  setCodeDrawerOpen: (open: boolean, maximized?: boolean) => void;
  toggleCodeDrawer: (maximized?: boolean) => void;
  setSceneSettingsOpen: (open: boolean) => void;
  setCoachStage: (stage: CoachStage) => void;
  replayTour: () => void;
  dismissHint: (hintId: string) => void;

  // Actions — Selection & Navigation
  selectObject: (objectId: string) => void;
  selectAction: (stepId: string, actionId: string) => void;
  selectStep: (stepId: string) => void;
  selectSettings: () => void;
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

  unlockCodeEdit: (initialCode: string) => void;
  setCustomCode: (code: string) => void;
  restoreVisualSync: () => void;
  resetForDocumentSwitch: () => void;

  setQuality: (quality: RenderQuality) => void;
  setDisableCache: (disable: boolean) => void;
  clearRenderError: () => void;

  setEnvModalOpen: (open: boolean, focus?: EnvModalFocus) => void;
  checkEnv: (opts?: {
    forceRecheck?: boolean;
    autoOpenOnMissing?: boolean;
  }) => Promise<boolean>;

  startRender: (params: StartRenderParams) => Promise<void>;
  renderStepPreview: (stepId: string) => Promise<void>;
  renderStepStillFrame: (stepId: string, transparent?: boolean) => Promise<void>;
  exportTransparentMedia: (
    format: "webm" | "gif" | "png",
    opts?: { transparent?: boolean }
  ) => Promise<void>;
  exportGif: (params: ExportGifParams) => Promise<void>;
  stopRender: () => Promise<void>;

  showToast: (
    message: string,
    tone?: ToastMessage["tone"],
    action?: ToastAction
  ) => void;
  dismissToast: () => void;
}
