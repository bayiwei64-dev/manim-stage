import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildDownloadMediaUrl,
  cancelTinyTexInstall,
  fetchTinyTexStatus,
  getApiBaseUrl,
  initDesktopBackend,
  isDesktopApp,
  isTinyTexInstalling,
  resolveApiUrl,
  setApiBaseUrl,
  startTinyTexInstall,
  submitRender,
  subscribeRenderEvents,
} from "../src/services/api";

const originalWindow = globalThis.window;
const originalFetch = globalThis.fetch;
const originalEventSource = globalThis.EventSource;

function resetWindow(mockWindow?: Record<string, unknown>) {
  if (mockWindow === undefined) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    delete (globalThis as any).window;
  } else {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).window = mockWindow;
  }
}

beforeEach(() => {
  setApiBaseUrl("");
  resetWindow(undefined);
  globalThis.fetch = originalFetch;
  globalThis.EventSource = originalEventSource;
});

afterEach(() => {
  setApiBaseUrl("");
  if (originalWindow === undefined) {
    resetWindow(undefined);
  } else {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).window = originalWindow;
  }
  globalThis.fetch = originalFetch;
  globalThis.EventSource = originalEventSource;
  vi.restoreAllMocks();
});

describe("desktop URL bridge (resolveApiUrl & buildDownloadMediaUrl)", () => {
  it("keeps relative paths unchanged when apiBaseUrl is empty (web/CLI/Playground mode)", () => {
    expect(getApiBaseUrl()).toBe("");
    expect(resolveApiUrl("/api/env")).toBe("/api/env");
    expect(resolveApiUrl("/api/media/abc.mp4")).toBe("/api/media/abc.mp4");
    expect(buildDownloadMediaUrl("/api/media/abc.mp4", "demo")).toBe(
      "/api/media/abc.mp4?download=1&filename=demo.mp4"
    );
  });

  it("prefixes relative API/media paths with normalized apiBaseUrl and preserves absolute URLs", () => {
    setApiBaseUrl("  http://127.0.0.1:49201///  ");
    expect(getApiBaseUrl()).toBe("http://127.0.0.1:49201");

    expect(resolveApiUrl("/api/env")).toBe("http://127.0.0.1:49201/api/env");
    expect(resolveApiUrl("api/health")).toBe(
      "http://127.0.0.1:49201/api/health"
    );
    expect(resolveApiUrl("")).toBe("");

    // Absolute & special schemes remain untouched
    expect(resolveApiUrl("http://127.0.0.1:8765/api/media/a.mp4")).toBe(
      "http://127.0.0.1:8765/api/media/a.mp4"
    );
    expect(resolveApiUrl("https://example.com/demo.mp4")).toBe(
      "https://example.com/demo.mp4"
    );
    expect(resolveApiUrl("blob:http://tauri.localhost/123")).toBe(
      "blob:http://tauri.localhost/123"
    );
    expect(resolveApiUrl("data:image/png;base64,AAAA")).toBe(
      "data:image/png;base64,AAAA"
    );
    expect(resolveApiUrl("//cdn.example.com/clip.mp4")).toBe(
      "//cdn.example.com/clip.mp4"
    );

    expect(buildDownloadMediaUrl("/api/media/scene.webm", "my_scene")).toBe(
      "http://127.0.0.1:49201/api/media/scene.webm?download=1&filename=my_scene.webm"
    );
    expect(
      buildDownloadMediaUrl("/api/media/scene.gif?v=2", "my_scene.gif")
    ).toBe(
      "http://127.0.0.1:49201/api/media/scene.gif?v=2&download=1&filename=my_scene.gif"
    );
  });
});

describe("isDesktopApp & initDesktopBackend", () => {
  it("detects Tauri v2 and custom desktop flag accurately", () => {
    expect(isDesktopApp()).toBe(false);

    resetWindow({});
    expect(isDesktopApp()).toBe(false);

    resetWindow({ __TAURI_INTERNALS__: { invoke: vi.fn() } });
    expect(isDesktopApp()).toBe(true);

    resetWindow({ __MANIM_STAGE_DESKTOP__: true });
    expect(isDesktopApp()).toBe(true);
  });

  it("uses injected __MANIM_STAGE_API_BASE__ immediately", async () => {
    resetWindow({
      __MANIM_STAGE_DESKTOP__: true,
      __MANIM_STAGE_API_BASE__: "http://127.0.0.1:9123/",
    });

    const info = await initDesktopBackend();
    expect(info).toEqual({
      baseUrl: "http://127.0.0.1:9123",
      port: 9123,
      ready: true,
      error: null,
    });
    expect(getApiBaseUrl()).toBe("http://127.0.0.1:9123");
  });

  it("polls Tauri get_backend_info until ready and verifies /api/health", async () => {
    const invoke = vi
      .fn()
      .mockResolvedValueOnce({
        baseUrl: "http://127.0.0.1:54321",
        port: 54321,
        ready: false,
        error: null,
      })
      .mockResolvedValueOnce({
        baseUrl: "http://127.0.0.1:54321",
        port: 54321,
        ready: true,
        error: null,
      });

    resetWindow({ __TAURI_INTERNALS__: { invoke } });

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => "application/json" },
      json: async () => ({ status: "ok", version: "2.2.0" }),
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    globalThis.fetch = fetchMock as any;

    const info = await initDesktopBackend({
      pollIntervalMs: 5,
      timeoutMs: 2000,
    });

    expect(invoke).toHaveBeenCalledWith("get_backend_info");
    expect(invoke).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:54321/api/health",
      expect.objectContaining({ method: "GET" })
    );
    expect(info).toEqual({
      baseUrl: "http://127.0.0.1:54321",
      port: 54321,
      ready: true,
      error: null,
    });
    expect(getApiBaseUrl()).toBe("http://127.0.0.1:54321");
  });

  it("returns fatal backend startup error immediately without hanging", async () => {
    const invoke = vi.fn().mockResolvedValue({
      baseUrl: "",
      port: 0,
      ready: false,
      error: "Bundled Python runtime missing",
    });

    resetWindow({ __TAURI_INTERNALS__: { invoke } });

    const info = await initDesktopBackend({
      pollIntervalMs: 10,
      timeoutMs: 2000,
    });

    expect(invoke).toHaveBeenCalledTimes(1);
    expect(info.ready).toBe(false);
    expect(info.error).toBe("Bundled Python runtime missing");
  });
});

