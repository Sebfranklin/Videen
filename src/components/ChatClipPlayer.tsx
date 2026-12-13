import React, { useEffect, useRef, useState } from 'react';
import { CornerUpLeft, Maximize2, Pause, Play, Sliders, Undo2, X } from 'lucide-react';
import { AiChatEntry } from '../types/studio';
import { formatTC } from '../engine/aiBridge';

interface ChatClipPlayerProps {
  entry: AiChatEntry;
  expanded?: boolean;
  onEditClip: () => void;
  onFollowUp: (prefill: string) => void;
  onUndo: () => void;
}

export const ChatClipPlayer: React.FC<ChatClipPlayerProps> = ({
  entry,
  expanded = false,
  onEditClip,
  onFollowUp,
  onUndo,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const isWorking = entry.status === 'working';
  const isRendering = entry.status === 'rendering';
  const hasVideo = Boolean(entry.videoUrl);
  const span = entry.focusSpan;

  const aspectClass = expanded
    ? entry.ratio === '16:9'
      ? 'aspect-video max-w-[440px]'
      : entry.ratio === '1:1'
      ? 'aspect-square max-w-[320px]'
      : entry.ratio === '5:4'
      ? 'aspect-[5/4] max-w-[340px]'
      : 'aspect-[9/16] max-w-[245px]'
    : entry.ratio === '16:9'
    ? 'aspect-video max-w-[300px]'
    : entry.ratio === '1:1'
    ? 'aspect-square max-w-[230px]'
    : entry.ratio === '5:4'
    ? 'aspect-[5/4] max-w-[250px]'
    : 'aspect-[9/16] max-w-[175px]';

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !entry.videoUrl) return;
    // Auto-preview once when a freshly rendered segment lands
    v.currentTime = 0;
    v.play()
      .then(() => setPlaying(true))
      .catch(() => setPlaying(false));
  }, [entry.videoUrl]);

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
  };

  if (isWorking) {
    return (
      <div className="mt-2.5 flex items-center gap-2.5 text-xs text-zinc-500 dark:text-zinc-400">
        <span className="inline-block w-16 h-1 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
          <span className="block h-full w-1/2 rounded-full bg-blue-600 translate-x-1/2 transition-transform duration-500" />
        </span>
        <span>Applying changes…</span>
      </div>
    );
  }

  return (
    <div className="mt-2.5 space-y-2">
      {/* Rendered Video Frame (clean, borderless, aspect-matched) */}
      {(isRendering || hasVideo || entry.poster) && (
        <div
          className={`relative ${aspectClass} w-full rounded-xl overflow-hidden bg-zinc-950 ring-1 ring-black/10 dark:ring-white/10 shadow-lg select-none`}
        >
          {isRendering ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-zinc-950">
              <div className="w-24 h-1 rounded-full bg-zinc-800 overflow-hidden mb-2.5">
                <div
                  className="h-full bg-blue-600 transition-all duration-150"
                  style={{ width: `${Math.max(8, entry.renderPct || 10)}%` }}
                />
              </div>
              <span className="text-[11px] font-medium text-zinc-300">
                Rendering {span?.label || 'clip'}…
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
                loop
                onClick={toggle}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onTimeUpdate={(e) => {
                  const v = e.currentTarget;
                  if (v.duration > 0) setProgress((v.currentTime / v.duration) * 100);
                }}
                className="w-full h-full object-cover cursor-pointer block"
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
                data-help-title="Watch Clip Full Screen"
                data-help-desc="Opens this edited clip full screen so you can check every detail clearly."
                className="absolute top-2 right-2 w-7 h-7 rounded-lg bg-black/55 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-sm transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>

              {/* Subtle bottom scrim & clip controls */}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent pt-6 pb-2 px-2.5 flex flex-col gap-1.5">
                <div className="h-[2px] w-full bg-white/25 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-white transition-all duration-75"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-white">
                  <button
                    type="button"
                    onClick={toggle}
                    aria-label={playing ? 'Pause clip' : 'Play clip'}
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium hover:text-blue-300 transition-colors"
                  >
                    {playing ? (
                      <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current" />
                    )}
                    <span className="truncate max-w-[100px]">{span?.label || 'Clip'}</span>
                  </button>
                  {span && (
                    <span className="font-mono-tabular text-[10px] text-white/75 shrink-0">
                      {formatTC(span.start)}–{formatTC(span.end)}
                    </span>
                  )}
                </div>
              </div>
            </>
          ) : (
            entry.poster && (
              <div className="relative w-full h-full">
                <img
                  src={entry.poster}
                  alt={span?.label || 'Edited clip preview'}
                  className="w-full h-full object-cover"
                />
                {span && (
                  <button
                    type="button"
                    onClick={onEditClip}
                    className="absolute inset-0 bg-black/35 hover:bg-black/45 flex items-center justify-center transition-colors"
                    aria-label="Open clip in editor"
                  >
                    <span className="w-9 h-9 rounded-full bg-white/90 text-zinc-950 flex items-center justify-center shadow">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </span>
                  </button>
                )}
              </div>
            )
          )}
        </div>
      )}

      {/* Clean borderless follow-up links */}
      {!isRendering && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          {span && (
            <button
              type="button"
              onClick={onEditClip}
              data-help-title={`Open ${span.label || 'Clip'} in Editor`}
              data-help-desc="Jumps straight to this edited clip so you can fine-tune every slider yourself."
              className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-medium"
            >
              <Sliders className="w-3 h-3" />
              <span>Edit {span.label || 'clip'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              onFollowUp(span?.label ? `On ${span.label}, ` : 'Adjust that to ')
            }
            data-help-title="Ask AI to Tweak This"
            data-help-desc="Starts a follow-up message so you can ask the AI to change what it just edited."
            className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            <CornerUpLeft className="w-3 h-3" />
            <span>Tweak</span>
          </button>
          <button
            type="button"
            onClick={onUndo}
            data-help-title="Undo This AI Edit"
            data-help-desc="Reverts your video back to how it looked before this AI edit."
            className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            <Undo2 className="w-3 h-3" />
            <span>Undo</span>
          </button>
        </div>
      )}

      {/* Full-Screen Lightbox for Watching an Edited Chat Clip */}
      {lightboxOpen && entry.videoUrl && (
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
            className="absolute top-3 right-3 min-h-[40px] px-3.5 rounded-xl bg-zinc-900/90 hover:bg-zinc-800 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xl"
          >
            <X className="w-4 h-4" />
            <span>Exit Full Screen</span>
          </button>

          <video
            src={entry.videoUrl}
            poster={entry.poster}
            controls
            autoPlay
            loop
            playsInline
            className="max-w-full max-h-[80dvh] rounded-xl bg-zinc-950 shadow-2xl"
          />

          {span && (
            <div className="mt-3 flex items-center gap-4 text-xs text-zinc-400 font-mono-tabular">
              <span>{span.label}</span>
              <span aria-hidden="true">·</span>
              <span>
                {formatTC(span.start)}–{formatTC(span.end)}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
