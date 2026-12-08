import { create } from "zustand";
import type { AspectRatio, SceneDocument } from "../core";
import type { Language } from "../i18n/messages";
import { migrateLegacyStorage } from "./storageMigration";

migrateLegacyStorage();

export const PROJECTS_STORAGE_KEY = "manim-stage:projects:v1";
export const ACTIVE_PROJECT_STORAGE_KEY = "manim-stage:active-project:v1";
const LEGACY_ACTIVE_PROJECT_KEY = "manim-stage:active-project-id";

export interface SavedProject {
  id: string;
  title: string;
  updatedAt: number;
  aspectRatio: AspectRatio;
  objectCount: number;
  stepCount: number;
  document: SceneDocument;
}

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

function cloneDoc(doc: SceneDocument): SceneDocument {
  return JSON.parse(JSON.stringify(doc)) as SceneDocument;
}

function makeProjectId(): string {
  return `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function readPersistedProjects(): SavedProject[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(PROJECTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedProject =>
        item &&
        typeof item.id === "string" &&
        typeof item.title === "string" &&
        typeof item.updatedAt === "number" &&
        item.document &&
        typeof item.document === "object"
    );
  } catch {
    return [];
  }
}

/**
 * Persists the projects list to localStorage and returns `false` if storage
 * is unavailable or throws (e.g. `QuotaExceededError`), so callers can surface
 * `saveStatus: "error"` instead of silently failing (§5.2 / §5.23).
 */
export function persistProjects(projects: SavedProject[]): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
    return true;
  } catch {
    return false;
  }
}

export function readPersistedActiveProjectId(
  projects?: SavedProject[]
): string | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw =
      storage.getItem(ACTIVE_PROJECT_STORAGE_KEY) ??
      storage.getItem(LEGACY_ACTIVE_PROJECT_KEY);
    if (!raw) return null;
    if (projects && !projects.some((p) => p.id === raw)) {
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}

export function persistActiveProjectId(id: string | null): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    if (id === null) {
      storage.removeItem(ACTIVE_PROJECT_STORAGE_KEY);
      storage.removeItem(LEGACY_ACTIVE_PROJECT_KEY);
    } else {
      storage.setItem(ACTIVE_PROJECT_STORAGE_KEY, id);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Startup helper (§5.2): returns the persisted active project + cloned document
 * if `ACTIVE_PROJECT_STORAGE_KEY` resolves to a valid saved project, or `null`
 * so the app falls back cleanly to the default template.
 */
export function getInitialRestoredProject(): {
  project: SavedProject;
  document: SceneDocument;
} | null {
  const projects = readPersistedProjects();
  const activeId = readPersistedActiveProjectId(projects);
  if (!activeId) return null;
  const found = projects.find((p) => p.id === activeId);
  if (!found) return null;
  return {
    project: found,
    document: cloneDoc(found.document),
  };
}

export interface SaveProjectWithStatusResult {
  project: SavedProject;
  ok: boolean;
}

export interface ProjectsStoreState {
  projects: SavedProject[];
  activeProjectId: string | null;
  lastPersistOk: boolean;

  setActiveProjectId: (id: string | null) => void;
  saveCurrentProject: (doc: SceneDocument, name?: string) => SavedProject;
  saveCurrentProjectWithStatus: (
    doc: SceneDocument,
    name?: string
  ) => SaveProjectWithStatusResult;
  saveAsNewProject: (doc: SceneDocument, name?: string) => SavedProject;
  loadProject: (id: string) => SceneDocument | null;
  restoreLastProject: () => {
    project: SavedProject;
    document: SceneDocument;
  } | null;
  renameProject: (id: string, title: string) => boolean;
  duplicateProject: (id: string, lang?: Language) => SavedProject | null;
  deleteProject: (id: string) => void;
  createBlankProject: (
    aspectRatio?: AspectRatio,
    lang?: Language
  ) => {
    project: SavedProject;
    document: SceneDocument;
  };
}

const initialProjects = readPersistedProjects();
const initialActiveProjectId = readPersistedActiveProjectId(initialProjects);

export const useProjectsStore = create<ProjectsStoreState>((set, get) => ({
  projects: initialProjects,
  activeProjectId: initialActiveProjectId,
  lastPersistOk: true,

  setActiveProjectId: (id) => {
    persistActiveProjectId(id);
    set({ activeProjectId: id });
  },

  saveCurrentProjectWithStatus: (doc, name) => {
    const state = get();
    const trimmedName =
      (name ?? doc.meta.title ?? "Untitled Scene").trim() || "Untitled Scene";
    const cloned = cloneDoc(doc);
    cloned.meta.title = trimmedName;
    const now = Date.now();

    const existingIdx = state.activeProjectId
      ? state.projects.findIndex((p) => p.id === state.activeProjectId)
      : -1;

    if (existingIdx >= 0 && !name) {
      const updated: SavedProject = {
        ...state.projects[existingIdx],
        title: trimmedName,
        updatedAt: now,
        aspectRatio: cloned.settings.aspectRatio,
        objectCount: cloned.objects.length,
        stepCount: cloned.timeline.length,
        document: cloned,
      };
      const next = [...state.projects];
      next.splice(existingIdx, 1);
      next.unshift(updated);
      const ok = persistProjects(next);
      persistActiveProjectId(updated.id);
      set({ projects: next, activeProjectId: updated.id, lastPersistOk: ok });
      return { project: updated, ok };
    }

    const created: SavedProject = {
      id: makeProjectId(),
      title: trimmedName,
      updatedAt: now,
      aspectRatio: cloned.settings.aspectRatio,
      objectCount: cloned.objects.length,
      stepCount: cloned.timeline.length,
      document: cloned,
    };
    const next = [created, ...state.projects];
    const ok = persistProjects(next);
    persistActiveProjectId(created.id);
    set({ projects: next, activeProjectId: created.id, lastPersistOk: ok });
    return { project: created, ok };
  },

  saveCurrentProject: (doc, name) => {
    return get().saveCurrentProjectWithStatus(doc, name).project;
  },

  saveAsNewProject: (doc, name) => {
    const trimmedName =
      (name ?? doc.meta.title ?? "Untitled Scene").trim() || "Untitled Scene";
    const cloned = cloneDoc(doc);
    cloned.meta.title = trimmedName;
    const created: SavedProject = {
      id: makeProjectId(),
      title: trimmedName,
      updatedAt: Date.now(),
      aspectRatio: cloned.settings.aspectRatio,
      objectCount: cloned.objects.length,
      stepCount: cloned.timeline.length,
      document: cloned,
    };
    const next = [created, ...get().projects];
    const ok = persistProjects(next);
    persistActiveProjectId(created.id);
    set({ projects: next, activeProjectId: created.id, lastPersistOk: ok });
    return created;
  },

  loadProject: (id) => {
    const found = get().projects.find((p) => p.id === id);
    if (!found) return null;
    persistActiveProjectId(found.id);
    set({ activeProjectId: found.id });
    return cloneDoc(found.document);
  },

  restoreLastProject: () => {
    const state = get();
    const candidateId =
      state.activeProjectId ?? readPersistedActiveProjectId(state.projects);
    if (!candidateId) return null;
    const found = state.projects.find((p) => p.id === candidateId);
    if (!found) return null;
    persistActiveProjectId(found.id);
    set({ activeProjectId: found.id });
    return {
      project: found,
      document: cloneDoc(found.document),
    };
  },

  renameProject: (id, title) => {
    const trimmed = title.trim();
    if (!trimmed) return false;
    const next = get().projects.map((p) => {
      if (p.id !== id) return p;
      const updatedDoc = cloneDoc(p.document);
      updatedDoc.meta.title = trimmed;
      return {
        ...p,
        title: trimmed,
        updatedAt: Date.now(),
        document: updatedDoc,
      };
    });
    const ok = persistProjects(next);
    set({ projects: next, lastPersistOk: ok });
    return ok;
  },

  duplicateProject: (id, lang = "en") => {
    const found = get().projects.find((p) => p.id === id);
    if (!found) return null;
    const copyDoc = cloneDoc(found.document);
    const copyTitle =
      lang === "zh" ? `${found.title} 副本` : `${found.title} Copy`;
    copyDoc.meta.title = copyTitle;
    const created: SavedProject = {
      id: makeProjectId(),
      title: copyTitle,
      updatedAt: Date.now(),
      aspectRatio: copyDoc.settings.aspectRatio,
      objectCount: copyDoc.objects.length,
      stepCount: copyDoc.timeline.length,
      document: copyDoc,
    };
    const next = [created, ...get().projects];
    const ok = persistProjects(next);
    set({ projects: next, lastPersistOk: ok });
    return created;
  },

  deleteProject: (id) => {
    const state = get();
    const next = state.projects.filter((p) => p.id !== id);
    const nextActiveId =
      state.activeProjectId === id ? null : state.activeProjectId;
    const ok = persistProjects(next);
    if (state.activeProjectId === id) {
      persistActiveProjectId(null);
    }
    set({
      projects: next,
      activeProjectId: nextActiveId,
      lastPersistOk: ok,
    });
  },

  createBlankProject: (aspectRatio = "16:9", lang = "en") => {
    const blankDoc: SceneDocument = {
      schemaVersion: "1.0",
      meta: {
        id: makeProjectId(),
        title: lang === "zh" ? "新建空白动画" : "Blank Animation",
        description:
          lang === "zh" ? "从零开始的数学动画作品" : "Blank ManimStage scene",
      },
      settings: {
        sceneClassName: "CustomMathScene",
        backgroundColor: "#0F172A",
        aspectRatio,
      },
      objects: [],
      timeline: [],
    };
    const project = get().saveAsNewProject(blankDoc, blankDoc.meta.title);
    return { project, document: blankDoc };
  },
}));
