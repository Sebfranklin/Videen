import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Code2,
  Maximize2,
  Minimize2,
  MoveVertical,
  Pause,
  Play,
  Repeat,
  Shield,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { AspectRatio } from '../types/studio';
import { RATIOS } from '../engine/renderer';
import { formatTC, useStudio } from '../hooks/useStudioStore';

const RATIO_OPTIONS: Array<{ id: AspectRatio; label: string }> = [
  { id: '9:16', label: '9:16 Tall' },
  { id: '1:1', label: '1:1 Square' },
  { id: '16:9', label: '16:9 Wide' },
  { id: '5:4', label: '5:4 Classic' },
];

export type StageLayoutMode = 'stacked' | 'split';

interface PreviewStageProps {
  layoutMode?: StageLayoutMode;
}

export const PreviewStage: React.FC<PreviewStageProps> = ({ layoutMode = 'split' }) => {
  const {
    project,
    spans,
    totalDuration,
    playhead,
    playing,
    loop,
    focusMode,
    showSafeZone,
    dragYMode,
    canvasRef,
    updateProject,
    seek,
    togglePlay,
    setLoop,
    setFocusMode,
    setShowSafeZone,
    setDragYMode,
    setActiveModal,
    renderFrameNow,
    notify,
  } = useStudio();

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const draggingCapRef = useRef(false);
  const playingStateRef = useRef(playing);
  playingStateRef.current = playing;
  const [stageDrawerOpen, setStageDrawerOpen] = useState(false);
  const [compactStage, setCompactStage] = useState(false);

  const stackedFullWidth = layoutMode === 'stacked' && !focusMode;

  const fitCanvas = useCallback(() => {
    const vp = viewportRef.current;
    const canvas = canvasRef.current;
    if (!vp || !canvas) return;
    const [cw, ch] = RATIOS[project.meta.ratio || '9:16'];
    const maxW = Math.max(80, vp.clientWidth - (stackedFullWidth ? 4 : 12));
    const maxH = Math.max(80, vp.clientHeight - (stackedFullWidth ? 4 : 12));
    const sc = Math.min(maxW / cw, maxH / ch);
    canvas.style.width = `${Math.floor(cw * sc)}px`;
    canvas.style.height = `${Math.floor(ch * sc)}px`;
    if (!playingStateRef.current) renderFrameNow();
  }, [canvasRef, project.meta.ratio, renderFrameNow, stackedFullWidth]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    fitCanvas();
    const ro = new ResizeObserver(fitCanvas);
    ro.observe(vp);
    return () => ro.disconnect();
  }, [fitCanvas, compactStage, focusMode]);

  useEffect(() => {
    if (!focusMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFocusMode(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusMode, setFocusMode]);

  const handlePointerY = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nextY = Number(Math.max(0.08, Math.min(0.92, (e.clientY - rect.top) / Math.max(1, rect.height))).toFixed(2));
    updateProject((d) => {
      d.captions.style.y = nextY;
    }, false);
  };

  const [rw, rh] = RATIOS[project.meta.ratio || '9:16'];
  const ratio = project.meta.ratio || '9:16';

  const stageSectionClass = focusMode
    ? 'fixed inset-0 z-[55]'
    : stackedFullWidth
    ? 'w-full shrink-0 border-b border-zinc-800/80'
    : 'h-full min-h-0 border-r border-zinc-800/80';

  const viewportClass = focusMode
    ? 'flex-1 min-h-0 p-2'
    : stackedFullWidth
    ? compactStage
      ? 'w-full h-[18dvh] min-h-[118px] max-h-[155px] p-0.5'
      : ratio === '16:9'
      ? 'w-full aspect-video max-h-[34dvh] p-0.5'
      : ratio === '5:4'
      ? 'w-full aspect-[5/4] max-h-[34dvh] p-0.5'
      : 'w-full h-[27dvh] min-h-[168px] max-h-[235px] p-0.5'
    : 'flex-1 min-h-0 p-2 md:p-4';

  return (
    <section
      className={`flex flex-col bg-zinc-950 text-zinc-100 select-none ${
        focusMode ? '' : 'relative '
      }${stageSectionClass}`}
    >
      {focusMode && (
        <div className="absolute top-3 right-3 z-30 flex items-center gap-2">
          <button
            type="button"
            data-guide-bypass="true"
            onClick={() => setFocusMode(false)}
            aria-label="Exit full screen"
            className="min-h-[38px] px-3 rounded-xl bg-zinc-900/90 hover:bg-zinc-800 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 backdrop-blur-md shadow-xl"
          >
            <X className="w-4 h-4" />
            <span>Exit Full Screen</span>
          </button>
        </div>
      )}

      {dragYMode && (
        <div className={`absolute ${focusMode ? 'top-3 left-3' : 'top-2 right-2'} z-20`}>
          <button
            type="button"
            onClick={() => setDragYMode(false)}
            data-help-title="Finish Moving Text"
            data-help-desc="Locks the caption height where you placed it."
            className="h-7 px-2.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[11px] font-semibold backdrop-blur-md"
          >
            Done Moving Text
          </button>
        </div>
      )}

      {/* Maximized Canvas Viewport */}
      <div
        ref={viewportRef}
        className={`flex items-center justify-center overflow-hidden ${viewportClass}`}
      >
        <canvas
          ref={canvasRef}
          width={rw}
          height={rh}
          role="img"
          aria-label="Live video preview canvas"
          data-help-title="Video Preview Screen"
          data-help-desc="Shows your live video. Tap the screen anytime to play or pause."
          onPointerDown={(e) => {
            if (dragYMode) {
              draggingCapRef.current = true;
              e.currentTarget.setPointerCapture?.(e.pointerId);
              handlePointerY(e);
            } else {
              togglePlay();
            }
          }}
          onPointerMove={(e) => {
            if (draggingCapRef.current) handlePointerY(e);
          }}
          onPointerUp={() => {
            draggingCapRef.current = false;
          }}
          className="rounded bg-black ring-1 ring-white/10 shadow-2xl cursor-pointer touch-none block"
        />
      </div>

      {/* Slim Full-Width Scrubber Strip */}
      <div className="bg-zinc-950 border-t border-zinc-900 px-2.5 sm:px-3 pt-1.5 pb-0.5 shrink-0">
        <div className="flex h-[2px] gap-0.5 rounded-full overflow-hidden opacity-75 mb-1">
          {spans.map((s, idx) => (
            <div
              key={s.track.id}
              style={{ flex: Math.max(0.2, s.dur) }}
              className={idx % 2 === 0 ? 'bg-blue-500/75' : 'bg-zinc-600/80'}
            />
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={totalDuration}
          step={0.02}
          value={Math.min(totalDuration, playhead)}
          onChange={(e) => seek(parseFloat(e.target.value) || 0)}
          aria-label="Video time slider"
          data-help-title="Time Scrubber"
          data-help-desc="Drag this slider left or right to jump to any moment in your video."
          className="studio-scrubber w-full bg-zinc-800 rounded-full h-1 block"
        />
      </div>

      {/* Compact Single-Row Transport Bar */}
      <div
        className={`bg-zinc-950 flex items-center justify-between gap-2 px-2.5 sm:px-3 py-1.5 shrink-0 ${
          focusMode ? 'pb-safe' : ''
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => togglePlay()}
            aria-label={playing ? 'Pause video' : 'Play video'}
            data-help-title={playing ? 'Pause Video' : 'Play Video'}
            data-help-desc="Plays or pauses your video preview with sound."
            className="w-8 h-8 rounded-lg bg-blue-600 hover:bg-blue-500 active:scale-95 text-white flex items-center justify-center transition-all shrink-0"
          >
            {playing ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current ml-0.5" />}
          </button>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => seek(playhead - 0.1)}
              aria-label="Step back 0.1 seconds"
              data-help-title="Step Backward"
              data-help-desc="Moves the video backward by one-tenth of a second for exact cuts."
              className="w-6 h-7 rounded-l-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-100 flex items-center justify-center transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => seek(playhead + 0.1)}
              aria-label="Step forward 0.1 seconds"
              data-help-title="Step Forward"
              data-help-desc="Moves the video forward by one-tenth of a second for exact cuts."
              className="w-6 h-7 rounded-r-lg bg-zinc-900 border-y border-r border-zinc-800 text-zinc-400 hover:text-zinc-100 flex items-center justify-center transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="font-mono-tabular text-[11px] text-zinc-500 truncate pl-0.5">
            <span className="text-zinc-200 font-medium">{formatTC(playhead)}</span>
            <span className="mx-1">/</span>
            <span>{formatTC(totalDuration)}</span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {stackedFullWidth && (
            <button
              type="button"
              onClick={() => setCompactStage((c) => !c)}
              aria-pressed={compactStage}
              aria-label={compactStage ? 'Make preview bigger' : 'More bottom editing space'}
              data-help-title={compactStage ? 'Expand Video Screen' : 'More Bottom Space'}
              data-help-desc="Shrinks the video preview slightly so you get much more room for editing below."
              className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-colors shrink-0 ${
                compactStage
                  ? 'bg-blue-600/15 border-blue-500/40 text-blue-400'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {compactStage ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            </button>
          )}

          <button
            type="button"
            onClick={() => setLoop(!loop)}
            aria-label="Repeat video"
            data-help-title="Repeat / Loop"
            data-help-desc="Plays your video over and over automatically when it reaches the end."
            className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-colors shrink-0 ${
              loop
                ? 'bg-blue-600/15 border-blue-500/40 text-blue-400'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setStageDrawerOpen((o) => !o)}
            aria-expanded={stageDrawerOpen}
            aria-label="Video shape and frame guides"
            data-help-title="Video Shape & Guides"
            data-help-desc="Opens options to change video shape (Tall 9:16, Square, Wide 16:9), move captions, or turn on safe borders."
            className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-colors shrink-0 ${
              stageDrawerOpen
                ? 'bg-blue-600 border-blue-600 text-white'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-guide-bypass={focusMode ? 'true' : undefined}
            onClick={() => setFocusMode(!focusMode)}
            aria-label={focusMode ? 'Exit full screen' : 'Full screen preview'}
            data-help-title={focusMode ? 'Exit Full Screen' : 'Full Screen'}
            data-help-desc="Makes the video screen fill the entire display so you can watch it clearly."
            className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-colors shrink-0 ${
              focusMode
                ? 'bg-blue-600 border-blue-600 text-white'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
            }`}
          >
            {focusMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Hidden Horizontal Scrollable Stage Bar */}
      {stageDrawerOpen && (
        <div className="px-2.5 py-2 bg-zinc-950 border-t border-zinc-900 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {RATIO_OPTIONS.map((r) => {
            const active = project.meta.ratio === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() =>
                  updateProject((d) => {
                    d.meta.ratio = r.id;
                  })
                }
                data-help-title={`Video Shape: ${r.label}`}
                data-help-desc="Switches your video frame between tall phone video, square posts, and wide landscape."
                className={`h-7 px-2.5 rounded-lg font-mono-tabular text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active ? 'bg-blue-600 text-white' : 'bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white'
                }`}
              >
                {r.label}
              </button>
            );
          })}

          <div className="w-px h-4 bg-zinc-800 shrink-0 mx-0.5" />

          <button
            type="button"
            onClick={() => {
              const next = !dragYMode;
              setDragYMode(next);
              notify(next ? 'Drag vertically on the video to move captions' : 'Caption height locked');
            }}
            data-help-title="Move Caption Height"
            data-help-desc="Lets you drag your captions higher or lower directly on the video."
            className={`h-7 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
              dragYMode ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-zinc-900 border border-zinc-800 text-zinc-300'
            }`}
          >
            <MoveVertical className="w-3 h-3" />
            <span>Move Text</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSafeZone(!showSafeZone)}
            data-help-title="Safe Text Guides"
            data-help-desc="Shows red safe margins so social app buttons won't cover your text."
            className={`h-7 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
              showSafeZone ? 'bg-red-500/20 text-red-300 border border-red-500/40' : 'bg-zinc-900 border border-zinc-800 text-zinc-300'
            }`}
          >
            <Shield className="w-3 h-3" />
            <span>Safe Area</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('json')}
            data-help-title="Advanced Project Code"
            data-help-desc="View or edit the raw project blueprint (for power users)."
            className="h-7 px-2.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0"
          >
            <Code2 className="w-3 h-3" />
            <span>Project JSON</span>
          </button>
        </div>
      )}
    </section>
  );
};
