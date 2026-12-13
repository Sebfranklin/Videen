import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Copy, Sliders, Trash2, X } from 'lucide-react';
import { CardLayout, EaseMode, FitMode, LookMode, Track, TransitionType } from '../types/studio';
import { ANIM_PRESETS } from '../engine/renderer';
import { BUILTIN_FX, DEFAULT_VAULT } from '../engine/sandboxFx';
import { useStudio } from '../hooks/useStudioStore';

const FRAMING_OPTS: Array<{ id: FitMode; label: string }> = [
  { id: 'cover', label: 'Fill Screen' },
  { id: 'contain-blur', label: 'Blur Sides' },
  { id: 'contain', label: 'Show Whole' },
];

const LOOK_OPTS: Array<{ id: LookMode; label: string }> = [
  { id: 'none', label: 'Original' },
  { id: 'cinema', label: 'Cinema' },
  { id: 'vivid', label: 'Vivid' },
  { id: 'warm', label: 'Warm' },
  { id: 'royal', label: 'Royal' },
  { id: 'noir', label: 'Noir' },
];

const MOTION_OPTS = [
  { id: 'zoomIn', label: 'Zoom In' },
  { id: 'zoomOut', label: 'Zoom Out' },
  { id: 'panLeft', label: 'Pan Left' },
  { id: 'panRight', label: 'Pan Right' },
  { id: 'popIn', label: 'Pop In' },
  { id: 'fadeIn', label: 'Fade In' },
  { id: 'none', label: 'Still' },
];

const TRANS_OPTS: Array<{ id: TransitionType; label: string }> = [
  { id: 'cut', label: 'Instant Cut' },
  { id: 'fade', label: 'Smooth Fade' },
  { id: 'flash', label: 'White Flash' },
  { id: 'slideLeft', label: 'Slide' },
  { id: 'zoom', label: 'Zoom' },
  { id: 'wipeUp', label: 'Wipe Up' },
];

interface ClipInspectorProps {
  inline?: boolean;
}

