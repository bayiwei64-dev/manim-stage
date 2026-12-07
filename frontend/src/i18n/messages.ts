import type {
  AnimationDescriptor,
  ColorSwatch,
  Diagnostic,
  EasingType,
  InspectorFieldSpec,
  LatexSnippet,
  ObjectCategory,
  ObjectDescriptor,
} from "../core";
import { migrateLegacyStorage } from "../store/storageMigration";

export type Language = "en" | "zh";

export const LANG_STORAGE_KEY = "manim-stage:lang";

export function resolveInitialLanguage(): Language {
  migrateLegacyStorage();
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === "en" || saved === "zh") return saved;
  } catch {
    // ignore storage errors
  }
  if (typeof navigator !== "undefined" && navigator.language) {
    return navigator.language.toLowerCase().startsWith("zh") ? "zh" : "en";
  }
  return "en";
}

export function persistLanguage(lang: Language): void {
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // ignore
  }
  if (typeof document !== "undefined") {
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  }
}

export const MESSAGES = {
  en: {
    // Brand & TopBar
    brandTitle: "ManimStage",
    sceneTitlePlaceholder: "Scene title...",
    sceneTitleTooltip: "Click to edit scene title",
    templatesBtn: "Templates",
    templatesTooltip: "Open curated template gallery",
    projectsBtn: "Projects",
    projectsTooltip: "Open local projects library",
    quickSaveTooltip: "Save current scene to local library",
    undoTooltip: "Undo (Ctrl+Z)",
    redoTooltip: "Redo (Ctrl+Shift+Z)",
    envChecking: "Checking...",
    envReady: "Ready",
    envBasic: "Basic Mode",
    envMissing: "Missing Deps",
    envOffline: "Offline",
    envBadgeTooltip: "Open local Environment Doctor & cache manager",
    playgroundBadge: "Playground",
    playgroundBadgeTooltip: "Online Playground mode — click for local render instructions",
    qualityTooltip: "Select render resolution and frame rate",
    qualityDraft: "Draft 360p",
    qualityPreview: "Preview 480p",
    quality720: "HD 720p",
    quality1080: "Full HD 1080p",
    renderBtn: "Render",
    renderTooltip: "Render animation preview (Ctrl+Enter)",
    cancelRenderBtn: "Cancel",
    cancelRenderTooltip: "Abort active Manim render process",
    exportBtn: "Export",
    exportTooltip: "Export MP4 / Transparent WebM / GIF / PNG / Python / JSON",
    exportMp4: "Download MP4 Video",
    exportNeedRender: "Render first",
    exportTransparentWebm: "Transparent WebM (Alpha)",
    exportGif: "Export GIF Animation",
    exportTransparentGif: "Transparent GIF (Alpha)",
    exportTransparentPng: "Still Frame PNG (Transparent)",
    exportPy: "Export Manim .py Source",
    saveJson: "Save Project (.manim-stage.json)",
    importJson: "Import Project (.json)",
    settingsTooltip: "Workbench settings & tools",
    moreAutoPreview: "Auto-Preview (1.2s debounce)",
    moreAutoPreviewDisabledPlayground: "Unavailable in Playground mode",
    moreDisableCache: "Bypass Render Cache",
    moreCacheManager: "Env Doctor & Cache Manager",
    moreUnlockCode: "Unlock Free Code Edit",
    moreRestoreSync: "Restore Visual Sync",
    moreShortcuts: "Keyboard Shortcuts (?)",
    langSwitchTooltip: "Switch language (EN / 中文)",

    // Onboarding
    onboardingPrefix: "Quick Start:",
    onboardingBody:
      "Drag blocks directly on canvas → Select a formula & click \"✨ Derive Next\" → Press Ctrl+Enter to render",
    onboardingDismiss: "Got it",

    // Left Sidebar
    libraryTitle: "Blocks",
    libraryHint: "Click to add",
    needsLatexBadge: "Needs LaTeX",
    nonVisualBadge: "Param",
    sceneObjectsTitle: "Scene Objects",
    sceneObjectsEmpty: "No objects yet.\nClick any block above to add one!",
    outlinerDeriveTooltip: "✨ Derive next formula step (TransformMatchingTex)",
    outlinerDuplicateTooltip: "Duplicate object (Ctrl+D)",
    outlinerDeleteTooltip: "Delete object (Delete)",

    // Right Inspector
    tabObject: "Object",
    tabAnimation: "Animation",
    tabScene: "Scene",
    displayNameLabel: "Display Name",
    pyVarNameLabel: "Python Variable",
    corePropsTitle: "Properties & Dimensions",
    styleTitle: "Color & Opacity",
    opacityLabel: "Overall Opacity",
    placementTitle: "Position & Alignment",
    placementCenterReset: "Center",
    placementCoordsTab: "Coords",
    placementEdgeTab: "Edge Grid",
    placementNextToTab: "Relative",
    placementXLabel: "Horizontal X (left − / right +)",
    placementYLabel: "Vertical Y (down − / up +)",
    placementBoundsHint: "{aspect} frame bounds: X ∈ [-{halfW}, {halfW}], Y ∈ [-{halfH}, {halfH}].",
    placementBuffLabel: "Margin (buff)",
    placementRefTargetLabel: "Reference Object (next_to)",
    placementRefTargetPlaceholder: "-- Select reference object --",
    placementRefDirLabel: "Direction",
    placementSpacingLabel: "Spacing (buff)",
    dirUp: "Above (UP)",
    dirDown: "Below (DOWN)",
    dirLeft: "Left (LEFT)",
    dirRight: "Right (RIGHT)",
    edgeUL: "Top-Left",
    edgeUP: "Top",
    edgeUR: "Top-Right",
    edgeLEFT: "Left",
    edgeCENTER: "Center",
    edgeRIGHT: "Right",
    edgeDL: "Bottom-Left",
    edgeDOWN: "Bottom",
    edgeDR: "Bottom-Right",
    dotBoundToAxesNote:
      "This dot is linked to an Axes / curve and positioned dynamically via axes.c2p / i2gp. Clear the linked Axes to drag freely in world coordinates.",
    valueTrackerNote:
      "ValueTracker is a non-visual parameter controller (never rendered directly). Link it to an Area, Curve Dot, or Dynamic Tangent Line, then animate it with Set Value.",
    quickAnimateTitle: "Quick Animate",
    quickAnimateHint: "1-click append",
    quickAppear: "Appear",
    quickIndicate: "Highlight",
    quickMove: "Move",
    quickScale: "Scale",
    quickColor: "Color",
    quickExit: "Fade Out",
    quickSetValue: "⚡ Animate Value (set_value)",
    noObjectSelectedTitle: "No object selected",
    noObjectSelectedDesc:
      "Select an object in the left outliner or click directly on the interactive canvas to edit its properties.",
    selectFirstObjectBtn: "Select First Object",

    // Formula Derive Wizard
    deriveCtaTitle: "Derive Next Step (Smooth Morph)",
    deriveCtaBadge: "1-Click",
    deriveCtaDesc:
      "Clone formula, auto-isolate shared tokens, and append TransformMatchingTex",
    deriveWizardTitle: "1-Click Formula Derivation",
    deriveOriginalLabel: "Original ({name})",
    deriveNextLabel: "Next Step Formula (edit or simplify LaTeX)",
    deriveNextPlaceholder: "Enter derived LaTeX formula...",
    derivePreviewLabel: "Live Preview (0ms KaTeX)",
    deriveSharedTokensLabel: "Auto-detected shared tokens",
    deriveTokensCount: "{count}",
    deriveNoTokens:
      "No common tokens detected yet — Manim will cross-fade smoothly.",
    deriveCancel: "Cancel",
    deriveConfirm: "Create Morph Step",
    smartMatchBtn: "Smart Match",
    latexPlaceholder: "Enter LaTeX math, e.g. \\frac{a}{b}",
    latexQuickTitle: "Quick LaTeX Snippets (insert at cursor)",
    latexLivePreview: "Live Preview (0ms KaTeX)",
    latexIncomplete: "Syntax incomplete",
    latexEmptyHint: "Type LaTeX above for instant preview",
    exprPlaceholder: "e.g. sin(x) or 0.5*x**2 - 1",
    exprSafePrefix: "Safe expr →",
    stringListPlaceholder: "Add isolated token, e.g. x or =",
    stringListTip:
      "Tip: Isolating shared symbols (e.g. x, =, \\sin) lets TransformMatchingTex morph matching parts smoothly.",
    range2CustomToggle: "Custom x-range (unchecked follows Axes range)",
    range3Min: "Min",
    range3Max: "Max",
    range3Step: "Step",
    range2Start: "Start x₁",
    range2End: "End x₂",
    boolOn: "Enabled",
    boolOff: "Disabled",
    objectRefEmptyOptional: "-- None (free / default) --",
    objectRefEmptyRequired: "-- Select target object --",

    // Animation & Scene Inspector
    animTargetLabel: "Target Object",
    animTypeLabel: "Animation Type",
    animDurationLabel: "Duration (sec)",
    animEasingLabel: "Easing (rate_func)",
    animCustomParamsTitle: "Animation Parameters",
    waitCardTitle: "Wait / Pause Step",
    waitCardDesc: "Give viewers time to absorb formulas and visuals",
    waitLabelInput: "Step Label",
    waitLabelPlaceholder: "e.g. Pause to explain",
    waitDurationLabel: "Wait Duration",
    noAnimSelectedTitle: "No timeline item selected",
    noAnimSelectedDesc:
      "Click any animation chip or Wait card in the bottom Timeline to customize its timing, easing, and parameters.",
    sceneBasicTitle: "Scene Metadata",
    sceneTitleField: "Title",
    sceneDescField: "Description (optional)",
    sceneDescPlaceholder: "Short note about this animation...",
    sceneClassField: "Manim Scene Class Name",
    sceneAspectBgTitle: "Aspect Ratio & Background",
    aspect169: "16:9 Wide",
    aspect169Desc: "YouTube / Slides",
    aspect916: "9:16 Vertical",
    aspect916Desc: "Shorts / Reels",
    aspect11: "1:1 Square",
    aspect11Desc: "Social / Docs",
    sceneBgColorLabel: "Stage Background Color",
    sceneDefaultFontLabel: "Default Text Font (optional)",
    sceneFontPlaceholder: "e.g. Noto Sans, DejaVu Sans, PingFang SC, Microsoft YaHei",

    // Stage & Video & CodeViewer (shared with stage-canvas)
    stageViewCanvas: "Canvas",
    stageViewVideo: "Video",
    stageViewSplit: "Split",
    stageViewCode: "Live .py",
    stageOverlayToggle: "Overlay",
    stageFocusEnter: "Focus",
    stageFocusExit: "Exit Focus",
    stageLogs: "Logs",
    stageAutoRenderOn: "Auto",
    stageCached: "Cache Hit",
    stageLastRender: "Rendered in {sec}s",
    stageUnrenderedBanner: "Changes pending — click Render (Ctrl+Enter)",
    stageSchematicCaption: "Interactive Manim canvas (drag to position)",
    stageRenderNow: "Render Video",
    stagePlaygroundBanner: "Online Playground · Copy .py to render locally",
    stageCopyPyLocal: "Copy .py",
    stageStillPngBadge: "Still Frame PNG",
    stageTransparentWebmBadge: "Transparent WebM",
    stageTransparentGifBadge: "Transparent GIF",
    stageGifBadge: "GIF Preview",
    stageRenderingTitle: "Rendering with Manim CE",
    stageViewLogs: "View live logs",
    stageLogsTitle: "Manim Live Render Logs (SSE)",
    stageLogsCollapse: "Hide",
    stageNoLogs: "No log output yet. Click Render to stream live Manim progress.",
    stageCanvasLinkedBadge: "Linked",
    stageCanvasCenter: "Center",
    stageCanvasDerive: "Derive Next",
    stageCanvasDuplicate: "Duplicate",
    stageCanvasDelete: "Delete",
    stageCanvasConvertedHint: "Switched to free coordinates",
    stageCanvasNoSnapHint: "Snap off (Alt)",
    stageCanvasEmptyVideo: "No rendered video yet",
    stageCanvasSwitchToCanvas: "Edit on Canvas",

    codeSyncBadge: "Live-synced with visual blocks",
    codeSyncCompact: "Synced",
    codeUnlockedBadge: "Free Code Edit (edits render directly)",
    codeUnlockedCompact: "Free Edit",
    codeUnlockBtn: "Unlock Free Edit",
    codeUnlockCompact: "Unlock",
    codeRestoreBtn: "Restore Visual Sync",
    codeRestoreCompact: "Sync",
    codeCopyBtn: "Copy",
    codeCopiedBtn: "Copied",
    codeDownloadPy: "Export .py",
    codeLinesUnit: "{count} lines · Manim CE",

    videoPlay: "Play (Space)",
    videoPause: "Pause (Space)",
    videoPrevFrame: "Previous frame",
    videoNextFrame: "Next frame",
    videoLoop: "Loop playback",
    videoSpeed: "Playback speed",
    videoSnapshotPng: "Snapshot PNG",
    videoDownloadMedia: "Download",
    videoFullscreen: "Fullscreen",

    errorCategoryLatex: "LaTeX Error",
    errorCategorySyntax: "Python Syntax Error",
    errorCategoryRuntime: "Runtime Error",
    errorCategoryEnv: "Missing Dependency",
    errorCategoryTimeout: "Render Timeout",
    errorCategoryCancelled: "Cancelled",
    errorCategoryUnknown: "Render Error",
    errorLine: "Line {line}",
    errorLocateBtn: "Locate Block / Code Line",
    errorEnvDoctorBtn: "Open Env Doctor",
    errorShowRaw: "Show raw log",
    errorHideRaw: "Hide raw log",

    // Timeline (shared with stage-canvas)
    timelineTitle: "Timeline",
    timelineStepsCount: "{count} steps",
    timelineTotalDuration: "Total {sec}s",
    timelineAddPlay: "Play Step",
    timelineAddWait: "Wait",
    timelineClearStage: "Clear Stage",
    timelineClearStageTip: "Fade out all currently active visual objects (skips ValueTrackers)",
    timelineClearStageEmptyTip: "No active visual objects to clear at timeline end",
    timelineEmpty: "Timeline is empty — add a block from the left or click \"+ Play Step\".",
    timelineAddParallel: "Parallel",
    timelineJoinParallel: "Add",
    timelineCancel: "Cancel",
    timelinePreviewStep: "Preview only this step",
    timelineStillPng: "Render still PNG at this step",
    timelineStepDisabledTip: "Enable step and add actions to preview",
    timelineFreeCodeDisabledTip: "Restore Visual Sync to use per-step preview",
    timelineDuplicateStep: "Duplicate step",
    timelineDisableStep: "Skip step",
    timelineEnableStep: "Enable step",
    timelineDeleteStep: "Delete step",
    timelineMoveLeft: "Move earlier",
    timelineMoveRight: "Move later",
    timelineSeekHere: "Seek video to {sec}s",
    timelineEmptyStepHint: "No actions yet",
    timelineDeletedObj: "Deleted object",

    // Modals
    closeBtn: "Close",
    doneBtn: "Done",
    galleryTitle: "Template Gallery",
    galleryCountBadge: "{count} Ready-to-Use",
    gallerySubtitle:
      "Start instantly with calculus linkages, formula derivations, geometry demos, and 9:16 vertical shorts",
    galleryFilterAll: "All",
    galleryFilterMath: "Formula Proof",
    galleryFilterGraph: "Graphs & Calculus",
    galleryFilterGeometry: "Geometry",
    galleryFilterShorts: "9:16 Shorts",
    galleryEmpty: "No templates match this category.",
    galleryHasLatex: "LaTeX",
    galleryNoLatex: "No LaTeX",
    galleryCurrentBadge: "Active",
    galleryObjectsCount: "{count} objects",
    galleryStepsCount: "{count} steps",
    galleryLoadBtn: "Load",

    projectsTitle: "Local Projects Library",
    projectsSubtitle:
      "Saved locally in your browser. Switch, duplicate, rename, or export .manim-stage.json anytime.",
    projectsSaveCurrent: "Save Current",
    projectsSaveCopy: "Save Copy",
    projectsImportJson: "Import .json",
    projectsNewBlank: "New Blank",
    projectsEmptyTitle: "No saved local projects yet",
    projectsEmptyDesc:
      "Click \"Save Current\" above to store your current scene in the local browser library.",
    projectsCurrentBadge: "Open",
    projectsOpenBtn: "Open",
    projectsFooterCount: "{count} local projects · Export .manim-stage.json for backup",
    timeJustNow: "Just now",
    timeMinsAgo: "{n}m ago",
    timeHoursAgo: "{n}h ago",

    shortcutsTitle: "Keyboard Shortcuts",
    shortcutsSubtitle: "Use ⌘ Command instead of Ctrl on macOS",
    shortcutsFooterHint: "Tip: Double-click any pane divider to reset its default size",
    shortcutsGotIt: "Got it",
    shortcutGroupRender: "Render & Playback",
    shortcutGroupEdit: "Editing & Canvas",
    shortcutGroupNav: "Views & Navigation",
    scRender: "Render animation preview",
    scRenderNote: "Works even inside text inputs",
    scSpace: "Play / Pause video",
    scSpaceNote: "In Video or Split mode",
    scUndo: "Undo last change",
    scUndoNote: "Canvas drags coalesce into 1 step",
    scRedo: "Redo (or Ctrl + Y)",
    scDuplicate: "Duplicate selected object",
    scDelete: "Delete selected object",
    scDeleteNote: "Also supports Backspace",
    scAltDrag: "Disable magnetic snap while dragging",
    scView1: "Switch to Canvas view",
    scView2: "Switch to Video Preview",
    scView3: "Switch to Split View (Stage + Code)",
    scView4: "Switch to Live .py Editor",
    scFocus: "Toggle Focus Mode (hide sidebars)",
    scHelp: "Toggle this shortcuts panel",

    envTitle: "Environment Doctor",
    envSubtitle: "Checks Python, Manim CE, FFmpeg, LaTeX, ASCII render workdir & cache",
    envOfflineTitle: "Local FastAPI render backend is not reachable",
    envOfflineDesc:
      "Start the local backend (default http://127.0.0.1:8765) to render MP4/WebM/GIF/PNG. You can still design visually, inspect live Python code, and save projects.",
    envFullReadyTitle:
      "Full render environment ready — all 14 blocks (including LaTeX) & MP4/WebM/GIF/PNG exports work",
    envBasicReadyTitle: "Basic mode ready — LaTeX toolchain not detected",
    envMissingTitle: "Core render dependencies missing — install highlighted items to render",
    envNoLatexNote:
      "Tip: Even without LaTeX, Text, Axes, Curves, Area, ValueTracker, NumberLine, and Geometry blocks render smoothly.",
    envScanning: "Scanning local environment...",
    envWorkdirTitle: "Isolated Render Workdir (prevents non-ASCII path issues)",
    envWorkdirOk: "Pure ASCII ✓",
    envWorkdirWarn: "Non-ASCII Path",
    envToolPath: "Path:",
    envCopyCmd: "Copy",
    envCopiedCmd: "Copied",
    envCacheTitle: "Local Render Cache (L1 Instant Reuse)",
    envCacheSummary: "{count} cached renders · {size}",
    envClearCache: "Clear Cache",
    envClearingCache: "Clearing...",
    envPlatform: "Platform:",
    envRecheck: "Recheck",
    envRechecking: "Checking...",
    envStatusOk: "OK",
    envStatusWarning: "Warning",
    envStatusMissing: "Missing",
    envStatusNa: "N/A",

    playgroundTitle: "Online Playground Mode",
    playgroundSubtitle: "Visual design + live Manim CE Python code in your browser",
    playgroundBody:
      "You are running ManimStage in static Online Playground mode (no local Python/Manim backend connected). Design visually, tweak formulas with 0ms KaTeX preview, then copy or download the generated .py file to render locally — or run ManimStage locally in 1 command!",
    playgroundCopyPy: "Copy .py Code",
    playgroundDownloadPy: "Download .py",
    playgroundLocalTitle: "Render Locally with ManimStage (1 Command)",
    playgroundRetryBackend: "Retry Local Backend",
    playgroundRetrying: "Connecting...",
    playgroundBackendConnected: "Connected to local ManimStage backend!",
    playgroundBackendStillOffline: "No local backend detected at 127.0.0.1:8765",

    // Toasts
    toastSavedProject: "Saved \"{title}\" to local projects",
    toastSavedCopy: "Saved copy \"{title}\"",
    toastOpenedProject: "Opened project \"{title}\"",
    toastCreatedBlank: "Created blank scene ({aspect})",
    toastRenamedProject: "Project renamed",
    toastDeletedProject: "Deleted project \"{title}\"",
    toastLoadedTemplate: "Loaded template \"{title}\"",
    toastImportedProject: "Imported project \"{title}\"",
    toastImportFailed: "Import failed: {error}",
    toastExportedPy: "Exported {filename}",
    toastSavedJson: "Saved {filename}",
    toastDownloadStarted: "Downloading {ext}...",
    toastAddedObject: "Added \"{name}\" with entrance animation",
    toastAddedNonVisual: "Added parameter controller \"{name}\" (link it to Area / Dot / Tangent)",
    toastAddedLatexWarn: "Added \"{name}\" (install LaTeX to render MathTex)",
    toastDuplicatedObject: "Duplicated object",
    toastDeletedObject: "Removed \"{name}\" and linked actions",
    toastDerivedFormula: "Created next formula & morph step ({count} shared tokens aligned)",
    toastDeriveFailed: "Could not derive formula — check LaTeX input",
    toastSmartMatched: "Aligned {count} shared tokens between \"{a}\" & \"{b}\"",
    toastSmartMatchEmpty: "No shared tokens found between paired formulas",
    toastQuickAnimAdded: "Appended \"{label}\" step to timeline",
    toastQuickAnimUnsupported: "Selected object does not support \"{label}\"",
    toastClearStageAdded: "Added Clear Stage step fading out {count} active visual objects",
    toastClearStageEmpty: "No active visual objects remaining to clear",
    toastAutoRenderOn: "Auto-Preview enabled (renders 1.2s after edits)",
    toastAutoRenderOff: "Auto-Preview disabled (press Ctrl+Enter to render)",
    toastCopiedPy: "Copied Manim Python source",
    toastCopiedCmd: "Command copied to clipboard",
    toastCopyFailed: "Copy failed — please copy manually",
    toastRestoredSync: "Restored live visual sync",
    toastCacheCleared: "Cleared {count} cached files ({size} freed)",
    toastCacheClearFailed: "Failed to clear cache — check local backend",
    toastCacheHit: "Cache hit — instant 0s preview!",
    toastRenderDone: "Render complete ({sec}s)",
    toastRenderCancelled: "Render cancelled",
    toastExportStarted: "Generating {label}...",
    toastExportReadyCache: "{label} ready (cache hit), downloading!",
    toastExportDone: "{label} complete ({sec}s), downloading!",
    toastExportFailed: "{label} failed: {title}",
    toastCompileError: "Cannot render: {message}",
    toastFixErrorsFirst: "Please fix highlighted validation errors before rendering",
    toastStepPreviewEmpty: "This step has no active actions to preview",
    toastAddObjFirst: "Add an object from the left library first",
  },
  zh: {
    // Brand & TopBar
    brandTitle: "ManimStage",
    sceneTitlePlaceholder: "输入场景标题...",
    sceneTitleTooltip: "点击直接修改动画场景标题",
    templatesBtn: "模板",
    templatesTooltip: "打开精选教学模板中心",
    projectsBtn: "作品",
    projectsTooltip: "打开我的本地作品库",
    quickSaveTooltip: "一键保存当前作品到本地作品库",
    undoTooltip: "撤销 (Ctrl+Z)",
    redoTooltip: "重做 (Ctrl+Shift+Z)",
    envChecking: "检测中...",
    envReady: "环境就绪",
    envBasic: "基础模式",
    envMissing: "缺少依赖",
    envOffline: "未连接",
    envBadgeTooltip: "查看本机环境体检与缓存管理",
    playgroundBadge: "Playground",
    playgroundBadgeTooltip: "在线体验模式 — 点击查看本地一键渲染指南",
    qualityTooltip: "选择渲染分辨率与帧率档位",
    qualityDraft: "极速草稿 360p",
    qualityPreview: "标清预览 480p",
    quality720: "高清 720p",
    quality1080: "全高清 1080p",
    renderBtn: "渲染预览",
    renderTooltip: "渲染当前动画预览 (Ctrl+Enter)",
    cancelRenderBtn: "取消",
    cancelRenderTooltip: "立即中止当前 Manim 渲染进程",
    exportBtn: "导出",
    exportTooltip: "导出 MP4 / 透明 WebM / GIF / 静帧 PNG / Python / 工程",
    exportMp4: "下载 MP4 视频",
    exportNeedRender: "需先渲染",
    exportTransparentWebm: "导出透明 WebM (Alpha)",
    exportGif: "导出 GIF 动图",
    exportTransparentGif: "导出透明 GIF (Alpha)",
    exportTransparentPng: "导出透明静帧 PNG",
    exportPy: "导出标准 Manim .py 源码",
    saveJson: "保存工程 (.manim-stage.json)",
    importJson: "导入工程 (.json)",
    settingsTooltip: "更多工作台设置与工具",
    moreAutoPreview: "自动预览（停顿 1.2s 自动渲染）",
    moreAutoPreviewDisabledPlayground: "在线 Playground 模式下不可用",
    moreDisableCache: "强制全量重渲（跳过缓存）",
    moreCacheManager: "环境体检与缓存管理",
    moreUnlockCode: "解锁自由源码编辑",
    moreRestoreSync: "恢复可视化同步",
    moreShortcuts: "快捷键速查 (?)",
    langSwitchTooltip: "切换界面语言 (中文 / EN)",

    // Onboarding
    onboardingPrefix: "新手 3 步上手：",
    onboardingBody:
      "直接拖拽画布调位置 → 选中公式点「✨ 推导下一步」→ 按 Ctrl+Enter 渲染视频",
    onboardingDismiss: "我知道了",

    // Left Sidebar
    libraryTitle: "积木库",
    libraryHint: "点击即添加",
    needsLatexBadge: "需 LaTeX",
    nonVisualBadge: "参数",
    sceneObjectsTitle: "场景对象",
    sceneObjectsEmpty: "当前场景还没有对象。\n点击上方积木块即可一键创建！",
    outlinerDeriveTooltip: "✨ 推导下一步（公式平滑变形）",
    outlinerDuplicateTooltip: "复制此对象 (Ctrl+D)",
    outlinerDeleteTooltip: "删除此对象 (Delete)",

    // Right Inspector
    tabObject: "对象属性",
    tabAnimation: "动画属性",
    tabScene: "场景设置",
    displayNameLabel: "显示名称",
    pyVarNameLabel: "Python 变量名",
    corePropsTitle: "核心内容与参数",
    styleTitle: "外观颜色与透明度",
    opacityLabel: "整体不透明度",
    placementTitle: "位置与对齐布局",
    placementCenterReset: "归中",
    placementCoordsTab: "自由坐标",
    placementEdgeTab: "九宫格",
    placementNextToTab: "相对定位",
    placementXLabel: "水平位置 X（左负右正）",
    placementYLabel: "垂直位置 Y（下负上正）",
    placementBoundsHint: "当前 {aspect} 舞台范围：X ∈ [-{halfW}, {halfW}]，Y ∈ [-{halfH}, {halfH}]。",
    placementBuffLabel: "边距留白 (buff)",
    placementRefTargetLabel: "参照对象（紧挨着谁排列）",
    placementRefTargetPlaceholder: "-- 请选择参照对象 --",
    placementRefDirLabel: "相对方向",
    placementSpacingLabel: "间距 (buff)",
    dirUp: "正上方 (UP)",
    dirDown: "正下方 (DOWN)",
    dirLeft: "正左侧 (LEFT)",
    dirRight: "正右侧 (RIGHT)",
    edgeUL: "左上",
    edgeUP: "正上",
    edgeUR: "右上",
    edgeLEFT: "正左",
    edgeCENTER: "居中",
    edgeRIGHT: "正右",
    edgeDL: "左下",
    edgeDOWN: "正下",
    edgeDR: "右下",
    dotBoundToAxesNote:
      "当前标记点已绑定坐标系或曲线，位置由数据坐标 / ValueTracker 自动联动计算。取消绑定坐标系后即可自由拖拽世界坐标。",
    valueTrackerNote:
      "参数追踪器 (ValueTracker) 为非可视数值控制器，不会直接绘制在画面上。将其关联到「面积阴影」「曲线动点」或「动态切线」后，使用「修改追踪值 (set_value)」即可驱动 3B1B 级动态联动动画！",
    quickAnimateTitle: "快速添加动画",
    quickAnimateHint: "1 键追加",
    quickAppear: "出现",
    quickIndicate: "高亮",
    quickMove: "移动",
    quickScale: "缩放",
    quickColor: "变色",
    quickExit: "退场",
    quickSetValue: "⚡ 添加数值变化动画 (set_value)",
    noObjectSelectedTitle: "未选中任何场景对象",
    noObjectSelectedDesc:
      "在左侧「场景对象」列表中点击任意积木，或直接在交互画布中点击并拖拽元素即可调整属性。",
    selectFirstObjectBtn: "选中第一个对象",

    // Formula Derive Wizard
    deriveCtaTitle: "推导下一步（公式平滑变形）",
    deriveCtaBadge: "1 键生成",
    deriveCtaDesc:
      "自动复制公式、识别公共符号并创建 TransformMatchingTex 变形步骤",
    deriveWizardTitle: "1 键公式推导（平滑变形）",
    deriveOriginalLabel: "原公式（{name}）",
    deriveNextLabel: "新一步公式（修改或化简下方 LaTeX）",
    deriveNextPlaceholder: "输入推导后的下一步 LaTeX 公式...",
    derivePreviewLabel: "新公式实时预览（0ms KaTeX）",
    deriveSharedTokensLabel: "自动识别的公共对齐片段",
    deriveTokensCount: "{count} 个",
    deriveNoTokens: "未检测到相同符号，将按整体平滑淡变过渡。",
    deriveCancel: "取消",
    deriveConfirm: "生成变形步骤",
    smartMatchBtn: "智能匹配",
    latexPlaceholder: "输入 LaTeX 数学公式，例如 \\frac{a}{b}",
    latexQuickTitle: "快捷公式符号（点击插入光标处）",
    latexLivePreview: "实时公式预览（0ms KaTeX）",
    latexIncomplete: "语法待补全",
    latexEmptyHint: "在上方输入 LaTeX 即可实时预览",
    exprPlaceholder: "例如 sin(x) 或 0.5*x**2 - 1",
    exprSafePrefix: "安全表达式 →",
    stringListPlaceholder: "输入需独立匹配的符号，如 x 或 =",
    stringListTip:
      "小贴士：填写公式中的公共符号（如 x、=、\\sin），可以让「公式平滑变形」自动对齐相同部分！",
    range2CustomToggle: "自定义绘制区间（不勾选则跟随坐标轴范围）",
    range3Min: "最小",
    range3Max: "最大",
    range3Step: "步长",
    range2Start: "起点 x₁",
    range2End: "终点 x₂",
    boolOn: "已开启",
    boolOff: "已关闭",
    objectRefEmptyOptional: "-- 不绑定（使用自由/默认设置） --",
    objectRefEmptyRequired: "-- 请选择关联对象 --",

    // Animation & Scene Inspector
    animTargetLabel: "作用对象",
    animTypeLabel: "动画类型",
    animDurationLabel: "动画时长 (秒)",
    animEasingLabel: "速度曲线（缓动）",
    animCustomParamsTitle: "动画专属参数",
    waitCardTitle: "停顿留白步骤 (Wait)",
    waitCardDesc: "让观众有时间消化当前画面与公式",
    waitLabelInput: "步骤备注名",
    waitLabelPlaceholder: "例如：停顿讲解",
    waitDurationLabel: "停顿时长",
    noAnimSelectedTitle: "未选中时间轴动画项",
    noAnimSelectedDesc:
      "在底部「时间轴」中点击任意动画标签或停顿卡片，即可调整动画类型、时长、缓动曲线与目标参数。",
    sceneBasicTitle: "场景基础信息",
    sceneTitleField: "动画标题",
    sceneDescField: "场景说明（可选）",
    sceneDescPlaceholder: "写一段简短的教学场景介绍...",
    sceneClassField: "Manim Scene 类名（Python 标识符）",
    sceneAspectBgTitle: "画布比例与背景",
    aspect169: "横屏 16:9",
    aspect169Desc: "B站 / 课堂宽屏",
    aspect916: "竖屏 9:16",
    aspect916Desc: "抖音 / 短视频",
    aspect11: "方屏 1:1",
    aspect11Desc: "公众号 / 封面",
    sceneBgColorLabel: "舞台背景色",
    sceneDefaultFontLabel: "默认文字字体（可选，留空使用系统字体）",
    sceneFontPlaceholder: "例如 Noto Sans、DejaVu Sans、Microsoft YaHei、PingFang SC",

    // Stage & Video & CodeViewer
    stageViewCanvas: "画布排布",
    stageViewVideo: "视频预览",
    stageViewSplit: "双栏分屏",
    stageViewCode: "实时 .py",
    stageOverlayToggle: "叠加示意图",
    stageFocusEnter: "专注全屏",
    stageFocusExit: "退出全屏",
    stageLogs: "渲染日志",
    stageAutoRenderOn: "自动预览",
    stageCached: "缓存命中",
    stageLastRender: "上次渲染 {sec}s",
    stageUnrenderedBanner: "参数已更新，点击「渲染预览」生成最新动画 (Ctrl+Enter)",
    stageSchematicCaption: "交互式 Manim 舞台（可直接拖拽定位）",
    stageRenderNow: "立即渲染视频",
    stagePlaygroundBanner: "Online Playground · 点击复制 .py 本地运行",
    stageCopyPyLocal: "复制 .py",
    stageStillPngBadge: "静帧真图 PNG",
    stageTransparentWebmBadge: "透明 WebM",
    stageTransparentGifBadge: "透明 GIF",
    stageGifBadge: "GIF 动图预览",
    stageRenderingTitle: "正在调用 Manim CE 渲染",
    stageViewLogs: "查看实时日志",
    stageLogsTitle: "Manim 实时渲染日志流 (SSE)",
    stageLogsCollapse: "收起",
    stageNoLogs: "暂无日志输出。点击「渲染预览」后将在此实时显示进度与日志。",
    stageCanvasLinkedBadge: "联动",
    stageCanvasCenter: "居中",
    stageCanvasDerive: "推导下一步",
    stageCanvasDuplicate: "复制",
    stageCanvasDelete: "删除",
    stageCanvasConvertedHint: "已切换为自由坐标",
    stageCanvasNoSnapHint: "关闭磁吸 (Alt)",
    stageCanvasEmptyVideo: "尚未生成渲染成品",
    stageCanvasSwitchToCanvas: "回到画布排布",

    codeSyncBadge: "与可视化积木实时同步",
    codeSyncCompact: "实时同步",
    codeUnlockedBadge: "自由编辑模式（可直接修改源码并渲染）",
    codeUnlockedCompact: "自由编辑",
    codeUnlockBtn: "解锁自由编辑",
    codeUnlockCompact: "解锁",
    codeRestoreBtn: "恢复可视化同步",
    codeRestoreCompact: "恢复同步",
    codeCopyBtn: "复制",
    codeCopiedBtn: "已复制",
    codeDownloadPy: "导出 .py",
    codeLinesUnit: "{count} 行 · Manim CE",

    videoPlay: "播放 (Space)",
    videoPause: "暂停 (Space)",
    videoPrevFrame: "上一帧",
    videoNextFrame: "下一帧",
    videoLoop: "循环播放",
    videoSpeed: "播放倍速",
    videoSnapshotPng: "截屏 PNG",
    videoDownloadMedia: "下载文件",
    videoFullscreen: "全屏",

    errorCategoryLatex: "LaTeX 公式错误",
    errorCategorySyntax: "Python 语法错误",
    errorCategoryRuntime: "动画运行错误",
    errorCategoryEnv: "渲染环境缺失",
    errorCategoryTimeout: "渲染超时",
    errorCategoryCancelled: "已取消",
    errorCategoryUnknown: "渲染异常",
    errorLine: "第 {line} 行",
    errorLocateBtn: "定位到出错积木 / 代码行",
    errorEnvDoctorBtn: "打开环境体检",
    errorShowRaw: "查看原始日志",
    errorHideRaw: "收起原始日志",

    // Timeline
    timelineTitle: "分步时间轴",
    timelineStepsCount: "共 {count} 步",
    timelineTotalDuration: "总时长 {sec}s",
    timelineAddPlay: "动画步骤",
    timelineAddWait: "停顿",
    timelineClearStage: "一键清场",
    timelineClearStageTip: "为当前画面上所有可见对象一键添加 FadeOut 退场（自动跳过 ValueTracker）",
    timelineClearStageEmptyTip: "时间轴末尾当前没有需要退场的可见对象",
    timelineEmpty: "时间轴还是空的 — 从左侧添加积木或点击「+ 动画步骤」开始编排。",
    timelineAddParallel: "并行动画",
    timelineJoinParallel: "加入并行",
    timelineCancel: "取消",
    timelinePreviewStep: "仅预览此步（秒级跳过前序动画）",
    timelineStillPng: "渲染当前步真实静帧 PNG",
    timelineStepDisabledTip: "启用且包含动画项的步骤才可单步预览",
    timelineFreeCodeDisabledTip: "请先恢复可视化同步后再使用单步预览",
    timelineDuplicateStep: "复制此步骤",
    timelineDisableStep: "跳过此步骤",
    timelineEnableStep: "启用此步骤",
    timelineDeleteStep: "删除此步骤",
    timelineMoveLeft: "前移一步",
    timelineMoveRight: "后移一步",
    timelineSeekHere: "跳转到 {sec}s",
    timelineEmptyStepHint: "暂无动画，点击下方添加",
    timelineDeletedObj: "已删除对象",

    // Modals
    closeBtn: "关闭",
    doneBtn: "完成",
    galleryTitle: "精选教学模板中心",
    galleryCountBadge: "{count} 套开箱即用",
    gallerySubtitle: "一键载入 3B1B 动态微积分联动、公式推导、几何演示与 9:16 竖屏短视频案例",
    galleryFilterAll: "全部",
    galleryFilterMath: "数学推导",
    galleryFilterGraph: "函数图像",
    galleryFilterGeometry: "几何演示",
    galleryFilterShorts: "竖屏短视频",
    galleryEmpty: "该分类下暂无模板，请切换其他分类查看。",
    galleryHasLatex: "含 LaTeX",
    galleryNoLatex: "免 LaTeX",
    galleryCurrentBadge: "当前模板",
    galleryObjectsCount: "{count} 对象",
    galleryStepsCount: "{count} 步骤",
    galleryLoadBtn: "加载模板",

    projectsTitle: "我的本地作品库",
    projectsSubtitle: "自动持久化到本地浏览器，随时切换、复用与导出 .manim-stage.json 备份",
    projectsSaveCurrent: "保存当前作品",
    projectsSaveCopy: "另存为副本",
    projectsImportJson: "导入 .json",
    projectsNewBlank: "新建空白场景",
    projectsEmptyTitle: "本地作品库还是空的",
    projectsEmptyDesc: "点击左上角「保存当前作品」，即可把你正在编辑的数学动画存入本地作品库。",
    projectsCurrentBadge: "当前打开",
    projectsOpenBtn: "打开",
    projectsFooterCount: "共 {count} 个本地作品 · 支持导出 .manim-stage.json 备份",
    timeJustNow: "刚刚",
    timeMinsAgo: "{n} 分钟前",
    timeHoursAgo: "{n} 小时前",

    shortcutsTitle: "工作台快捷键速查",
    shortcutsSubtitle: "macOS 用户可将 Ctrl 替换为 ⌘ Command",
    shortcutsFooterHint: "提示：双击面板分割线可恢复默认布局宽度",
    shortcutsGotIt: "知道了",
    shortcutGroupRender: "渲染与播放",
    shortcutGroupEdit: "编辑与画布操作",
    shortcutGroupNav: "视图与高效导航",
    scRender: "渲染当前动画预览",
    scRenderNote: "任意输入框内也生效",
    scSpace: "视频播放 / 暂停",
    scSpaceNote: "视频预览或分屏模式下",
    scUndo: "撤销上一步修改",
    scUndoNote: "画布拖拽自动合并为 1 步",
    scRedo: "重做（或 Ctrl + Y）",
    scDuplicate: "复制当前选中的积木对象",
    scDelete: "删除当前选中的积木对象",
    scDeleteNote: "亦支持 Backspace",
    scAltDrag: "画布拖拽时临时关闭磁吸对齐",
    scView1: "切换到「画布排布」交互舞台",
    scView2: "切换到「视频预览」专业播放器",
    scView3: "切换到「双栏分屏」所见即源码模式",
    scView4: "切换到「实时 .py」全屏源码视图",
    scFocus: "切换「专注全屏模式」（收起左右栏）",
    scHelp: "打开 / 关闭此快捷键速查面板",

    envTitle: "本地渲染环境体检（Env Doctor）",
    envSubtitle: "检测 Python、Manim CE、FFmpeg、LaTeX、纯 ASCII 渲染目录与缓存状态",
    envOfflineTitle: "无法连接到本地 FastAPI 渲染服务",
    envOfflineDesc:
      "请先启动本地后端服务（默认 http://127.0.0.1:8765）。您依然可以继续编辑积木、拖拽画布、预览实时 Python 源码和保存工程。",
    envFullReadyTitle:
      "完整渲染环境已就绪 — 全部 14 种积木（含 LaTeX 公式）与 MP4/WebM/GIF/PNG 导出均可使用",
    envBasicReadyTitle: "基础模式已就绪 — 暂未检测到完整 LaTeX 工具链",
    envMissingTitle: "缺少核心渲染依赖 — 请先安装标红组件后再渲染视频",
    envNoLatexNote:
      "提示：即使暂未安装 LaTeX，仍可使用文字、坐标函数、面积阴影、参数追踪器、数轴和几何积木完整生成动画。",
    envScanning: "正在扫描本机环境，请稍候...",
    envWorkdirTitle: "隔离渲染工作目录（防中文路径报错）",
    envWorkdirOk: "纯 ASCII 路径 ✓",
    envWorkdirWarn: "含非 ASCII 字符",
    envToolPath: "路径：",
    envCopyCmd: "复制命令",
    envCopiedCmd: "已复制",
    envCacheTitle: "本地渲染缓存（L1 极速复用）",
    envCacheSummary: "已缓存 {count} 个渲染成品 · 占用 {size}",
    envClearCache: "清理缓存",
    envClearingCache: "清理中...",
    envPlatform: "运行平台：",
    envRecheck: "重新检测",
    envRechecking: "检测中...",
    envStatusOk: "正常",
    envStatusWarning: "建议优化",
    envStatusMissing: "未安装",
    envStatusNa: "不适用",

    playgroundTitle: "在线体验模式（Online Playground）",
    playgroundSubtitle: "在浏览器中可视化编排动画并实时生成标准 Manim CE Python 源码",
    playgroundBody:
      "当前页面运行在静态在线体验模式（未连接本地 Python / Manim 渲染引擎）。您可以无障碍拖拽画布、使用 0ms KaTeX 预览公式，然后一键复制或下载 .py 脚本到本地渲染，或一条命令启动本地完整版 ManimStage！",
    playgroundCopyPy: "一键复制 .py 源码",
    playgroundDownloadPy: "下载 .py 文件",
    playgroundLocalTitle: "本地一键启动完整渲染版",
    playgroundRetryBackend: "重新检测本地后端",
    playgroundRetrying: "连接中...",
    playgroundBackendConnected: "已成功连接到本地 ManimStage 渲染引擎！",
    playgroundBackendStillOffline: "暂未检测到本地服务 (http://127.0.0.1:8765)",

    // Toasts
    toastSavedProject: "已保存「{title}」到本地作品库",
    toastSavedCopy: "已另存为新作品「{title}」",
    toastOpenedProject: "已打开作品「{title}」",
    toastCreatedBlank: "已创建空白作品 ({aspect})",
    toastRenamedProject: "作品名称已更新",
    toastDeletedProject: "已删除作品「{title}」",
    toastLoadedTemplate: "已加载模板「{title}」",
    toastImportedProject: "已成功导入工程「{title}」",
    toastImportFailed: "导入工程失败：{error}",
    toastExportedPy: "已导出 {filename}",
    toastSavedJson: "工程文件 {filename} 已保存",
    toastDownloadStarted: "开始下载 {ext} 文件",
    toastAddedObject: "已添加「{name}」并自动加入出场动画",
    toastAddedNonVisual: "已添加参数追踪器「{name}」（可关联面积阴影、动点或动态切线）",
    toastAddedLatexWarn: "已添加「{name}」（渲染该积木需安装 LaTeX）",
    toastDuplicatedObject: "已复制对象副本",
    toastDeletedObject: "已移除对象「{name}」及关联动画",
    toastDerivedFormula: "已生成下一步公式与平滑变形步骤（智能匹配 {count} 个公共片段）！",
    toastDeriveFailed: "生成推导步骤失败，请检查公式内容",
    toastSmartMatched: "已为「{a}」与「{b}」智能匹配 {count} 个公共片段！",
    toastSmartMatchEmpty: "两个公式间暂未发现可自动对齐的公共符号",
    toastQuickAnimAdded: "已在时间轴末尾添加「{label}」动画步骤",
    toastQuickAnimUnsupported: "当前对象暂不支持「{label}」动画",
    toastClearStageAdded: "已添加「一键清场」步骤，同步淡出 {count} 个可见对象",
    toastClearStageEmpty: "时间轴末尾当前没有需要退场的可见对象",
    toastAutoRenderOn: "已开启「自动预览」：停止编辑 1.2 秒后自动渲染更新",
    toastAutoRenderOff: "已关闭自动预览，可按 Ctrl+Enter 手动渲染",
    toastCopiedPy: "已复制 Manim Python 源码",
    toastCopiedCmd: "命令已复制到剪贴板",
    toastCopyFailed: "复制失败，请手动选中复制",
    toastRestoredSync: "已恢复与可视化积木实时同步",
    toastCacheCleared: "已清理 {count} 个缓存文件，释放 {size}",
    toastCacheClearFailed: "清理本地缓存失败，请确认后端服务正在运行",
    toastCacheHit: "命中本地渲染缓存，0 秒极速预览！",
    toastRenderDone: "渲染完成（耗时 {sec}s）",
    toastRenderCancelled: "已取消本次渲染",
    toastExportStarted: "正在生成 {label}，请稍候...",
    toastExportReadyCache: "{label} 已就绪（命中缓存），开始下载！",
    toastExportDone: "{label} 生成完成（{sec}s），已开始下载！",
    toastExportFailed: "{label} 导出失败：{title}",
    toastCompileError: "无法渲染：{message}",
    toastFixErrorsFirst: "当前场景存在配置错误，请先修正红字提示",
    toastStepPreviewEmpty: "该步骤暂无可预览的动画动作",
    toastAddObjFirst: "请先从左侧积木库添加至少一个场景对象",
  },
} as const;

