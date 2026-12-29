import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Pause,
  Play,
  Sliders,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CardLayout, EaseMode, FitMode, LookMode, Track, TransitionType } from '../types/studio';
import { DEFAULT_TEXT_FONT, TEXT_FONT_GROUPS, TEXT_FONTS, resolveFontCss } from '../engine/fonts';
import { ANIM_PRESETS } from '../engine/renderer';
import { BUILTIN_FX, DEFAULT_ANIM_VAULT, DEFAULT_TRANS_VAULT, DEFAULT_VAULT } from '../engine/sandboxFx';
import { InspectorTab, useStudio } from '../hooks/useStudioStore';
import { AudioWaveformEditor } from './AudioWaveformEditor';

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

const INSPECTOR_TABS: Array<{ id: InspectorTab; label: string; videoOnly?: boolean }> = [
  { id: 'basics', label: 'Basics' },
  { id: 'audio', label: 'Audio', videoOnly: true },
  { id: 'color', label: 'Color & Light' },
  { id: 'motion', label: 'Motion & Cut' },
  { id: 'fx', label: 'Effects' },
];

interface ClipInspectorProps {
  inline?: boolean;
}

export const ClipInspector: React.FC<ClipInspectorProps> = ({ inline = false }) => {
  const {
    project,
    fxVault,
    animVault,
    transVault,
    assetMetaMap,
    audioBufferCache,
    selectedTrackId,
    inspectorTab,
    playing,
    spans,
    previewScene,
    aiRefs,
    setSelectedTrackId,
    setInspectorOpen,
    setInspectorTab,
    updateProject,
    saveUndoCheckpoint,
    togglePlay,
    moveTrack,
    duplicateTrack,
    deleteTrack,
    toggleAiRef,
    applyPastedSnippetToTrack,
    saveCustomAnim,
    notify,
  } = useStudio();

  const [showKeyframes, setShowKeyframes] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteInput, setPasteInput] = useState('');

  const trackIndex = project.tracks.findIndex((t) => t.id === selectedTrackId);
  const track = trackIndex >= 0 ? project.tracks[trackIndex] : null;
  if (!track) return null;
  const span = spans.find((sp) => sp.track.id === track.id);
  const effectiveTab: InspectorTab =
    inspectorTab === 'audio' && track.type !== 'video' ? 'basics' : inspectorTab;

  const isPinned = aiRefs.some((r) => r.trackId === track.id && (r.kind === 'clip' || r.kind === 'image'));

  const meta = track.asset ? assetMetaMap.get(track.asset) : undefined;
  const clipAudioBuf = track.type === 'video' && track.asset ? audioBufferCache.get(track.asset) : undefined;
  const customFxAll = { ...DEFAULT_VAULT, ...fxVault, ...(project.customFx || {}) };
  const customAnimsAll = { ...DEFAULT_ANIM_VAULT, ...animVault, ...(project.customAnims || {}) };
  const customTransAll = { ...DEFAULT_TRANS_VAULT, ...transVault, ...(project.customTransitions || {}) };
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
    scale: [0.4, 2.5],
    x: [-280, 280],
    y: [-280, 280],
    rot: [-45, 45],
    opacity: [0.1, 1],
  };

  const closeEditor = () => {
    setInspectorOpen(false);
  };

  const applyPaste = () => {
    if (!pasteInput.trim()) return;
    if (applyPastedSnippetToTrack(track.id, pasteInput)) {
      setPasteInput('');
      setShowPasteBox(false);
    }
  };

  return (
    <div
      className={
        inline
          ? 'h-full flex flex-col bg-white dark:bg-zinc-950'
          : 'w-full shrink-0 flex flex-col bg-white dark:bg-zinc-950 border-t border-zinc-200 dark:border-zinc-800 rounded-t-2xl shadow-sm'
      }
      role="region"
      aria-label="Clip Editor"
    >
      {/* Compact Header with Clip Counter, + Ref AI Pin, & Paste Code Toggle */}
      <div className="flex items-center justify-between gap-1.5 px-3 py-2 border-b border-zinc-200/70 dark:border-zinc-800/70 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            disabled={trackIndex <= 0}
            onClick={() => setSelectedTrackId(project.tracks[trackIndex - 1].id)}
            aria-label="Previous clip"
            className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 disabled:opacity-30 flex items-center justify-center shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <span className="font-mono-tabular text-xs font-semibold text-zinc-600 dark:text-zinc-300 shrink-0">
            {trackIndex + 1}/{project.tracks.length}
          </span>
          <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            {track.label || 'Clip'}
          </h3>

          <button
            type="button"
            disabled={trackIndex >= project.tracks.length - 1}
            onClick={() => setSelectedTrackId(project.tracks[trackIndex + 1].id)}
            aria-label="Next clip"
            className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 disabled:opacity-30 flex items-center justify-center shrink-0"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() =>
              toggleAiRef({
                kind: track.type === 'image' ? 'image' : 'clip',
                trackId: track.id,
                clipIndex: trackIndex,
                label: `@${track.type === 'image' ? 'Image' : 'Clip'} ${trackIndex + 1}`,
                detail: track.label,
              })
            }
            className={`h-7 px-2 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
              isPinned
                ? 'bg-blue-600 text-white'
                : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
            }`}
          >
            <AtSign className="w-3 h-3" />
            <span>{isPinned ? 'Pinned' : 'Ref AI'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowPasteBox((v) => !v)}
            className={`h-7 px-2 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
              showPasteBox
                ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
            }`}
          >
            <ClipboardPaste className="w-3 h-3" />
            <span>Paste</span>
          </button>
        </div>
      </div>

      {showPasteBox && (
        <div className="flex items-center gap-1.5 px-3 py-2 border-b border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50 dark:bg-zinc-900/50 shrink-0">
          <input
            type="text"
            value={pasteInput}
            onChange={(e) => setPasteInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && applyPaste()}
            placeholder='Paste transition ("fade 0.35"), motion ("zoomIn"), color ("cinema"), or FX JSON/JS…'
            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          />
          <button
            type="button"
            onClick={applyPaste}
            className="h-8 px-3 rounded-lg bg-blue-600 text-white text-xs font-semibold shrink-0"
          >
            Apply
          </button>
        </div>
      )}

      {/* Horizontal Category Sub-Tabs */}
      <div className="flex items-center gap-1 px-3 border-b border-zinc-200/70 dark:border-zinc-800/70 overflow-x-auto no-scrollbar shrink-0">
        {INSPECTOR_TABS.filter((t) => !t.videoOnly || track.type === 'video').map((t) => {
          const active = effectiveTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setInspectorTab(t.id)}
              className={`min-h-[36px] px-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'border-blue-600 text-zinc-950 dark:text-white font-semibold'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Focused Tab Body */}
      <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-3.5 pb-6 space-y-3.5">
        {effectiveTab === 'basics' && (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1">Clip Name</label>
                <input
                  type="text"
                  value={track.label || ''}
                  onFocus={saveUndoCheckpoint}
                  onChange={(e) => patchTrack((t) => { t.label = e.target.value; }, false)}
                  className="w-full min-h-[38px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                />
              </div>

              {track.type !== 'video' ? (
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1">Duration (seconds)</label>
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
                    className="w-full min-h-[38px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-mono-tabular"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1">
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
                    className="w-full min-h-[38px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-mono-tabular"
                  />
                </div>
              )}
            </div>

            {track.type === 'video' && (
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1">Start (seconds)</label>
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
                    className="w-full min-h-[36px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1">End (seconds)</label>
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
                    className="w-full min-h-[36px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1">
                    Sound {Math.round((track.vol ?? 0) * 100)}%
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={track.vol ?? 0}
                    onPointerDown={saveUndoCheckpoint}
                    onChange={(e) => patchTrack((t) => { t.vol = Number(e.target.value); }, false)}
                    className="w-full accent-blue-600 mt-2"
                  />
                </div>
              </div>
            )}

            {track.type !== 'card' && (
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">How It Fits Screen</label>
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
                        className={`min-h-[34px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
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

            {track.type === 'card' && (
              <div className="space-y-2.5 pt-2 border-t border-zinc-200 dark:border-zinc-800/80">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1">Big Headline</label>
                  <textarea
                    rows={2}
                    value={track.card?.headline || ''}
                    onFocus={saveUndoCheckpoint}
                    onChange={(e) =>
                      patchTrack((t) => {
                        t.card = { ...(t.card || { headline: '', subtext: '', badge: '', bg1: '#070B19', bg2: '#143296', accent: '#2563EB', textColor: '#FFF', layout: 'center' }), headline: e.target.value };
                      }, false)
                    }
                    className="w-full p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1">Subtitle</label>
                    <input
                      type="text"
                      value={track.card?.subtext || ''}
                      onFocus={saveUndoCheckpoint}
                      onChange={(e) => patchTrack((t) => { t.card!.subtext = e.target.value; }, false)}
                      className="w-full min-h-[36px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1">Top Label</label>
                    <input
                      type="text"
                      value={track.card?.badge || ''}
                      onFocus={saveUndoCheckpoint}
                      onChange={(e) => patchTrack((t) => { t.card!.badge = e.target.value; }, false)}
                      className="w-full min-h-[36px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">Color 1</label>
                    <input
                      type="color"
                      value={track.card?.bg1 || '#070B19'}
                      onFocus={saveUndoCheckpoint}
                      onChange={(e) => patchTrack((t) => { t.card!.bg1 = e.target.value; }, false)}
                      className="w-full h-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">Color 2</label>
                    <input
                      type="color"
                      value={track.card?.bg2 || '#143296'}
                      onFocus={saveUndoCheckpoint}
                      onChange={(e) => patchTrack((t) => { t.card!.bg2 = e.target.value; }, false)}
                      className="w-full h-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">Badge</label>
                    <input
                      type="color"
                      value={track.card?.accent || '#2563EB'}
                      onFocus={saveUndoCheckpoint}
                      onChange={(e) => patchTrack((t) => { t.card!.accent = e.target.value; }, false)}
                      className="w-full h-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">Scene Mode</label>
                    <select
                      value={track.card?.layout || 'center'}
                      onChange={(e) => patchTrack((t) => { t.card!.layout = e.target.value as CardLayout; })}
                      className="w-full h-8 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                    >
                      <option value="center">Center Title</option>
                      <option value="editorial">Left Editorial</option>
                      <option value="bold">Bold Display</option>
                      <option value="visual">Visual Only (No Title)</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="card-font-select" className="block text-[11px] text-zinc-500 mb-1">Font</label>
                    <select
                      id="card-font-select"
                      name="card-font-select"
                      value={resolveFontCss(track.card?.font || DEFAULT_TEXT_FONT)}
                      style={{ fontFamily: resolveFontCss(track.card?.font || DEFAULT_TEXT_FONT) }}
                      onChange={(e) =>
                        patchTrack((t) => {
                          if (t.card) t.card.font = e.target.value;
                        })
                      }
                      className="w-full h-8 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                    >
                      {TEXT_FONT_GROUPS.map((group) => (
                        <optgroup key={group} label={group}>
                          {TEXT_FONTS.filter((f) => f.category === group).map((f) => (
                            <option key={f.id} value={f.css}>
                              {f.label}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="card-text-color" className="block text-[11px] text-zinc-500 mb-1">Text Color</label>
                    <input
                      id="card-text-color"
                      name="card-text-color"
                      type="color"
                      value={track.card?.textColor || '#FFFFFF'}
                      onFocus={saveUndoCheckpoint}
                      onChange={(e) =>
                        patchTrack((t) => {
                          if (t.card) t.card.textColor = e.target.value;
                        }, false)
                      }
                      className="w-full h-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5 cursor-pointer"
                    />
                  </div>
                </div>
                {track.card?.layout === 'visual' && (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Title text is hidden in Visual Only mode — ideal for pure animated FX or overlays.
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-4 gap-1.5 pt-1">
              <button
                type="button"
                disabled={trackIndex <= 0}
                onClick={() => moveTrack(trackIndex, -1)}
                data-help-title="Move Clip Earlier"
                data-help-desc="Moves this clip one step closer to the beginning of your video."
                className="inline-flex items-center justify-center gap-1 min-h-[36px] rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 disabled:opacity-30"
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
                className="inline-flex items-center justify-center gap-1 min-h-[36px] rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 disabled:opacity-30"
              >
                <span>Later</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => duplicateTrack(track.id)}
                data-help-title="Make a Copy"
                data-help-desc="Duplicates this clip right next to itself on the timeline."
                className="inline-flex items-center justify-center gap-1 min-h-[36px] rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </button>
              <button
                type="button"
                onClick={() => deleteTrack(track.id)}
                data-help-title="Delete Clip"
                data-help-desc="Removes this clip from your video (you can tap Undo if you change your mind)."
                className="inline-flex items-center justify-center gap-1 min-h-[36px] rounded-xl bg-red-500/10 border border-red-500/20 text-xs font-semibold text-red-600 dark:text-red-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </div>
          </>
        )}

        {effectiveTab === 'audio' && track.type === 'video' && (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Clip Audio Trim &amp; Fades
                </div>
                <div className="text-[11px] text-zinc-500 font-mono-tabular">
                  {clipAudioBuf
                    ? `Source ${clipAudioBuf.duration.toFixed(1)}s, speed ${track.speed ?? 1}×`
                    : meta?.hasAudio
                    ? 'Decoding audio waveform…'
                    : 'No embedded audio detected in this video clip'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => patchTrack((t) => { t.audioMuted = !t.audioMuted; })}
                className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  track.audioMuted
                    ? 'bg-red-500/15 border-red-500/30 text-red-500'
                    : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200'
                }`}
              >
                {track.audioMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>{track.audioMuted ? 'Muted' : 'Mute'}</span>
              </button>
            </div>

            {clipAudioBuf && (
              <AudioWaveformEditor
                buffer={clipAudioBuf}
                accentColor="#10B981"
                inSec={track.in ?? 0}
                outSec={track.out ?? clipAudioBuf.duration}
                fadeIn={track.audioFadeIn ?? 0}
                fadeOut={track.audioFadeOut ?? 0}
                vol={track.vol ?? 1}
                speed={track.speed ?? 1}
                muted={Boolean(track.audioMuted)}
                onChangeStart={saveUndoCheckpoint}
                onChangeTrim={(nextIn, nextOut) =>
                  patchTrack((t) => {
                    t.in = nextIn;
                    t.out = nextOut;
                  }, false)
                }
                onChangeFades={(nextFi, nextFo) =>
                  patchTrack((t) => {
                    t.audioFadeIn = nextFi;
                    t.audioFadeOut = nextFo;
                  }, false)
                }
                onResetTrim={() =>
                  patchTrack((t) => {
                    t.in = 0;
                    t.out = Number(clipAudioBuf.duration.toFixed(2));
                    t.audioFadeIn = 0;
                    t.audioFadeOut = 0;
                  })
                }
              />
            )}

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-300 mb-1 font-mono-tabular">
                  Volume {Math.round((track.vol ?? 0) * 100)}%
                </label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={track.vol ?? 0}
                  onPointerDown={saveUndoCheckpoint}
                  onChange={(e) => patchTrack((t) => { t.vol = Number(e.target.value); }, false)}
                  className="w-full accent-emerald-500 mt-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-300 mb-1 font-mono-tabular">
                  Fade In {(track.audioFadeIn ?? 0).toFixed(2)}s
                </label>
                <input
                  type="range"
                  min={0}
                  max={4}
                  step={0.05}
                  value={track.audioFadeIn ?? 0}
                  onPointerDown={saveUndoCheckpoint}
                  onChange={(e) => patchTrack((t) => { t.audioFadeIn = Number(e.target.value); }, false)}
                  className="w-full accent-emerald-500 mt-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-300 mb-1 font-mono-tabular">
                  Fade Out {(track.audioFadeOut ?? 0).toFixed(2)}s
                </label>
                <input
                  type="range"
                  min={0}
                  max={4}
                  step={0.05}
                  value={track.audioFadeOut ?? 0}
                  onPointerDown={saveUndoCheckpoint}
                  onChange={(e) => patchTrack((t) => { t.audioFadeOut = Number(e.target.value); }, false)}
                  className="w-full accent-emerald-500 mt-1.5"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-zinc-500">Quick Fades</span>
              <div className="flex items-center gap-1.5">
                {[0, 0.25, 0.5, 1.0].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() =>
                      patchTrack((t) => {
                        t.audioFadeIn = sec;
                        t.audioFadeOut = sec;
                      })
                    }
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-mono-tabular border whitespace-nowrap transition-colors ${
                      Math.abs((track.audioFadeIn ?? 0) - sec) < 0.02 &&
                      Math.abs((track.audioFadeOut ?? 0) - sec) < 0.02
                        ? 'bg-emerald-600 border-emerald-600 text-white font-semibold'
                        : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {sec === 0 ? 'None' : `${sec}s`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {effectiveTab === 'color' && (
          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">Color Filter</label>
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
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        on
                          ? 'bg-blue-600 text-white'
                          : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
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
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1">
                  Brightness <span className="font-mono-tabular">{track.brightness || 0}</span>
                </label>
                <input
                  type="range"
                  min={-0.35}
                  max={0.35}
                  step={0.05}
                  value={track.brightness || 0}
                  onPointerDown={saveUndoCheckpoint}
                  onChange={(e) => patchTrack((t) => { t.brightness = Number(e.target.value); }, false)}
                  className="w-full accent-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1">
                  Contrast <span className="font-mono-tabular">{track.contrast || 0}</span>
                </label>
                <input
                  type="range"
                  min={-0.3}
                  max={0.4}
                  step={0.05}
                  value={track.contrast || 0}
                  onPointerDown={saveUndoCheckpoint}
                  onChange={(e) => patchTrack((t) => { t.contrast = Number(e.target.value); }, false)}
                  className="w-full accent-blue-600"
                />
              </div>
            </div>
          </div>
        )}

        {effectiveTab === 'motion' && (
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">Camera Motion</label>
                <button
                  type="button"
                  onClick={() => {
                    const id = 'anim_' + Date.now().toString(36).slice(-4);
                    const cur = track.anim || {
                      ease: 'expoOut' as EaseMode,
                      from: { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 },
                      to: { scale: 1.08, x: 0, y: 0, rot: 0, opacity: 1 },
                    };
                    saveCustomAnim(id, {
                      name: `${track.label || 'Clip'} Motion`,
                      ease: cur.ease || 'expoOut',
                      from: structuredClone(cur.from),
                      to: structuredClone(cur.to),
                      ...(cur.keyframes ? { keyframes: structuredClone(cur.keyframes) } : {}),
                      ...(cur.pulse ? { pulse: structuredClone(cur.pulse) } : {}),
                    });
                  }}
                  className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  Save Motion Preset
                </button>
              </div>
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
                      if (span) previewScene(span.start, span.start + Math.min(span.dur, 4));
                    }}
                    data-help-title={`${m.label} Motion`}
                    data-help-desc="Adds gentle movement across this clip while it plays."
                    className="min-h-[36px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 whitespace-nowrap shrink-0"
                  >
                    {m.label}
                  </button>
                ))}
                {Object.entries(customAnimsAll).map(([aid, def]) => {
                  const on = track.anim?.customId === aid;
                  return (
                    <button
                      key={aid}
                      type="button"
                      onClick={() => {
                        patchTrack((t) => {
                          t.anim = {
                            ease: def.ease,
                            from: structuredClone(def.from),
                            to: structuredClone(def.to),
                            customId: aid,
                            ...(def.keyframes ? { keyframes: structuredClone(def.keyframes) } : {}),
                            ...(def.pulse ? { pulse: structuredClone(def.pulse) } : {}),
                          };
                        });
                        notify(`Applied "${def.name || aid}"`);
                        if (span) previewScene(span.start, span.start + Math.min(span.dur, 4));
                      }}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 transition-colors ${
                        on
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {def.name || aid}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">Transition Into Clip</label>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {TRANS_OPTS.map((tr) => {
                  const on = (track.transition?.type || 'cut') === tr.id;
                  return (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() => {
                        const sec = tr.id === 'cut' ? 0 : track.transition?.sec || 0.25;
                        patchTrack((t) => {
                          t.transition = { type: tr.id, sec };
                        });
                        if (span) {
                          const cut = span.start;
                          previewScene(Math.max(0, cut - 0.3), cut + Math.max(0.2, sec) + 0.3);
                        }
                      }}
                      data-help-title={`${tr.label} Transition`}
                      data-help-desc="Controls the visual effect when switching from the previous clip into this one."
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                        on
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {tr.label}
                    </button>
                  );
                })}
                {Object.entries(customTransAll).map(([tid, def]) => {
                  const on = track.transition?.type === 'custom' && track.transition?.customId === tid;
                  return (
                    <button
                      key={tid}
                      type="button"
                      onClick={() => {
                        patchTrack((t) => {
                          t.transition = { type: 'custom', sec: def.sec || 0.34, customId: tid };
                        });
                        if (span) {
                          const cut = span.start;
                          previewScene(Math.max(0, cut - 0.3), cut + Math.max(0.2, def.sec || 0.34) + 0.3);
                        }
                      }}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                        on
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {def.name || tid}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-1">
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
                <div className="mt-2.5 space-y-2.5">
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
                        <option value="expoOut">Kinetic Decel (Expo)</option>
                        <option value="easeOut">Smooth Stop</option>
                        <option value="easeInOut">Gentle Both Ends</option>
                        <option value="spring">Spring Bounce</option>
                        <option value="bounce">Playful Bounce</option>
                        <option value="expoIn">Whip In (Expo)</option>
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
                            <span className="block text-[10px] text-zinc-600 dark:text-zinc-400 text-center">{k}</span>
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
                              className="w-full h-8 px-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular text-center"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {effectiveTab === 'fx' && (
          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-2">
              Tap effects to layer on this clip
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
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
        )}
      </div>

      {/* FrontRow-Inspired Sticky Bottom Bar (Close | Play/Pause | Done) */}
      <div className="grid grid-cols-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-1.5 pb-safe shrink-0">
        <button
          type="button"
          onClick={closeEditor}
          aria-label="Close clip editor"
          className="min-h-[38px] rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-white flex items-center justify-center transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => togglePlay()}
          aria-label={playing ? 'Pause preview' : 'Play preview'}
          className="min-h-[38px] rounded-xl text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-900 flex items-center justify-center transition-colors"
        >
          {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={closeEditor}
          aria-label="Done editing clip"
          className="min-h-[38px] rounded-xl text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 flex items-center justify-center font-semibold transition-colors"
        >
          <Check className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
