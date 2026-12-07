import { create } from "zustand";
import type { AspectRatio, SceneDocument } from "../core";
import type { Language } from "../i18n/messages";
import { migrateLegacyStorage } from "./storageMigration";

migrateLegacyStorage();

const STORAGE_KEY = "manim-stage:projects:v1";

export interface SavedProject {
  id: string;
  title: string;
  updatedAt: number;
  aspectRatio: AspectRatio;
  objectCount: number;
  stepCount: number;
  document: SceneDocument;
}

function cloneDoc(doc: SceneDocument): SceneDocument {
  return JSON.parse(JSON.stringify(doc)) as SceneDocument;
}

function makeProjectId(): string {
  return `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function readPersistedProjects(): SavedProject[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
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

function persistProjects(projects: SavedProject[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
  } catch {
    // Storage quota exceeded or disabled
  }
}

export interface ProjectsStoreState {
  projects: SavedProject[];
  activeProjectId: string | null;

  setActiveProjectId: (id: string | null) => void;
  saveCurrentProject: (doc: SceneDocument, name?: string) => SavedProject;
  saveAsNewProject: (doc: SceneDocument, name?: string) => SavedProject;
  loadProject: (id: string) => SceneDocument | null;
  renameProject: (id: string, title: string) => void;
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

export const useProjectsStore = create<ProjectsStoreState>((set, get) => ({
  projects: readPersistedProjects(),
  activeProjectId: null,

  setActiveProjectId: (id) => set({ activeProjectId: id }),

  saveCurrentProject: (doc, name) => {
    const state = get();
    const trimmedName = (name ?? doc.meta.title ?? "Untitled Scene").trim() || "Untitled Scene";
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
      persistProjects(next);
      set({ projects: next, activeProjectId: updated.id });
      return updated;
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
    persistProjects(next);
    set({ projects: next, activeProjectId: created.id });
    return created;
  },

  saveAsNewProject: (doc, name) => {
    const trimmedName = (name ?? doc.meta.title ?? "Untitled Scene").trim() || "Untitled Scene";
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
    persistProjects(next);
    set({ projects: next, activeProjectId: created.id });
    return created;
  },

  loadProject: (id) => {
    const found = get().projects.find((p) => p.id === id);
    if (!found) return null;
    set({ activeProjectId: found.id });
    return cloneDoc(found.document);
  },

  renameProject: (id, title) => {
    const trimmed = title.trim();
    if (!trimmed) return;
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
    persistProjects(next);
    set({ projects: next });
  },

  duplicateProject: (id, lang = "en") => {
    const found = get().projects.find((p) => p.id === id);
    if (!found) return null;
    const copyDoc = cloneDoc(found.document);
    const copyTitle = lang === "zh" ? `${found.title} 副本` : `${found.title} Copy`;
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
    persistProjects(next);
    set({ projects: next });
    return created;
  },

  deleteProject: (id) => {
    const state = get();
    const next = state.projects.filter((p) => p.id !== id);
    persistProjects(next);
    set({
      projects: next,
      activeProjectId: state.activeProjectId === id ? null : state.activeProjectId,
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