export type MessageKey = keyof typeof MESSAGES.en;

export function t(
  lang: Language,
  key: MessageKey,
  params?: Record<string, string | number>
): string {
  const dict = MESSAGES[lang] ?? MESSAGES.en;
  let text: string = dict[key] ?? MESSAGES.en[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
    }
  }
  return text;
}

const OBJECT_EN_FALLBACK: Record<string, { displayName: string; description: string }> = {
  math_tex: { displayName: "Math Formula", description: "LaTeX equation rendered via MathTex" },
  text: { displayName: "Text", description: "Rich typography label (no LaTeX needed)" },
  axes: { displayName: "2D Axes", description: "Coordinate axes for plotting functions" },
  function_plot: { displayName: "Function Curve", description: "Plot f(x) on linked 2D Axes" },
  circle: { displayName: "Circle", description: "Circle with stroke & fill" },
  rectangle: { displayName: "Rectangle", description: "Rectangle / rounded box" },
  arrow: { displayName: "Arrow", description: "Directed vector or callout arrow" },
  surrounding_rectangle: { displayName: "Highlight Box", description: "Dynamic frame wrapping a target" },
  dot: { displayName: "Dot", description: "Point marker (world, axes.c2p, or live curve)" },
  line: { displayName: "Line / Tangent", description: "Solid/dashed segment or live tangent line" },
  brace: { displayName: "Brace Label", description: "Curly brace annotation hugging a target" },
  number_line: { displayName: "Number Line", description: "1D number line with ticks & tip" },
  value_tracker: { displayName: "ValueTracker", description: "Non-visual numeric parameter controller" },
  area: { displayName: "Area Under Curve", description: "Static or ValueTracker-linked Riemann area" },
};

