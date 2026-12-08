import type { StoreApi } from "zustand";
import { fetchEnvStatus, recheckEnvStatus } from "../../services/api";
import { BUILD_PLAYGROUND_MODE } from "./storage";
import type { WorkbenchState } from "./types";

type SetState = StoreApi<WorkbenchState>["setState"];
type GetState = StoreApi<WorkbenchState>["getState"];

export function createEnvActions(
  set: SetState,
  get: GetState
): Pick<WorkbenchState, "setEnvModalOpen" | "checkEnv"> {
  return {
    setEnvModalOpen: (open, focus) =>
      set((state) => ({
        envModalOpen: open,
        envModalFocus: !open
          ? null
          : focus !== undefined
            ? focus
            : state.envModalFocus,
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
  };
}
