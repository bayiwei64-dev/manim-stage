import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Check,
  Download,
  Film,
  Image as ImageIcon,
  Maximize,
  Minimize,
  Pause,
  Play,
  Repeat,
  StepBack,
  StepForward,
} from "lucide-react";
import {
  computeTimelineSchedule,
  type AspectRatio,
  type RenderQuality,
  type TimelineStep,
} from "../../core";
import { aspectRatioToNumber, useAspectFit } from "../../hooks/useAspectFit";
import { useI18n } from "../../i18n";
import { triggerMediaDownload, type OutputFormat } from "../../services/api";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";

export interface VideoPlayerProps {
  src: string;
  sceneClassName: string;
  timeline: TimelineStep[];
  aspectRatio: AspectRatio;
  outputFormat?: OutputFormat;
  transparent?: boolean;
  /** Optional rendered quality badge shown top-left on video (`done.png`) */
  qualityBadge?: RenderQuality | null;
  /** Optional non-interactive overlay (e.g. SchematicOverlay in overlayMode) */
  overlay?: React.ReactNode;
  /** Fill parent stage bezel directly (used inside Concept A CenterStage) */
  fillContainer?: boolean;
  /** Compact transport bar styling */
  compact?: boolean;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.5, 2] as const;
const FRAME_STEP_SEC = 1 / 15;

function formatStudioTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  const wholeSecs = Math.floor(secs);
  const tenths = Math.floor((secs - wholeSecs) * 10);
  return `${String(mins).padStart(2, "0")}:${String(wholeSecs).padStart(
    2,
    "0"
  )}.${tenths}`;
}

function qualityShortText(q: RenderQuality | null | undefined): string {
  if (q === "hd1080") return "1080p";
  if (q === "hd720") return "720p";
  if (q === "draft") return "360p";
  return "480p";
}

function isInteractiveControlTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    tag === "BUTTON" ||
    tag === "A"
  ) {
    return true;
  }
  if (target.isContentEditable) return true;
  if (target.closest(".cm-editor")) return true;
  return false;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  src,
  sceneClassName,
  timeline,
  aspectRatio,
  outputFormat,
  transparent = false,
  qualityBadge,
  overlay,
  fillContainer = false,
  compact = false,
}) => {
  const { lang, t } = useI18n();

  const mediaKind = useMemo<OutputFormat>(() => {
    const cleanPath = src.split("?")[0].toLowerCase();
    if (cleanPath.endsWith(".png")) return "png";
    if (cleanPath.endsWith(".gif")) return "gif";
    if (cleanPath.endsWith(".webm")) return "webm";
    if (cleanPath.endsWith(".mp4")) return "mp4";
    return outputFormat ?? "mp4";
  }, [src, outputFormat]);

  const isPng = mediaKind === "png";
  const isGif = mediaKind === "gif";
  const isWebm = mediaKind === "webm";
  const isImagePreview = isPng || isGif;

  const setPlaybackTime = useWorkbenchStore((s) => s.setPlaybackTime);
  const seekRequest = useWorkbenchStore((s) => s.seekRequest);
  const playRequest = useWorkbenchStore((s) => s.playRequest);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const schedule = useMemo(() => computeTimelineSchedule(timeline), [timeline]);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scrubberRef = useRef<HTMLDivElement | null>(null);
  const speedMenuRef = useRef<HTMLDivElement | null>(null);

  const { containerRef: stageAreaRef, fittedStyle } = useAspectFit({
    aspectRatio: aspectRatioToNumber(aspectRatio),
  });

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [loop, setLoop] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [scrubHover, setScrubHover] = useState<{
    time: number;
    pct: number;
    stepLabel?: string;
  } | null>(null);

  const isScrubbingRef = useRef(false);
  const pendingSeekRef = useRef<number | null>(null);
  const lastSeekNonceRef = useRef<number | null>(null);
  const lastPlayNonceRef = useRef<number | null>(playRequest?.nonce ?? null);

  // Reset playback state when media src changes
  useEffect(() => {
    setCurrentTime(0);
    setDuration(0);
    setPlaybackTime(0);
    pendingSeekRef.current = null;
    if (isImagePreview) {
      setIsPlaying(false);
      return;
    }
    const vid = videoRef.current;
    if (!vid) return;
    vid.playbackRate = playbackRate;
    vid.loop = loop;
    void vid.play().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, isImagePreview]);

  // Listen to external playRequest (from PlayerBar ▶ or Storyboard Play All)
  useEffect(() => {
    if (!playRequest || playRequest.nonce === lastPlayNonceRef.current) return;
    lastPlayNonceRef.current = playRequest.nonce;
    if (isImagePreview) return;
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.ended) {
      vid.currentTime = 0;
    }
    void vid.play().catch(() => {});
  }, [playRequest, isImagePreview]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.playbackRate = playbackRate;
  }, [playbackRate]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.loop = loop;
  }, [loop]);

  // 60fps requestAnimationFrame playhead sync while video is playing
  useEffect(() => {
    if (isImagePreview || !isPlaying) return;
    let rafId = 0;
    const tick = () => {
      const vid = videoRef.current;
      if (vid && !isScrubbingRef.current) {
        const cur = vid.currentTime;
        setCurrentTime(cur);
        setPlaybackTime(cur);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isImagePreview, isPlaying, setPlaybackTime]);

  // Respond to external seek requests
  useEffect(() => {
    if (!seekRequest || isImagePreview) return;
    if (lastSeekNonceRef.current === seekRequest.nonce) return;
    lastSeekNonceRef.current = seekRequest.nonce;

    const vid = videoRef.current;
    if (!vid) return;
    if (vid.readyState >= 1 && Number.isFinite(vid.duration) && vid.duration > 0) {
      const clamped = Math.max(0, Math.min(vid.duration, seekRequest.time));
      vid.currentTime = clamped;
      setCurrentTime(clamped);
      setPlaybackTime(clamped);
    } else {
      pendingSeekRef.current = seekRequest.time;
    }
  }, [seekRequest, isImagePreview, setPlaybackTime]);

  useEffect(() => {
    if (!speedMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (
        speedMenuRef.current &&
        !speedMenuRef.current.contains(e.target as Node)
      ) {
        setSpeedMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [speedMenuOpen]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(window.document.fullscreenElement));
    };
    window.document.addEventListener("fullscreenchange", onFsChange);
    return () =>
      window.document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const togglePlay = useCallback(() => {
    if (isImagePreview) return;
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused || vid.ended) {
      if (vid.ended) {
        vid.currentTime = 0;
      }
      void vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [isImagePreview]);

  const stepFrame = useCallback(
    (deltaSec: number) => {
      if (isImagePreview) return;
      const vid = videoRef.current;
      if (!vid) return;
      if (!vid.paused) vid.pause();
      const maxDur =
        Number.isFinite(vid.duration) && vid.duration > 0
          ? vid.duration
          : schedule.totalDuration;
      const next = Math.max(0, Math.min(maxDur, vid.currentTime + deltaSec));
      vid.currentTime = next;
      setCurrentTime(next);
      setPlaybackTime(next);
    },
    [isImagePreview, schedule.totalDuration, setPlaybackTime]
  );

  // Space shortcut to Play/Pause nicely when VideoPlayer is mounted
  useEffect(() => {
    if (isImagePreview) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isInteractiveControlTarget(e.target)) return;
      e.preventDefault();
      togglePlay();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isImagePreview, togglePlay]);

  const effectiveDuration =
    duration > 0 ? duration : Math.max(0.01, schedule.totalDuration);
  const progressPct = Math.min(
    100,
    Math.max(0, (currentTime / effectiveDuration) * 100)
  );

  const stepMarkers = useMemo(() => {
    const denom = duration > 0 ? duration : schedule.totalDuration;
    if (denom <= 0) return [];
    return schedule.steps
      .map((s, idx) => {
        const stepObj = timeline[idx];
        return {
          stepId: s.stepId,
          index: idx,
          startTime: s.startTime,
          endTime: s.endTime,
          duration: s.duration,
          disabled: s.disabled,
          kind: stepObj?.kind ?? "play",
          label:
            stepObj?.label ??
            t("storyboardShotN", { n: idx + 1 }),
          pct: Math.min(100, Math.max(0, (s.startTime / denom) * 100)),
        };
      })
      .filter((m) => !m.disabled && m.duration > 0);
  }, [schedule, timeline, duration, t]);

  const seekToClientX = useCallback(
    (clientX: number) => {
      const bar = scrubberRef.current;
      const vid = videoRef.current;
      if (!bar || !vid) return;
      const rect = bar.getBoundingClientRect();
      if (rect.width <= 0) return;
      const frac = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const targetTime = frac * effectiveDuration;
      if (Number.isFinite(vid.duration) && vid.duration > 0) {
        vid.currentTime = Math.min(vid.duration, targetTime);
      }
      setCurrentTime(targetTime);
      setPlaybackTime(targetTime);
    },
    [effectiveDuration, setPlaybackTime]
  );

  const handleScrubPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    isScrubbingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    seekToClientX(e.clientX);
  };

  const handleScrubPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const bar = scrubberRef.current;
    if (bar) {
      const rect = bar.getBoundingClientRect();
      if (rect.width > 0) {
        const frac = Math.min(
          1,
          Math.max(0, (e.clientX - rect.left) / rect.width)
        );
        const hoverT = frac * effectiveDuration;
        const hitStep = stepMarkers.find(
          (m) => hoverT >= m.startTime && hoverT <= m.endTime
        );
        setScrubHover({
          time: hoverT,
          pct: frac * 100,
          stepLabel: hitStep ? `#${hitStep.index + 1} ${hitStep.label}` : undefined,
        });
      }
    }
    if (isScrubbingRef.current) {
      seekToClientX(e.clientX);
    }
  };

  const handleScrubPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isScrubbingRef.current) {
      isScrubbingRef.current = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handleCapturePng = () => {
    const vid = videoRef.current;
    if (!vid || vid.videoWidth <= 0 || vid.videoHeight <= 0) {
      showToast(
        lang === "en"
          ? "Video frame not loaded yet — please wait a moment"
          : "视频尚未加载首帧，请稍候再截屏",
        "warning"
      );
      return;
    }
    try {
      const canvas = window.document.createElement("canvas");
      canvas.width = vid.videoWidth;
      canvas.height = vid.videoHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/png");
      const safeName = (sceneClassName || "manim_scene").replace(/[^\w-]/g, "_");
      const link = window.document.createElement("a");
      link.href = dataUrl;
      link.download = `${safeName}_frame.png`;
      window.document.body.appendChild(link);
      link.click();
      window.document.body.removeChild(link);
      showToast(
        lang === "en"
          ? `Saved snapshot ${safeName}_frame.png`
          : `已导出当前帧截图 ${safeName}_frame.png`,
        "success"
      );
    } catch {
      showToast(
        lang === "en"
          ? "Snapshot failed due to browser frame security restrictions"
          : "截屏失败：当前浏览器限制了跨域帧导出",
        "error"
      );
    }
  };

  const handleToggleFullscreen = async () => {
    const container = rootRef.current;
    if (!container) return;
    try {
      if (window.document.fullscreenElement) {
        await window.document.exitFullscreen();
      } else {
        await container.requestFullscreen();
      }
    } catch {
      showToast(
        lang === "en"
          ? "Fullscreen is not supported in this browser"
          : "当前浏览器不支持全屏切换",
        "warning"
      );
    }
  };

  const handleDownloadCurrentMedia = () => {
    const safeName = (sceneClassName || "manim_scene").replace(/[^\w-]/g, "_");
    const ext = mediaKind;
    triggerMediaDownload(src, `${safeName}.${ext}`);
    showToast(t("toastDownloadStarted", { ext: ext.toUpperCase() }), "success");
  };

  const showCheckerboard = transparent;

  const viewportContent = (
    <div
      className={`relative w-full h-full flex items-center justify-center overflow-hidden ${
        showCheckerboard ? "bg-checkerboard" : "bg-ms-stage"
      }`}
    >
      {/* Top-Left Quality / Format Status Pill (`done.png`) */}
      <div className="absolute top-3 left-3 z-20 pointer-events-none flex items-center gap-1.5">
        {isImagePreview ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-ms-stage/85 border border-mint/45 text-[11.5px] font-semibold text-mint-50 backdrop-blur-md shadow">
            <ImageIcon className="w-3.5 h-3.5 text-mint" />
            {isPng
              ? t("stageStillPngBadge")
              : transparent
              ? t("stageTransparentGifBadge")
              : t("stageGifBadge")}
          </span>
        ) : isWebm ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-ms-stage/85 border border-sky2/45 text-[11.5px] font-semibold text-sky2-50 backdrop-blur-md shadow">
            <Film className="w-3.5 h-3.5 text-sky2" />
            {transparent ? t("stageTransparentWebmBadge") : "WebM"}
          </span>
        ) : qualityBadge ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-ms-stage/85 border border-mint/40 text-[11.5px] font-semibold text-mint-50 backdrop-blur-md shadow">
            <Check className="w-3.5 h-3.5 text-mint" />
            {lang === "en" ? "Ready" : "已生成"} · {qualityShortText(qualityBadge)}
          </span>
        ) : null}

        {transparent && (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-ms-stage/85 border border-white/25 font-mono text-[10.5px] font-semibold text-white/90 backdrop-blur-md">
            Alpha
          </span>
        )}
      </div>

      {/* Media Element */}
      {isImagePreview ? (
        <img
          key={src}
          src={src}
          alt={`${sceneClassName} ${mediaKind.toUpperCase()}`}
          className={`w-full h-full object-contain ${
            showCheckerboard ? "bg-transparent" : "bg-black"
          }`}
        />
      ) : (
        <video
          key={src}
          ref={videoRef}
          src={src}
          playsInline
          loop={loop}
          crossOrigin="anonymous"
          onClick={togglePlay}
          onLoadedMetadata={(e) => {
            const vid = e.currentTarget;
            const dur = Number.isFinite(vid.duration) ? vid.duration : 0;
            setDuration(dur);
            vid.playbackRate = playbackRate;
            if (pendingSeekRef.current !== null && dur > 0) {
              const target = Math.max(0, Math.min(dur, pendingSeekRef.current));
              vid.currentTime = target;
              setCurrentTime(target);
              setPlaybackTime(target);
              pendingSeekRef.current = null;
            }
          }}
          onPlay={() => setIsPlaying(true)}
          onPause={() => {
            setIsPlaying(false);
            if (videoRef.current) {
              setCurrentTime(videoRef.current.currentTime);
              setPlaybackTime(videoRef.current.currentTime);
            }
          }}
          onEnded={() => {
            setIsPlaying(false);
            if (videoRef.current) {
              setCurrentTime(videoRef.current.currentTime);
              setPlaybackTime(videoRef.current.currentTime);
            }
          }}
          onTimeUpdate={(e) => {
            if (!isScrubbingRef.current) {
              const cur = e.currentTarget.currentTime;
              setCurrentTime(cur);
              setPlaybackTime(cur);
            }
          }}
          onSeeked={(e) => {
            const cur = e.currentTarget.currentTime;
            setCurrentTime(cur);
            setPlaybackTime(cur);
          }}
          className={`w-full h-full object-contain cursor-pointer ${
            showCheckerboard ? "bg-transparent" : "bg-black"
          }`}
        />
      )}

      {/* Optional translucent schematic overlay aligned 1:1 over media */}
      {overlay && (
        <div className="absolute inset-0 pointer-events-none z-10">{overlay}</div>
      )}

      {/* Bottom Dark Frosted Overlay Transport Bar (`done.png`) */}
      {isImagePreview ? (
        <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleDownloadCurrentMedia}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-ms-stage/85 hover:bg-ms-stage text-white border border-white/20 text-[11.5px] font-semibold backdrop-blur-md shadow transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            {t("videoDownloadMedia")} .{mediaKind.toUpperCase()}
          </button>
          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            aria-label={t("videoFullscreen")}
            title={t("videoFullscreen")}
            className="w-8 h-8 rounded-full bg-ms-stage/85 hover:bg-ms-stage text-white/90 hover:text-white border border-white/20 flex items-center justify-center backdrop-blur-md shadow transition-colors"
          >
            {isFullscreen ? (
              <Minimize className="w-3.5 h-3.5" />
            ) : (
              <Maximize className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      ) : (
        <div
          className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent pt-7 pb-2.5 px-3.5 flex flex-col gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Scrubber with lavender progress fill & step markers */}
          <div className="relative">
            {scrubHover && (
              <div
                className="absolute -top-7 z-30 pointer-events-none px-2 py-0.5 rounded-md bg-ms-stage/95 border border-primary-ring/50 text-[10.5px] font-mono text-white shadow-lg whitespace-nowrap"
                style={{
                  left: `${Math.min(92, Math.max(8, scrubHover.pct))}%`,
                  transform: "translateX(-50%)",
                }}
              >
                {formatStudioTime(scrubHover.time)}
                {scrubHover.stepLabel && (
                  <span className="text-white/70 font-sans ml-1">
                    · {scrubHover.stepLabel}
                  </span>
                )}
              </div>
            )}

            <div
              ref={scrubberRef}
              onPointerDown={handleScrubPointerDown}
              onPointerMove={handleScrubPointerMove}
              onPointerUp={handleScrubPointerUp}
              onPointerLeave={() => setScrubHover(null)}
              className="group relative h-4 flex items-center cursor-pointer touch-none"
            >
              <div className="w-full h-1.5 rounded-full bg-white/25 relative overflow-visible">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${progressPct}%` }}
                />

                {stepMarkers.map((m) =>
                  m.startTime > 0 ? (
                    <div
                      key={m.stepId}
                      style={{ left: `${m.pct}%` }}
                      title={`#${m.index + 1} ${m.label} (${m.startTime.toFixed(1)}s–${m.endTime.toFixed(1)}s)`}
                      className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[2px] h-2.5 rounded-full pointer-events-none ${
                        m.kind === "wait" ? "bg-sun/90" : "bg-white/60"
                      }`}
                    />
                  ) : null
                )}

                <div
                  style={{ left: `${progressPct}%` }}
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-primary shadow-[0_0_8px_rgba(124,108,242,0.8)] group-hover:scale-125 transition-transform pointer-events-none"
                />
              </div>
            </div>
          </div>

          {/* Controls Row (`done.png`) */}
          <div className="flex items-center justify-between gap-2">
            {/* Left: Play/Pause, Frame Step, Time */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? t("videoPause") : t("videoPlay")}
                title={isPlaying ? t("videoPause") : t("videoPlay")}
                className="w-7 h-7 rounded-lg text-white hover:bg-white/15 flex items-center justify-center transition-colors"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => stepFrame(-FRAME_STEP_SEC)}
                aria-label={t("videoPrevFrame")}
                title={`${t("videoPrevFrame")} (-1/15s)`}
                className="w-7 h-7 rounded-lg text-white/80 hover:text-white hover:bg-white/15 flex items-center justify-center transition-colors"
              >
                <StepBack className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => stepFrame(FRAME_STEP_SEC)}
                aria-label={t("videoNextFrame")}
                title={`${t("videoNextFrame")} (+1/15s)`}
                className="w-7 h-7 rounded-lg text-white/80 hover:text-white hover:bg-white/15 flex items-center justify-center transition-colors"
              >
                <StepForward className="w-3.5 h-3.5" />
              </button>

              <span className="ml-1.5 font-mono text-[12px] text-white tabular-nums whitespace-nowrap">
                <span className="font-bold">{formatStudioTime(currentTime)}</span>
                <span className="text-white/45 mx-1">/</span>
                <span className="text-white/70">
                  {formatStudioTime(
                    duration > 0 ? duration : schedule.totalDuration
                  )}
                </span>
              </span>
            </div>

            {/* Right: Speed Pill, Loop, Snapshot PNG, Download WebM, Fullscreen */}
            <div className="flex items-center gap-1">
              <div ref={speedMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setSpeedMenuOpen((v) => !v)}
                  title={t("videoSpeed")}
                  className="h-7 px-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11.5px] font-mono font-semibold transition-colors"
                >
                  {playbackRate}×
                </button>
                {speedMenuOpen && (
                  <div className="absolute bottom-full right-0 mb-2 py-1 rounded-ms-sm bg-ms-stage/95 border border-white/15 shadow-2xl z-30 min-w-[82px] backdrop-blur-md">
                    {SPEED_OPTIONS.map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => {
                          setPlaybackRate(spd);
                          setSpeedMenuOpen(false);
                        }}
                        className={`w-full px-3 py-1 text-left font-mono text-[11.5px] transition-colors ${
                          playbackRate === spd
                            ? "bg-primary/35 text-white font-bold"
                            : "text-white/75 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        {spd}×
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setLoop((v) => !v)}
                aria-label={t("videoLoop")}
                aria-pressed={loop}
                title={t("videoLoop")}
                className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                  loop
                    ? "bg-primary/35 text-white"
                    : "text-white/65 hover:text-white hover:bg-white/15"
                }`}
              >
                <Repeat className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={handleCapturePng}
                aria-label={t("videoSnapshotPng")}
                title={t("videoSnapshotPng")}
                className="w-7 h-7 rounded-lg text-white/85 hover:text-white hover:bg-white/15 flex items-center justify-center transition-colors"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>

              {isWebm && !compact && (
                <button
                  type="button"
                  onClick={handleDownloadCurrentMedia}
                  aria-label={`${t("videoDownloadMedia")} .WEBM`}
                  title={`${t("videoDownloadMedia")} .WEBM`}
                  className="w-7 h-7 rounded-lg text-white/85 hover:text-white hover:bg-white/15 flex items-center justify-center transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleToggleFullscreen()}
                aria-label={t("videoFullscreen")}
                title={t("videoFullscreen")}
                className="w-7 h-7 rounded-lg text-white/85 hover:text-white hover:bg-white/15 flex items-center justify-center transition-colors"
              >
                {isFullscreen ? (
                  <Minimize className="w-3.5 h-3.5" />
                ) : (
                  <Maximize className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (fillContainer) {
    return (
      <div ref={rootRef} className="w-full h-full overflow-hidden">
        {viewportContent}
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      className="w-full h-full flex items-center justify-center overflow-hidden"
    >
      <div
        ref={stageAreaRef}
        className="w-full h-full flex items-center justify-center overflow-hidden relative"
      >
        <div
          style={fittedStyle}
          className="relative rounded-ms-xl overflow-hidden shadow-stage"
        >
          {viewportContent}
        </div>
      </div>
    </div>
  );
};
