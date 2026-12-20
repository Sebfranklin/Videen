import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CornerUpLeft,
  Download,
  FolderPlus,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Undo2,
  X,
} from 'lucide-react';
import { AiChatEntry } from '../types/studio';
import { formatTC } from '../engine/aiBridge';
import { RATIOS, computeTimeline } from '../engine/renderer';
import { useStudio } from '../hooks/useStudioStore';

interface ChatClipPlayerProps {
  entry: AiChatEntry;
  expanded?: boolean;
  onEditClip: () => void;
  onRenderVideo?: () => void;
  onFollowUp: (prefill: string) => void;
  onSendChoice?: (choice: string) => void;
  onTweakParam?: (paramKey: string, value: number) => void;
  onCommitProposal?: (saveVaultOnly?: boolean) => void;
  onDismissProposal?: () => void;
  onUndo: () => void;
}

export const ChatClipPlayer: React.FC<ChatClipPlayerProps> = ({
  entry,
  expanded = false,
  onEditClip,
  onRenderVideo,
  onFollowUp,
  onSendChoice,
  onTweakParam,
  onCommitProposal,
  onDismissProposal,
  onUndo,
}) => {
  const { project, fxVault, animVault, transVault, renderCanvasAt } = useStudio();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lightboxCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [playing, setPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [inView, setInView] = useState(true);

  const isWorking = entry.status === 'working';
  const isRendering = entry.status === 'rendering';
  const isProposal = entry.status === 'proposal' && Boolean(entry.proposal);
  const hasVideo = Boolean(entry.videoUrl);
  const span = entry.focusSpan;

  // Resolve target project + vaults (either staged proposal sample or active project)
  const previewProject = entry.proposal?.stagedProject || project;
  const previewFx = entry.proposal?.stagedFxVault || fxVault;
  const previewAnim = entry.proposal?.stagedAnimVault || animVault;
  const previewTrans = entry.proposal?.stagedTransVault || transVault;

  const hasPreviewTracks = (previewProject.tracks?.length || 0) > 0;
  const ratio = entry.ratio || previewProject.meta.ratio || '9:16';

  const windowRange = useMemo(() => {
    const { total } = computeTimeline(previewProject);
    const maxT = Math.max(0.5, total);
    if (!span) return { start: 0, end: Math.min(maxT, 4.5) };
    const start = Math.max(0, Math.min(maxT - 0.25, span.start));
    const end = Math.max(start + 0.35, Math.min(maxT, span.end));
    return { start, end };
  }, [previewProject, span]);

  const timeOffsetRef = useRef(0);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const drawFrameRef = useRef<() => void>(() => {});

  const previewDims = useMemo(() => {
    const [rw, rh] = RATIOS[ratio] || [720, 1280];
    const scale = 480 / Math.max(rw, rh);
    return {
      w: Math.max(160, Math.round((rw * scale) / 2) * 2),
      h: Math.max(160, Math.round((rh * scale) / 2) * 2),
    };
  }, [ratio]);

  const aspectClass = expanded
    ? ratio === '16:9'
      ? 'aspect-video max-w-[460px]'
      : ratio === '1:1'
      ? 'aspect-square max-w-[330px]'
      : ratio === '4:5'
      ? 'aspect-[4/5] max-w-[295px]'
      : ratio === '5:4'
      ? 'aspect-[5/4] max-w-[350px]'
      : 'aspect-[9/16] max-w-[255px]'
    : ratio === '16:9'
    ? 'aspect-video max-w-[310px]'
    : ratio === '1:1'
    ? 'aspect-square max-w-[240px]'
    : ratio === '4:5'
    ? 'aspect-[4/5] max-w-[215px]'
    : ratio === '5:4'
    ? 'aspect-[5/4] max-w-[260px]'
    : 'aspect-[9/16] max-w-[185px]';

  // Auto-play encoded video if user explicitly rendered MP4
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !entry.videoUrl) return;
    v.currentTime = 0;
    v.play()
      .then(() => setPlaying(true))
      .catch(() => setPlaying(false));
  }, [entry.videoUrl]);

  // Pause 60fps canvas animation when scrolled off-screen so older cards don't contend with the active preview
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        setInView(entries.some((e) => e.isIntersecting));
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasVideo, isWorking, isRendering, hasPreviewTracks]);

  // Instant live Canvas2D loop when no rendered video is active
  useEffect(() => {
    if (isWorking || isRendering || hasVideo || !hasPreviewTracks) return;
    let active = true;
    let rafId = 0;
    let busy = false;
    let pendingDraw = false;
    let lastTs = performance.now();
    let lastUiTs = 0;
    const dur = Math.max(0.35, windowRange.end - windowRange.start);

    const drawCurrent = async () => {
      if (!active) return;
      if (busy) {
        pendingDraw = true;
        return;
      }
      const targetCanvas = lightboxOpen ? lightboxCanvasRef.current : canvasRef.current;
      if (!targetCanvas) return;
      if (targetCanvas.width !== previewDims.w || targetCanvas.height !== previewDims.h) {
        targetCanvas.width = previewDims.w;
        targetCanvas.height = previewDims.h;
      }
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;
      busy = true;
      const absT = windowRange.start + (timeOffsetRef.current % dur);
      try {
        await renderCanvasAt(ctx, previewDims.w, previewDims.h, absT, {
          project: previewProject,
          fxVault: previewFx,
          animVault: previewAnim,
          transVault: previewTrans,
          pausedPreview: !playingRef.current,
        });
      } finally {
        busy = false;
        if (pendingDraw && active) {
          pendingDraw = false;
          void drawCurrent();
        }
      }
    };

    drawFrameRef.current = () => {
      void drawCurrent();
    };

    const tick = (now: number) => {
      if (!active) return;
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      if (playingRef.current && (inView || lightboxOpen) && !document.hidden) {
        timeOffsetRef.current = (timeOffsetRef.current + dt) % dur;
        if (now - lastUiTs > 60) {
          lastUiTs = now;
          setProgress((timeOffsetRef.current / dur) * 100);
        }
        void drawCurrent();
      }
      rafId = requestAnimationFrame(tick);
    };

    void drawCurrent();
    if (inView || lightboxOpen) {
      rafId = requestAnimationFrame(tick);
    }
    return () => {
      active = false;
      cancelAnimationFrame(rafId);
    };
  }, [
    hasPreviewTracks,
    hasVideo,
    inView,
    isRendering,
    isWorking,
    lightboxOpen,
    previewAnim,
    previewDims.h,
    previewDims.w,
    previewFx,
    previewProject,
    previewTrans,
    renderCanvasAt,
    windowRange.end,
    windowRange.start,
  ]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setLightboxOpen(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [lightboxOpen]);

  const toggle = () => {
    if (hasVideo) {
      const v = videoRef.current;
      if (!v) return;
      if (v.paused) {
        v.play()
          .then(() => setPlaying(true))
          .catch(() => {});
      } else {
        v.pause();
        setPlaying(false);
      }
    } else {
      setPlaying((p) => {
        const next = !p;
        playingRef.current = next;
        drawFrameRef.current();
        return next;
      });
    }
  };

  const replayLive = () => {
    timeOffsetRef.current = 0;
    setProgress(0);
    playingRef.current = true;
    setPlaying(true);
    drawFrameRef.current();
  };

  const scrubLive = (pct: number) => {
    const dur = Math.max(0.35, windowRange.end - windowRange.start);
    timeOffsetRef.current = (Math.max(0, Math.min(100, pct)) / 100) * dur;
    setProgress(pct);
    drawFrameRef.current();
  };

  const hasCreatedPresets = Boolean(
    entry.proposal?.createdCustomAnims?.length ||
      entry.proposal?.createdCustomTransitions?.length ||
      entry.proposal?.createdCustomFx?.length
  );

  if (isWorking) {
    return (
      <div className="mt-2 flex items-center gap-2.5 text-xs text-zinc-500 dark:text-zinc-400">
        <span className="inline-block w-16 h-1 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
          <span className="block h-full w-1/2 rounded-full bg-blue-600 translate-x-1/2 transition-transform duration-500" />
        </span>
        <span>Inspecting space &amp; choreographing…</span>
      </div>
    );
  }

  return (
    <div className="mt-2 space-y-2.5">
      {/* Live Canvas or Rendered Video Frame */}
      {(isRendering || hasVideo || hasPreviewTracks) && (
        <div
          className={`relative ${aspectClass} w-full rounded-xl overflow-hidden bg-zinc-950 shadow-lg select-none`}
        >
          {isRendering ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-zinc-950">
              <div className="w-24 h-1 rounded-full bg-zinc-800 overflow-hidden mb-2.5">
                <div
                  className="h-full bg-blue-600 transition-colors duration-150"
                  style={{ width: `${Math.max(8, entry.renderPct || 10)}%` }}
                />
              </div>
              <span className="text-[11px] font-medium text-zinc-300">
                Encoding {span?.label || 'clip'} MP4…
              </span>
              <span className="mt-0.5 font-mono-tabular text-[10px] text-zinc-500">
                {entry.renderPct || 0}%
              </span>
            </div>
          ) : hasVideo ? (
            <>
              <video
                ref={videoRef}
                src={entry.videoUrl}
                poster={entry.poster}
                playsInline
                controls
                loop
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onTimeUpdate={(e) => {
                  const v = e.currentTarget;
                  if (v.duration > 0) setProgress((v.currentTime / v.duration) * 100);
                }}
                className="w-full h-full object-cover block"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  videoRef.current?.pause();
                  setPlaying(false);
                  setLightboxOpen(true);
                }}
                aria-label="Watch clip full screen"
                className="absolute top-2 right-2 w-7 h-7 rounded-lg bg-black/55 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-sm transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <>
              <canvas
                ref={canvasRef}
                onClick={toggle}
                className="w-full h-full object-contain block cursor-pointer bg-black"
              />

              {/* Top-left Play/Pause & Time Window Control */}
              <div className="absolute top-2 left-2 px-2 py-1 rounded-lg bg-black/60 text-[10px] font-medium text-white flex items-center gap-1.5 backdrop-blur-sm">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggle();
                  }}
                  aria-label={playing ? 'Pause preview' : 'Play preview'}
                  className="inline-flex items-center gap-1 hover:text-blue-300"
                >
                  {playing ? <Pause className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
                  <span className="truncate max-w-[92px]">
                    {isProposal ? `Sample: ${span?.label || 'Preview'}` : span?.label || 'Live'}
                  </span>
                </button>
                <span className="font-mono-tabular text-[9px] text-white/75">
                  {formatTC(windowRange.start)}–{formatTC(windowRange.end)}
                </span>
              </div>

              {/* Top-right Replay + Fullscreen */}
              <div className="absolute top-2 right-2 flex items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    replayLive();
                  }}
                  aria-label="Replay preview"
                  className="w-7 h-7 rounded-lg bg-black/55 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-sm transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxOpen(true);
                  }}
                  aria-label="Watch live preview full screen"
                  className="w-7 h-7 rounded-lg bg-black/55 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-sm transition-colors"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Interactive Bottom Scrub Bar */}
              <div className="absolute inset-x-0 bottom-0 px-2 pb-1.5 pt-4 bg-black/70">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={0.5}
                  value={progress}
                  onChange={(e) => scrubLive(Number(e.target.value))}
                  aria-label="Scrub live preview"
                  className="w-full h-1 accent-blue-500 cursor-pointer block"
                />
              </div>
            </>
          )}
        </div>
      )}

      {/* Interactive Proposal Controls (Tweak Sliders + Apply / Save Preset / Discard) */}
      {isProposal && entry.proposal && (
        <div className="pt-1 space-y-2.5 border-t border-zinc-200/70 dark:border-zinc-800/70">
          {entry.proposal.tweakables && entry.proposal.tweakables.length > 0 && (
            <div className="space-y-1.5">
              {entry.proposal.tweakables.map((param) => (
                <div key={param.key} className="flex items-center gap-2.5 text-[11px]">
                  <span className="w-24 truncate text-zinc-600 dark:text-zinc-300 font-medium">
                    {param.label}
                  </span>
                  <input
                    type="range"
                    min={param.min}
                    max={param.max}
                    step={param.step}
                    value={param.value}
                    onChange={(e) => onTweakParam?.(param.key, Number(e.target.value))}
                    className="flex-1 accent-blue-600 h-1"
                  />
                  <span className="w-11 text-right font-mono-tabular text-zinc-500 dark:text-zinc-400">
                    {Number.isInteger(param.value) ? param.value : param.value.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onCommitProposal?.(false)}
              className="min-h-[34px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{hasCreatedPresets ? 'Apply & Save' : 'Apply Edit'}</span>
            </button>

            {hasCreatedPresets && (
              <button
                type="button"
                onClick={() => onCommitProposal?.(true)}
                className="min-h-[34px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200/80 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <FolderPlus className="w-3.5 h-3.5 text-blue-500" />
                <span>Save to Library Only</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onDismissProposal?.()}
              className="min-h-[34px] px-2.5 rounded-xl text-xs font-medium text-zinc-500 hover:text-red-500 whitespace-nowrap transition-colors"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {/* Interactive AI Follow-up Question & One-Tap Choices */}
      {(entry.question || (entry.choices && entry.choices.length > 0)) && !isRendering && (
        <div className="pt-1 space-y-1.5">
          {entry.question && (
            <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">{entry.question}</p>
          )}
          {entry.choices && entry.choices.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {entry.choices.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => (onSendChoice ? onSendChoice(c) : onFollowUp(c))}
                  className="min-h-[30px] px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-blue-600 hover:text-white text-zinc-700 dark:text-zinc-200 text-[11px] font-medium transition-colors"
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Clean borderless action links */}
      {!isRendering && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          {span && !isProposal && (
            <button
              type="button"
              onClick={onEditClip}
              className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-medium"
            >
              <Sliders className="w-3 h-3" />
              <span>Edit {span.label || 'clip'}</span>
            </button>
          )}
          {onRenderVideo && !hasVideo && hasPreviewTracks && (
            <button
              type="button"
              onClick={onRenderVideo}
              className="inline-flex items-center gap-1 text-zinc-600 dark:text-zinc-300 hover:text-blue-600 dark:hover:text-blue-400"
            >
              <Download className="w-3 h-3" />
              <span>Render MP4</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onFollowUp(span?.label ? `On ${span.label}, ` : 'Adjust that to ')}
            className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            <CornerUpLeft className="w-3 h-3" />
            <span>Tweak</span>
          </button>
          {!isProposal && (
            <button
              type="button"
              onClick={onUndo}
              className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <Undo2 className="w-3 h-3" />
              <span>Undo</span>
            </button>
          )}
        </div>
      )}

      {/* Full-Screen Lightbox (Live Canvas or Rendered MP4) */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black flex flex-col items-center justify-center p-4 pt-safe pb-safe"
          role="dialog"
          aria-modal="true"
          aria-label="Full screen clip preview"
        >
          <button
            type="button"
            data-guide-bypass="true"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close full screen clip"
            className="absolute top-3 right-3 min-h-[40px] px-3.5 rounded-xl bg-zinc-900/90 hover:bg-zinc-800 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-lg"
          >
            <X className="w-4 h-4" />
            <span>Exit Full Screen</span>
          </button>

          {hasVideo ? (
            <video
              src={entry.videoUrl}
              poster={entry.poster}
              controls
              autoPlay
              loop
              playsInline
              className="max-w-full max-h-[80dvh] rounded-lg bg-zinc-950 shadow-lg"
            />
          ) : (
            <canvas
              ref={lightboxCanvasRef}
              onClick={toggle}
              className="max-w-full max-h-[80dvh] rounded-lg bg-zinc-950 shadow-lg cursor-pointer"
            />
          )}

          {span && (
            <div className="mt-3 flex items-center gap-4 text-xs text-zinc-400 font-mono-tabular">
              <span>{span.label}</span>
              
              <span>
                {formatTC(windowRange.start)}–{formatTC(windowRange.end)}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