export const ClipInspector: React.FC<ClipInspectorProps> = ({ inline = false }) => {
  const {
    project,
    fxVault,
    assetMetaMap,
    selectedTrackId,
    setSelectedTrackId,
    updateProject,
    moveTrack,
    duplicateTrack,
    deleteTrack,
    notify,
  } = useStudio();

  const [showKeyframes, setShowKeyframes] = useState(false);

  const trackIndex = project.tracks.findIndex((t) => t.id === selectedTrackId);
  const track = trackIndex >= 0 ? project.tracks[trackIndex] : null;
  if (!track) return null;

  const meta = track.asset ? assetMetaMap.get(track.asset) : undefined;
  const customFxAll = { ...DEFAULT_VAULT, ...fxVault, ...(project.customFx || {}) };
  const activeFxIds = new Set((track.fx || []).map((f) => f.id));

  const patchTrack = (fn: (t: Track) => void, recordUndo = true) => {
    updateProject((d) => {
      const target = d.tracks.find((x) => x.id === track.id);
      if (target) fn(target);
    }, recordUndo);
  };

  const toggleFx = (id: string, defaultParams: Record<string, number>) => {
    patchTrack((t) => {
      t.fx = t.fx || [];
      const idx = t.fx.findIndex((f) => f.id === id);
      if (idx >= 0) t.fx.splice(idx, 1);
      else t.fx.push({ id, params: structuredClone(defaultParams || {}) });
    });
  };

  const T_MAX: Record<'scale' | 'x' | 'y' | 'rot' | 'opacity', [number, number]> = {
    scale: [0.05, 8],
    x: [-2500, 2500],
    y: [-2500, 2500],
    rot: [-3600, 3600],
    opacity: [0, 1],
  };

  return (
    <div
      className={
        inline
          ? 'h-full flex flex-col bg-white dark:bg-zinc-950'
          : 'fixed inset-x-0 bottom-0 z-40 bg-white dark:bg-zinc-950 border-t border-zinc-200 dark:border-zinc-800 rounded-t-2xl shadow-2xl max-h-[60dvh] flex flex-col'
      }
      role="region"
      aria-label="Clip Editor"
    >
      {!inline && (
        <div className="flex justify-center pt-2 pb-1 shrink-0">
          <div className="w-9 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700" />
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            {String(trackIndex + 1).padStart(2, '0')}. {track.label || 'Clip'}
          </h3>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={trackIndex <= 0}
            onClick={() => setSelectedTrackId(project.tracks[trackIndex - 1].id)}
            aria-label="Previous clip"
            data-help-title="Previous Clip"
            data-help-desc="Switches to edit the clip right before this one."
            className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 disabled:opacity-30 flex items-center justify-center"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={trackIndex >= project.tracks.length - 1}
            onClick={() => setSelectedTrackId(project.tracks[trackIndex + 1].id)}
            aria-label="Next clip"
            data-help-title="Next Clip"
            data-help-desc="Switches to edit the clip right after this one."
            className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 disabled:opacity-30 flex items-center justify-center"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedTrackId(null)}
            className="ml-1 min-h-[34px] px-3 rounded-lg bg-blue-600 text-white text-xs font-semibold flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5 md:hidden" />
            <span>Done</span>
          </button>
        </div>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-4 pb-safe">
        {/* Name & Timing */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">Clip Name</label>
            <input
              type="text"
              value={track.label || ''}
              onChange={(e) => patchTrack((t) => { t.label = e.target.value; }, false)}
              className="w-full min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          {track.type !== 'video' ? (
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">How Long (sec)</label>
              <input
                type="number"
                min={0.2}
                max={60}
                step={0.1}
                value={track.duration ?? 2.8}
                onChange={(e) =>
                  patchTrack((t) => {
                    t.duration = Math.max(0.2, Math.min(60, Number(e.target.value) || 2.8));
                  })
                }
                className="w-full min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-mono-tabular"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                Speed ({track.speed ?? 1}×)
              </label>
              <input
                type="number"
                min={0.25}
                max={4}
                step={0.05}
                value={track.speed ?? 1}
                onChange={(e) =>
                  patchTrack((t) => {
                    t.speed = Math.max(0.25, Math.min(4, Number(e.target.value) || 1));
                  })
                }
                className="w-full min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-mono-tabular"
              />
            </div>
          )}
        </div>

        {/* Video Trim & Volume */}
        {track.type === 'video' && (
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">Start (sec)</label>
              <input
                type="number"
                min={0}
                step={0.1}
                value={track.in ?? 0}
                onChange={(e) =>
                  patchTrack((t) => {
                    t.in = Math.max(0, Math.min((t.out || meta?.duration || 4) - 0.2, Number(e.target.value) || 0));
                  })
                }
                className="w-full min-h-[38px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">End (sec)</label>
              <input
                type="number"
                min={0.2}
                step={0.1}
                value={track.out ?? 4}
                onChange={(e) =>
                  patchTrack((t) => {
                    const mx = meta?.duration || 120;
                    t.out = Math.max((t.in || 0) + 0.2, Math.min(mx, Number(e.target.value) || mx));
                  })
                }
                className="w-full min-h-[38px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                Sound {Math.round((track.vol ?? 0) * 100)}%
              </label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={track.vol ?? 0}
                onChange={(e) => patchTrack((t) => { t.vol = Number(e.target.value); }, false)}
                className="w-full accent-blue-600 mt-2.5"
              />
            </div>
          </div>
        )}

        {/* Horizontal Framing Strip */}
        {track.type !== 'card' && (
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">How It Fits Screen</label>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {FRAMING_OPTS.map((f) => {
                const on = (track.fit || 'cover') === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => patchTrack((t) => { t.fit = f.id; })}
                    data-help-title={f.label}
                    data-help-desc="Controls whether the clip crops to fill the frame or fits completely inside."
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                      on
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Title Card Content */}
        {track.type === 'card' && (
          <div className="space-y-3 pt-3 border-t border-zinc-200 dark:border-zinc-800/80">
            <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Title Card Words &amp; Colors</p>
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">Big Headline</label>
              <textarea
                rows={2}
                value={track.card?.headline || ''}
                onChange={(e) =>
                  patchTrack((t) => {
                    t.card = { ...(t.card || { headline: '', subtext: '', badge: '', bg1: '#070B19', bg2: '#143296', accent: '#2563EB', textColor: '#FFF', layout: 'center' }), headline: e.target.value };
                  }, false)
                }
                className="w-full p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">Subtitle</label>
                <input
                  type="text"
                  value={track.card?.subtext || ''}
                  onChange={(e) => patchTrack((t) => { t.card!.subtext = e.target.value; }, false)}
                  className="w-full min-h-[38px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">Top Label</label>
                <input
                  type="text"
                  value={track.card?.badge || ''}
                  onChange={(e) => patchTrack((t) => { t.card!.badge = e.target.value; }, false)}
                  className="w-full min-h-[38px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Color 1</label>
                <input
                  type="color"
                  value={track.card?.bg1 || '#070B19'}
                  onChange={(e) => patchTrack((t) => { t.card!.bg1 = e.target.value; }, false)}
                  className="w-full h-9 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Color 2</label>
                <input
                  type="color"
                  value={track.card?.bg2 || '#143296'}
                  onChange={(e) => patchTrack((t) => { t.card!.bg2 = e.target.value; }, false)}
                  className="w-full h-9 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Badge</label>
                <input
                  type="color"
                  value={track.card?.accent || '#2563EB'}
                  onChange={(e) => patchTrack((t) => { t.card!.accent = e.target.value; }, false)}
                  className="w-full h-9 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Align</label>
                <select
                  value={track.card?.layout || 'center'}
                  onChange={(e) => patchTrack((t) => { t.card!.layout = e.target.value as CardLayout; })}
                  className="w-full h-9 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                >
                  <option value="center">Center</option>
                  <option value="editorial">Left</option>
                  <option value="bold">Bold</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Horizontal Color Filter & Brightness/Contrast */}
        <div className="space-y-2.5 pt-3 border-t border-zinc-200 dark:border-zinc-800/80">
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Color Filter</label>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {LOOK_OPTS.map((lk) => {
                const on = (track.look || 'none') === lk.id;
                return (
                  <button
                    key={lk.id}
                    type="button"
                    onClick={() => patchTrack((t) => { t.look = lk.id; })}
                    data-help-title={`${lk.label} Color Filter`}
                    data-help-desc={`Changes the color mood of this clip to ${lk.label.toLowerCase()}.`}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                      on
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {lk.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                Brightness <span className="font-mono-tabular">{track.brightness || 0}</span>
              </label>
              <input
                type="range"
                min={-0.35}
                max={0.35}
                step={0.05}
                value={track.brightness || 0}
                onChange={(e) => patchTrack((t) => { t.brightness = Number(e.target.value); }, false)}
                className="w-full accent-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                Contrast <span className="font-mono-tabular">{track.contrast || 0}</span>
              </label>
              <input
                type="range"
                min={-0.3}
                max={0.4}
                step={0.05}
                value={track.contrast || 0}
                onChange={(e) => patchTrack((t) => { t.contrast = Number(e.target.value); }, false)}
                className="w-full accent-blue-600"
              />
            </div>
          </div>
        </div>

        {/* Horizontal Motion & Transition */}
        <div className="space-y-2.5 pt-3 border-t border-zinc-200 dark:border-zinc-800/80">
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Camera Motion</label>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {MOTION_OPTS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    const p = ANIM_PRESETS[m.id] || ANIM_PRESETS.zoomIn;
                    patchTrack((t) => {
                      t.anim = {
                        ease: t.anim?.ease || 'easeOut',
                        from: structuredClone(p.from),
                        to: structuredClone(p.to),
                      };
                    });
                    notify(`Motion: ${m.label}`);
                  }}
                  data-help-title={`${m.label} Motion`}
                  data-help-desc="Adds gentle movement across this clip while it plays."
                  className="min-h-[34px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 whitespace-nowrap shrink-0"
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Transition Into Clip</label>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {TRANS_OPTS.map((tr) => {
                const on = (track.transition?.type || 'cut') === tr.id;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() =>
                      patchTrack((t) => {
                        t.transition = { type: tr.id, sec: tr.id === 'cut' ? 0 : t.transition?.sec || 0.25 };
                      })
                    }
                    data-help-title={`${tr.label} Transition`}
                    data-help-desc="Controls the visual effect when switching from the previous clip into this one."
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                      on
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {tr.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Horizontal Scrollable Visual Effects */}
        <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800/80">
          <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Special Effects</label>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {BUILTIN_FX.map((fx) => {
              const on = activeFxIds.has(fx.id);
              return (
                <button
                  key={fx.id}
                  type="button"
                  onClick={() => toggleFx(fx.id, fx.params)}
                  data-help-title={`${fx.label} Effect`}
                  data-help-desc={`Turns the ${fx.label.toLowerCase()} visual effect on or off for this clip.`}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    on
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {fx.label}
                </button>
              );
            })}
            {Object.keys(customFxAll).map((cid) => {
              const on = activeFxIds.has(cid);
              return (
                <button
                  key={cid}
                  type="button"
                  onClick={() => toggleFx(cid, customFxAll[cid]?.params || {})}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-mono-tabular border transition-colors whitespace-nowrap shrink-0 ${
                    on
                      ? 'bg-zinc-900 dark:bg-white border-zinc-900 dark:border-white text-white dark:text-zinc-900 font-semibold'
                      : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {cid}
                </button>
              );
            })}
          </div>
        </div>

        {/* Advanced Keyframes & FX Param Tuner */}
        <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800/80">
          <button
            type="button"
            onClick={() => setShowKeyframes((s) => !s)}
            data-help-title="Fine-Tune Animation Numbers"
            data-help-desc="Advanced controls for exact zoom, position, rotation, and smoothness."
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>{showKeyframes ? 'Hide Advanced Settings' : 'Advanced Animation & Smoothing'}</span>
          </button>

          {showKeyframes && (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Movement Smoothness</label>
                  <select
                    value={track.anim?.ease || 'easeOut'}
                    onChange={(e) =>
                      patchTrack((t) => {
                        t.anim = t.anim || { ease: 'easeOut', ...structuredClone(ANIM_PRESETS.zoomIn) };
                        t.anim.ease = e.target.value as EaseMode;
                      })
                    }
                    className="w-full h-9 px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                  >
                    <option value="easeOut">Smooth Stop</option>
                    <option value="easeInOut">Gentle Both Ends</option>
                    <option value="spring">Spring Bounce</option>
                    <option value="bounce">Playful Bounce</option>
                    <option value="linear">Steady Speed</option>
                    <option value="easeIn">Smooth Start</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Transition Length (sec)</label>
                  <input
                    type="number"
                    min={0}
                    max={1}
                    step={0.05}
                    value={track.transition?.sec ?? 0.25}
                    onChange={(e) =>
                      patchTrack((t) => {
                        t.transition = {
                          ...(t.transition || { type: 'fade' }),
                          sec: Math.max(0, Math.min(1, Number(e.target.value) || 0)),
                        };
                      })
                    }
                    className="w-full h-9 px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
                  />
                </div>
              </div>

              {(['from', 'to'] as const).map((side) => (
                <div key={side}>
                  <p className="text-[11px] font-medium text-zinc-500 mb-1">
                    {side === 'from' ? 'Start Pose' : 'End Pose'}
                  </p>
                  <div className="grid grid-cols-5 gap-1.5">
                    {(['scale', 'x', 'y', 'rot', 'opacity'] as const).map((k) => (
                      <div key={k}>
                        <span className="block text-[10px] text-zinc-400 text-center">{k}</span>
                        <input
                          type="number"
                          step="any"
                          value={track.anim?.[side]?.[k] ?? (k === 'scale' || k === 'opacity' ? 1 : 0)}
                          onChange={(e) => {
                            const [lo, hi] = T_MAX[k];
                            const v = Math.min(hi, Math.max(lo, Number(e.target.value) || 0));
                            patchTrack((t) => {
                              t.anim = t.anim || {
                                ease: 'easeOut',
                                from: { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 },
                                to: { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 },
                              };
                              t.anim[side][k] = v;
                            });
                          }}
                          className="w-full h-9 px-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular text-center"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Reorder / Duplicate / Delete */}
        <div className="grid grid-cols-4 gap-1.5 pt-2">
          <button
            type="button"
            disabled={trackIndex <= 0}
            onClick={() => moveTrack(trackIndex, -1)}
            data-help-title="Move Clip Earlier"
            data-help-desc="Moves this clip one step closer to the beginning of your video."
            className="inline-flex items-center justify-center gap-1 min-h-[40px] rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 disabled:opacity-30"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Earlier</span>
          </button>
          <button
            type="button"
            disabled={trackIndex >= project.tracks.length - 1}
            onClick={() => moveTrack(trackIndex, 1)}
            data-help-title="Move Clip Later"
            data-help-desc="Moves this clip one step closer to the end of your video."
            className="inline-flex items-center justify-center gap-1 min-h-[40px] rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 disabled:opacity-30"
          >
            <span>Later</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => duplicateTrack(track.id)}
            data-help-title="Make a Copy"
            data-help-desc="Duplicates this clip right next to itself on the timeline."
            className="inline-flex items-center justify-center gap-1 min-h-[40px] rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copy</span>
          </button>
          <button
            type="button"
            onClick={() => deleteTrack(track.id)}
            data-help-title="Delete Clip"
            data-help-desc="Removes this clip from your video (you can tap Undo if you change your mind)."
            className="inline-flex items-center justify-center gap-1 min-h-[40px] rounded-xl bg-red-500/10 border border-red-500/20 text-xs font-semibold text-red-600 dark:text-red-400"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>
        </div>
      </div>
    </div>
  );
};