const ANIMATION_EN_FALLBACK: Record<string, { displayName: string; description: string }> = {
  write: { displayName: "Write", description: "Handwriting stroke entrance" },
  create: { displayName: "Create", description: "Draw contour entrance" },
  fade_in: { displayName: "Fade In", description: "Smooth opacity entrance" },
  grow_from_center: { displayName: "Pop In", description: "Grow smoothly from center" },
  transform_matching_tex: { displayName: "Morph Formula", description: "Align & morph matching LaTeX tokens" },
  indicate: { displayName: "Indicate", description: "Pulse scale & color highlight" },
  circumscribe: { displayName: "Circumscribe", description: "Trace glowing outline around target" },
  move_to: { displayName: "Move To", description: "Move object to target coordinates" },
  shift: { displayName: "Shift", description: "Translate object by relative offset" },
  scale: { displayName: "Scale", description: "Resize smoothly by scale factor" },
  set_color: { displayName: "Set Color", description: "Transition color dynamically" },
  fade_out: { displayName: "Fade Out", description: "Smooth exit from stage" },
  set_value: { displayName: "Animate Value", description: "Drive ValueTracker smoothly to target value" },
};

const CATEGORY_LABELS: Record<Language, Record<ObjectCategory, string>> = {
  en: {
    math: "Math & Text",
    graph: "Axes & Calculus",
    geometry: "Geometry",
    annotation: "Callouts & Control",
  },
  zh: {
    math: "公式与文字",
    graph: "坐标与函数",
    geometry: "基础几何",
    annotation: "标注与联动",
  },
};

