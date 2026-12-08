import type { RenderQuality } from "../../core";
import type {
  CoachStage,
  FlowStep,
  PreferredExportFormat,
  RailTab,
} from "./types";

export const ONBOARDING_STORAGE_KEY = "manim-stage:onboarding-dismissed:v1";
export const COACH_STORAGE_KEY = "manim-stage:coach:v1";
export const HINTS_STORAGE_KEY = "manim-stage:hints:v1";
export const DRAWER_COLLAPSED_STORAGE_KEY = "manim-stage:drawer-collapsed:v1";
export const PREFERRED_EXPORT_STORAGE_KEY = "manim-stage:export:v1";
export const QUALITY_STORAGE_KEY = "manim-stage:quality:v1";

export const BUILD_PLAYGROUND_MODE =
  (import.meta as { env?: Record<string, string | undefined> }).env
    ?.VITE_PLAYGROUND_MODE === "true";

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

export function readStorageItem(key: string): string | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorageItem(key: string, value: string | null): void {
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

export function readInitialCoachStage(): CoachStage {
  const saved = readStorageItem(COACH_STORAGE_KEY) as CoachStage | null;
  if (saved && VALID_COACH_STAGES.has(saved)) {
    return saved;
  }
  return readStorageItem(ONBOARDING_STORAGE_KEY) === "1" ? "done" : "pickBlock";
}

export function readInitialHints(): Record<string, boolean> {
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

export function readInitialDrawerCollapsed(): boolean {
  return readStorageItem(DRAWER_COLLAPSED_STORAGE_KEY) === "1";
}

export function readInitialPreferredExport(): PreferredExportFormat {
  const saved = readStorageItem(
    PREFERRED_EXPORT_STORAGE_KEY
  ) as PreferredExportFormat | null;
  if (saved && VALID_EXPORT_FORMATS.has(saved)) {
    return saved;
  }
  return "mp4";
}

export function readInitialQuality(): RenderQuality {
  const saved = readStorageItem(QUALITY_STORAGE_KEY) as RenderQuality | null;
  if (saved && VALID_QUALITIES.has(saved)) {
    return saved;
  }
  return "preview";
}

export function stepToDrawerPanel(step: FlowStep): RailTab {
  if (step === 2) return "animations";
  if (step === 3) return "render";
  return "blocks";
}

export function advanceCoachOnRender(currentStage: CoachStage): CoachStage {
  const nextCoach: CoachStage = currentStage === "render" ? "done" : currentStage;
  if (nextCoach !== currentStage) {
    writeStorageItem(COACH_STORAGE_KEY, nextCoach);
    if (nextCoach === "done") {
      writeStorageItem(ONBOARDING_STORAGE_KEY, "1");
    }
  }
  return nextCoach;
}