describe("submitRender & subscribeRenderEvents desktop URL resolution", () => {
  it("resolves cached submitRender videoUrl and SSE done videoUrl against apiBaseUrl", async () => {
    setApiBaseUrl("http://127.0.0.1:41000");

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
      text: async () =>
        JSON.stringify({
          jobId: "job-1",
          status: "cached",
          cacheHit: true,
          contentHash: "hash1",
          videoUrl: "/api/media/hash1.mp4",
          durationMs: 120,
        }),
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    globalThis.fetch = fetchMock as any;

    const res = await submitRender(
      { code: "pass", sceneClassName: "Demo", quality: "preview" },
      "en"
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:41000/api/render",
      expect.objectContaining({ method: "POST" })
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.videoUrl).toBe(
        "http://127.0.0.1:41000/api/media/hash1.mp4"
      );
    }

    // Verify EventSource URL and done event videoUrl resolution
    let openedUrl = "";
    const listeners = new Map<string, (evt: Event) => void>();
    class FakeEventSource {
      constructor(url: string) {
        openedUrl = url;
      }
      addEventListener(type: string, cb: (evt: Event) => void) {
        listeners.set(type, cb);
      }
      close() {
        // noop
      }
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    globalThis.EventSource = FakeEventSource as any;

    let doneVideoUrl = "";
    const unsub = subscribeRenderEvents("job-2", {
      onDone: (evt) => {
        doneVideoUrl = evt.videoUrl;
      },
    });

    expect(openedUrl).toBe(
      "http://127.0.0.1:41000/api/render/job-2/events"
    );
    const doneCb = listeners.get("done");
    expect(doneCb).toBeDefined();
    doneCb?.({
      data: JSON.stringify({
        jobId: "job-2",
        status: "done",
        cacheHit: false,
        contentHash: "hash2",
        videoUrl: "/api/media/hash2.mp4",
        durationMs: 1450,
      }),
    } as MessageEvent<string>);
    expect(doneVideoUrl).toBe("http://127.0.0.1:41000/api/media/hash2.mp4");
    unsub();
  });
});

describe("TinyTeX installer API helpers", () => {
  it("fetches, starts, and cancels TinyTeX install with proper headers and normalization", async () => {
    setApiBaseUrl("http://127.0.0.1:45555");

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          state: "downloading",
          progress: 135,
          stage: "downloading",
          message: "Downloading TinyTeX-1.zip...",
          installDir: "C:\\manim_stage_tinytex",
          installed: false,
          error: null,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          state: "extracting",
          progress: 52,
          stage: "extracting",
          message: "Extracting archive...",
          installDir: "C:\\manim_stage_tinytex",
          installed: false,
          error: null,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          state: "idle",
          progress: 0,
          stage: "",
          message: "Cancelled",
          installDir: "C:\\manim_stage_tinytex",
          installed: false,
          error: null,
        }),
      });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    globalThis.fetch = fetchMock as any;

    const status = await fetchTinyTexStatus("zh");
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://127.0.0.1:45555/api/env/tinytex/status",
      expect.objectContaining({
        method: "GET",
        headers: expect.objectContaining({
          "X-ManimStage-Client": "1",
          "X-ManimStage-Lang": "zh",
        }),
      })
    );
    expect(status.state).toBe("downloading");
    expect(status.progress).toBe(100); // clamped
    expect(isTinyTexInstalling(status.state)).toBe(true);

    const started = await startTinyTexInstall("en");
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "http://127.0.0.1:45555/api/env/tinytex/install",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "X-ManimStage-Client": "1",
          "X-ManimStage-Lang": "en",
        }),
      })
    );
    expect(started.state).toBe("extracting");
    expect(started.progress).toBe(52);
    expect(isTinyTexInstalling(started.state)).toBe(true);

    const cancelled = await cancelTinyTexInstall("en");
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      "http://127.0.0.1:45555/api/env/tinytex/install",
      expect.objectContaining({
        method: "DELETE",
        headers: expect.objectContaining({
          "X-ManimStage-Client": "1",
        }),
      })
    );
    expect(cancelled.state).toBe("idle");
    expect(isTinyTexInstalling(cancelled.state)).toBe(false);
    expect(isTinyTexInstalling("configuring")).toBe(true);
    expect(isTinyTexInstalling("installed")).toBe(false);
    expect(isTinyTexInstalling("error")).toBe(false);
  });

  it("throws descriptive errors when TinyTeX endpoints return HTTP errors", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => "Disk full",
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    globalThis.fetch = fetchMock as any;

    await expect(fetchTinyTexStatus("en")).rejects.toThrow(
      "TinyTeX status error (500)"
    );
    await expect(startTinyTexInstall("en")).rejects.toThrow("Disk full");
    await expect(cancelTinyTexInstall("en")).rejects.toThrow(
      "TinyTeX cancel error (500)"
    );
  });
});