const EASING_LABELS: Record<Language, Record<EasingType, string>> = {
  en: {
    smooth: "Smooth (default)",
    linear: "Linear",
    rush_into: "Rush Into",
    rush_from: "Rush From",
    there_and_back: "There & Back",
  },
  zh: {
    smooth: "自然缓动 (smooth)",
    linear: "匀速运动 (linear)",
    rush_into: "加速进入 (rush_into)",
    rush_from: "先快后慢 (rush_from)",
    there_and_back: "往返弹回 (there_and_back)",
  },
};

export function getLocalizedCategoryLabel(
  category: ObjectCategory,
  lang: Language
): string {
  return CATEGORY_LABELS[lang]?.[category] ?? category;
}

export function getLocalizedEasingLabel(
  easing: EasingType,
  lang: Language
): string {
  return EASING_LABELS[lang]?.[easing] ?? easing;
}

export function getLocalizedObjectMeta(
  desc: ObjectDescriptor<any, any> | undefined,
  lang: Language
): { displayName: string; description: string } {
  if (!desc) return { displayName: "", description: "" };
  if (lang === "en") {
    const ext = desc as unknown as {
      displayNameEn?: string;
      descriptionEn?: string;
    };
    const fb = OBJECT_EN_FALLBACK[desc.type];
    return {
      displayName: ext.displayNameEn || fb?.displayName || desc.displayName,
      description: ext.descriptionEn || fb?.description || desc.description,
    };
  }
  return {
    displayName: desc.displayName,
    description: desc.description,
  };
}

