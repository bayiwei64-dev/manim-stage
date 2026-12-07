import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Download,
  Gauge,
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
  getFrameBounds,
  type AspectRatio,
  type TimelineStep,
} from "../../core";
import { triggerMediaDownload } from "../../services/api";
import { useWorkbenchStore } from "../../store/useWorkbenchStore";

export interface VideoPlayerProps {
  src: string;
  sceneClassName: string;
  timeline: TimelineStep[];
  aspectRatio: AspectRatio;
  /** Optional non-interactive overlay (e.g. SchematicOverlay in overlayMode) */
  overlay?: React.ReactNode;
  /** Compact transport bar styling (e.g. inside 50/50 split view) */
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
  return `${String(mins).padStart(2, "0")}:${String(wholeSecs).padStart(2, "0")}.${tenths}`;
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
  overlay,
  compact = false,
}) => {
  const isGif = useMemo(() => {
    const cleanPath = src.split("?")[0].toLowerCase();
    return cleanPath.endsWith(".gif");
  }, [src]);

  const setPlaybackTime = useWorkbenchStore((s) => s.setPlaybackTime);
  const seekRequest = useWorkbenchStore((s) => s.seekRequest);
  const showToast = useWorkbenchStore((s) => s.showToast);

  const schedule = useMemo(() => computeTimelineSchedule(timeline), [timeline]);
  const frame = getFrameBounds(aspectRatio);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const stageAreaRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scrubberRef = useRef<HTMLDivElement | null>(null);
  const speedMenuRef = useRef<HTMLDivElement | null>(null);

  const [stageAreaSize, setStageAreaSize] = useState<{ w: number; h: number }>({
    w: 0,
    h: 0,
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

  // Measure available video stage area so aspect frame fits cleanly on 16:9, 9:16, 1:1
  useEffect(() => {
    const el = stageAreaRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setStageAreaSize((prev) =>
        Math.abs(prev.w - rect.width) > 0.5 || Math.abs(prev.h - rect.height) > 0.5
          ? { w: rect.width, h: rect.height }
          : prev
      );
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fittedFrameStyle = useMemo<React.CSSProperties>(() => {
    const targetRatio = frame.width / frame.height;
    if (stageAreaSize.w <= 0 || stageAreaSize.h <= 0) {
      return { width: "100%", height: "100%" };
    }
    const containerRatio = stageAreaSize.w / stageAreaSize.h;
    const w =
      containerRatio > targetRatio
        ? stageAreaSize.h * targetRatio
        : stageAreaSize.w;
    const h =
      containerRatio > targetRatio
        ? stageAreaSize.h
        : stageAreaSize.w / targetRatio;
    return { width: `${w}px`, height: `${h}px` };
  }, [stageAreaSize.w, stageAreaSize.h, frame.width, frame.height]);

  // Reset playback state when video src changes
  useEffect(() => {
    setCurrentTime(0);
    setDuration(0);
    setPlaybackTime(0);
    pendingSeekRef.current = null;
    if (isGif) {
      setIsPlaying(false);
      return;
    }
    const vid = videoRef.current;
    if (!vid) return;
    vid.playbackRate = playbackRate;
    vid.loop = loop;
    void vid.play().catch(() => {
      // Autoplay may be blocked by browser policies; user can press Play or Space
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, isGif]);

  // Keep video playbackRate & loop in sync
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
    if (isGif || !isPlaying) return;
    let rafId = 0;
    const tick = () => {
      const vid = videoRef.current;
      if (vid && !isScrubbingRef.current) {
        const t = vid.currentTime;
        setCurrentTime(t);
        setPlaybackTime(t);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isGif, isPlaying, setPlaybackTime]);

  // Respond to external seek requests (e.g. clicking a step timestamp or scrubbing Timeline ruler)
  useEffect(() => {
    if (!seekRequest || isGif) return;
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
  }, [seekRequest, isGif, setPlaybackTime]);

  // Close speed popover on outside click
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

  // Track Fullscreen API state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(window.document.fullscreenElement));
    };
    window.document.addEventListener("fullscreenchange", onFsChange);
    return () =>
      window.document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const togglePlay = useCallback(() => {
    if (isGif) return;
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
  }, [isGif]);

  const stepFrame = useCallback(
    (deltaSec: number) => {
      if (isGif) return;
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
    [isGif, schedule.totalDuration, setPlaybackTime]
  );

  // Space shortcut to Play/Pause nicely when VideoPlayer is mounted
  useEffect(() => {
    if (isGif) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isInteractiveControlTarget(e.target)) return;
      e.preventDefault();
      togglePlay();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isGif, togglePlay]);

  const effectiveDuration =
    duration > 0 ? duration : Math.max(0.01, schedule.totalDuration);
  const progressPct = Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100));

  // Build step boundary tick markers along scrubber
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
          label: stepObj?.label ?? `步骤 ${idx + 1}`,
          pct: Math.min(100, Math.max(0, (s.startTime / denom) * 100)),
        };
      })
      .filter((m) => !m.disabled && m.duration > 0);
  }, [schedule, timeline, duration]);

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
        const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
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
      showToast("视频尚未加载首帧，请稍候再截屏", "warning");
      return;
    }
    try {
      const canvas = window.document.createElement("canvas");
      canvas.width = vid.videoWidth;
      canvas.height = vid.videoHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        showToast("无法创建画布上下文", "error");
        return;
      }
      ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/png");
      const safeName = (sceneClassName || "manim_scene").replace(/[^\w-]/g, "_");
      const link = window.document.createElement("a");
      link.href = dataUrl;
      link.download = `${safeName}_frame.png`;
      window.document.body.appendChild(link);
      link.click();
      window.document.body.removeChild(link);
      showToast(`已导出当前帧截图 ${safeName}_frame.png`, "success");
    } catch {
      showToast("截屏失败：当前浏览器限制了跨域帧导出", "error");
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
      showToast("当前浏览器不支持全屏切换", "warning");
    }
  };

  const handleDownloadGif = () => {
    const safeName = (sceneClassName || "manim_scene").replace(/[^\w-]/g, "_");
    triggerMediaDownload(src, `${safeName}.gif`);
    showToast(`正在下载 ${safeName}.gif`, "success");
  };

  return (
    <div
      ref={rootRef}
      className="w-full h-full flex flex-col items-center justify-between gap-2.5 overflow-hidden bg-[#070B14] rounded-2xl border border-slate-400/20 p-2.5 shadow-2xl"
    >
      {/* Fitted Aspect-Ratio Media Viewport */}
      <div
        ref={stageAreaRef}
        className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden relative"
      >
        <div
          style={fittedFrameStyle}
          className="relative rounded-xl overflow-hidden bg-black border border-slate-400/15 shadow-inner flex items-center justify-center"
        >
          {isGif ? (
            <>
              <img
                key={src}
                src={src}
                alt={`${sceneClassName} GIF 预览`}
                className="w-full h-full object-contain bg-black"
              />
              <span className="absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0F172A]/90 border border-emerald-400/40 text-[11px] font-medium text-emerald-200 backdrop-blur-md shadow">
                <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                GIF 动图预览
              </span>
            </>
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
                  const t = e.currentTarget.currentTime;
                  setCurrentTime(t);
                  setPlaybackTime(t);
                }
              }}
              onSeeked={(e) => {
                const t = e.currentTarget.currentTime;
                setCurrentTime(t);
                setPlaybackTime(t);
              }}
              className="w-full h-full object-contain bg-black cursor-pointer"
            />
          )}

          {/* Optional translucent schematic overlay aligned 1:1 over the video */}
          {overlay && (
            <div className="absolute inset-0 pointer-events-none z-10">
              {overlay}
            </div>
          )}
        </div>
      </div>

      {/* Pro Studio Transport Controls Bar */}
      {isGif ? (
        <div className="w-full shrink-0 px-3 py-2 rounded-xl bg-[#0F172A]/95 border border-slate-400/15 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 font-medium text-[11px]">
              GIF 循环动图
            </span>
            <span className="text-slate-400 text-[11px] font-mono">
              {aspectRatio}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleDownloadGif}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 border border-sky-400/35 text-[11px] font-medium transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              下载 GIF
            </button>
            <button
              type="button"
              onClick={() => void handleToggleFullscreen()}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-700/70 transition-colors"
              title={isFullscreen ? "退出全屏" : "全屏播放"}
            >
              {isFullscreen ? (
                <Minimize className="w-3.5 h-3.5" />
              ) : (
                <Maximize className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      ) : (
        <div className="w-full shrink-0 px-3 py-2 rounded-xl bg-[#0F172A]/95 border border-slate-400/15 flex flex-col gap-2">
          {/* Interactive Scrubber with Timeline Step Boundary Markers */}
          <div className="relative pt-1 pb-0.5">
            {scrubHover && (
              <div
                className="absolute -top-6 z-20 pointer-events-none px-2 py-0.5 rounded-md bg-[#090F1E]/95 border border-sky-400/40 text-[10px] font-mono text-sky-200 shadow-lg whitespace-nowrap"
                style={{
                  left: `${Math.min(92, Math.max(8, scrubHover.pct))}%`,
                  transform: "translateX(-50%)",
                }}
              >
                {formatStudioTime(scrubHover.time)}
                {scrubHover.stepLabel && (
                  <span className="text-slate-400 font-sans ml-1">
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
              {/* Track background */}
              <div className="w-full h-1.5 rounded-full bg-slate-800/95 relative overflow-visible">
                {/* Filled progress */}
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-400 to-sky-300"
                  style={{ width: `${progressPct}%` }}
                />

                {/* Step boundary tick markers from computeTimelineSchedule */}
                {stepMarkers.map((m) =>
                  m.startTime > 0 ? (
                    <div
                      key={m.stepId}
                      style={{ left: `${m.pct}%` }}
                      title={`#${m.index + 1} ${m.label} (${m.startTime.toFixed(1)}s–${m.endTime.toFixed(1)}s)`}
                      className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[2px] h-2.5 rounded-full pointer-events-none ${
                        m.kind === "wait" ? "bg-amber-400/80" : "bg-slate-300/65"
                      }`}
                    />
                  ) : null
                )}

                {/* Playhead thumb */}
                <div
                  style={{ left: `${progressPct}%` }}
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-cyan-300 border-2 border-[#0F172A] shadow-[0_0_8px_rgba(34,211,238,0.8)] group-hover:scale-125 transition-transform pointer-events-none"
                />
              </div>
            </div>
          </div>

          {/* Transport Controls Row */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            {/* Left: Play/Pause, Frame Step, Time Readout */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={togglePlay}
                title={isPlaying ? "暂停 (Space)" : "播放 (Space)"}
                className="w-7 h-7 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-sky-200 flex items-center justify-center transition-colors shrink-0"
              >
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => stepFrame(-FRAME_STEP_SEC)}
                title="上一帧 (-1/15s)"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-700/70 transition-colors"
              >
                <StepBack className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => stepFrame(FRAME_STEP_SEC)}
                title="下一帧 (+1/15s)"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-700/70 transition-colors"
              >
                <StepForward className="w-3.5 h-3.5" />
              </button>

              <span className="ml-1 font-mono text-[11px] text-slate-200 tabular-nums whitespace-nowrap">
                <span>{formatStudioTime(currentTime)}</span>
                <span className="text-slate-500 mx-1">/</span>
                <span className="text-slate-400">
                  {formatStudioTime(duration > 0 ? duration : schedule.totalDuration)}
                </span>
              </span>
            </div>

            {/* Right: Speed Pill, Loop, PNG Snapshot, Fullscreen */}
            <div className="flex items-center gap-1.5">
              {/* Speed selector popover */}
              <div ref={speedMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setSpeedMenuOpen((v) => !v)}
                  title="切换播放倍速"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#131C31] hover:bg-[#182235] border border-slate-400/20 text-[11px] font-mono text-slate-200 transition-colors"
                >
                  <Gauge className="w-3 h-3 text-sky-400" />
                  <span>{playbackRate}×</span>
                </button>
                {speedMenuOpen && (
                  <div className="absolute bottom-full right-0 mb-1.5 py-1 rounded-xl bg-[#131C31] border border-slate-400/25 shadow-2xl z-30 min-w-[72px]">
                    {SPEED_OPTIONS.map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => {
                          setPlaybackRate(spd);
                          setSpeedMenuOpen(false);
                        }}
                        className={`w-full px-3 py-1 text-left font-mono text-[11px] transition-colors ${
                          playbackRate === spd
                            ? "bg-sky-500/20 text-sky-300 font-semibold"
                            : "text-slate-300 hover:bg-slate-700/60 hover:text-white"
                        }`}
                      >
                        {spd}×
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Loop toggle */}
              <button
                type="button"
                onClick={() => setLoop((v) => !v)}
                title={loop ? "循环播放：已开启" : "循环播放：已关闭"}
                className={`p-1.5 rounded-lg border transition-colors ${
                  loop
                    ? "bg-sky-500/15 text-sky-300 border-sky-400/35"
                    : "bg-[#131C31] text-slate-400 border-slate-400/15 hover:text-slate-200"
                }`}
              >
                <Repeat className="w-3.5 h-3.5" />
              </button>

              {/* PNG Frame Snapshot */}
              <button
                type="button"
                onClick={handleCapturePng}
                title="截取当前画面并下载高清 PNG"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#131C31] hover:bg-[#182235] border border-slate-400/20 text-[11px] font-medium text-slate-200 hover:text-sky-200 transition-colors"
              >
                <Camera className="w-3.5 h-3.5 text-amber-300" />
                {!compact && <span className="hidden sm:inline">截屏 PNG</span>}
              </button>

              {/* Fullscreen toggle */}
              <button
                type="button"
                onClick={() => void handleToggleFullscreen()}
                title={isFullscreen ? "退出播放器全屏" : "播放器全屏"}
                className="p-1.5 rounded-lg bg-[#131C31] hover:bg-[#182235] border border-slate-400/15 text-slate-300 hover:text-white transition-colors"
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
};