export function getLocalizedAnimationMeta(
  desc: AnimationDescriptor<any> | undefined,
  lang: Language
): { displayName: string; description: string } {
  if (!desc) return { displayName: "", description: "" };
  if (lang === "en") {
    const ext = desc as unknown as {
      displayNameEn?: string;
      descriptionEn?: string;
    };
    const fb = ANIMATION_EN_FALLBACK[desc.type];
    return {
      displayName: ext.displayNameEn || fb?.displayName || desc.displayName,
      description: ext.descriptionEn || fb?.description || desc.description,
    };
  }
  return {
    displayName: desc.displayName,
    description: desc.description,
  };
}

export function getLocalizedFieldLabel(
  field: InspectorFieldSpec,
  lang: Language
): {
  label: string;
  description?: string;
  placeholder?: string;
  itemPlaceholder?: string;
  labels?: string[];
  options?: Array<{ value: string; label: string }>;
} {
  const ext = field as unknown as {
    labelEn?: string;
    descriptionEn?: string;
    helperTextEn?: string;
    placeholderEn?: string;
    itemPlaceholderEn?: string;
    labelsEn?: string[];
    labels?: string[];
    itemPlaceholder?: string;
    options?: Array<{ value: string; label: string; labelEn?: string }>;
  };

  if (lang === "en") {
    return {
      label: ext.labelEn || field.label,
      description: ext.descriptionEn || ext.helperTextEn || field.description,
      placeholder: ext.placeholderEn || field.placeholder,
      itemPlaceholder: ext.itemPlaceholderEn || ext.itemPlaceholder,
      labels: ext.labelsEn || ext.labels,
      options: ext.options?.map((o) => ({
        value: o.value,
        label: o.labelEn || o.label,
      })),
    };
  }

  return {
    label: field.label,
    description: field.description,
    placeholder: field.placeholder,
    itemPlaceholder: ext.itemPlaceholder,
    labels: ext.labels,
    options: ext.options?.map((o) => ({ value: o.value, label: o.label })),
  };
}

export function getLocalizedDiagnostic(diag: Diagnostic, lang: Language): string {
  const ext = diag as unknown as { messageEn?: string };
  if (lang === "en" && ext.messageEn) {
    return ext.messageEn;
  }
  return diag.message;
}

export function getLocalizedColorName(swatch: ColorSwatch, lang: Language): string {
  const ext = swatch as unknown as { labelEn?: string; nameEn?: string };
  if (lang === "en") {
    return ext.labelEn || ext.nameEn || swatch.manimName || swatch.name;
  }
  return swatch.label;
}

export function getLocalizedLatexSnippet(
  snippet: LatexSnippet,
  lang: Language
): { label: string; description?: string } {
  const ext = snippet as unknown as { labelEn?: string; descriptionEn?: string };
  if (lang === "en") {
    return {
      label: ext.labelEn || snippet.id,
      description: ext.descriptionEn || snippet.snippet,
    };
  }
  return {
    label: snippet.label,
    description: snippet.description,
  };
}
