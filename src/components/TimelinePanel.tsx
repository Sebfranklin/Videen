import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  AtSign,
  BookOpen,
  ClipboardPaste,
  Copy,
  Eye,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  List,
  Plus,
  Scissors,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Wand2,
  X,
} from 'lucide-react';
import { TransitionType } from '../types/studio';
import { findCalmOverlaySpot } from '../engine/aiBridge';
import { emptyProject, getTrackDuration } from '../engine/renderer';
import { formatTC, useStudio } from '../hooks/useStudioStore';

const QUICK_TRANSITIONS: Array<{ id: TransitionType; label: string }> = [
  { id: 'cut', label: 'Cut' },
  { id: 'fade', label: 'Fade' },
  { id: 'flash', label: 'Flash' },
  { id: 'slideLeft', label: 'Slide' },
  { id: 'zoom', label: 'Zoom' },
  { id: 'wipeUp', label: 'Wipe' },
];

export const TimelinePanel: React.FC = () => {
  const {
    project,
    assets,
    assetMetaMap,
    selectedTrackId,
    selectedTransitionId,
    inspectorOpen,
    playingTrackIndex,
    playhead,
    totalDuration,
    aiBusy,
    aiRefs,
    layoutReport,
    setSelectedTrackId,
    setSelectedTransitionId,
    setInspectorOpen,
    openClipInspector,
    setSelectedOverlayId,
    setActiveModal,
    setActiveTab,
    setAiSubTab,
    updateProject,
    replaceProject,
    handleUploadedFiles,
    addBlankCard,
    splitAtPlayhead,
    duplicateTrack,
    deleteTrack,
    moveTrack,
    scanAllMedia,
    autoPlaceCaptionsY,
    runVisionDescribe,
    toggleAiRef,
    removeAiRef,
    clearAiRefs,
    applyPastedSnippetToTrack,
    sendAiPrompt,
    seek,
    spans,
    notify,
  } = useStudio();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const trackScrollRef = useRef<HTMLDivElement | null>(null);
  const [viewMode, setViewMode] = useState<'tracks' | 'list'>('tracks');
  const [quickPrompt, setQuickPrompt] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [pasteTargetId, setPasteTargetId] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState('');

  const selectedIndex = project.tracks.findIndex((t) => t.id === selectedTrackId);
  const selectedTrack = selectedIndex >= 0 ? project.tracks[selectedIndex] : null;
  const selectedSpan = selectedIndex >= 0 ? spans[selectedIndex] : null;

  const transIndex = project.tracks.findIndex((t) => t.id === selectedTransitionId);
  const transTrack = transIndex > 0 ? project.tracks[transIndex] : null;

  const selectClipOnTimeline = (id: string, index: number) => {
    setSelectedTransitionId(null);
    setPasteTargetId(null);
    setSelectedTrackId(id);
    const sp = spans[index];
    if (sp) seek(sp.start + Math.min(0.25, sp.dur * 0.2));
  };

  const selectTransitionOnTimeline = (trackId: string, index: number) => {
    setSelectedTrackId(null);
    setPasteTargetId(null);
    setSelectedTransitionId(selectedTransitionId === trackId ? null : trackId);
    const sp = spans[index];
    if (sp) seek(Math.max(0, sp.start + 0.08));
  };

  const splitSelectedClip = () => {
    if (!selectedSpan) {
      splitAtPlayhead();
      return;
    }
    const insideSelected = playhead > selectedSpan.start + 0.15 && playhead < selectedSpan.end - 0.15;
    if (!insideSelected) {
      if (selectedSpan.dur < 0.35) {
        notify('Clip is too short to split cleanly', true);
        return;
      }
      seek(selectedSpan.start + selectedSpan.dur * 0.5);
    }
    splitAtPlayhead();
  };

  const addOverlay = () => {
    const id = 'o_' + Math.random().toString(36).slice(2, 6);
    const spot = findCalmOverlaySpot(project, playhead);
    updateProject((d) => {
      d.overlays.push({
        id,
        kind: 'pill',
        text: '@ROYALCUT',
        x: spot.x,
        y: spot.y,
        start: 0,
        end: 999,
        size: 20,
        color: spot.color,
        bg: spot.bg,
      });
    });
    setSelectedOverlayId(id);
    setActiveModal('overlay');
    notify('Placed badge in calm open spot');
  };

  const runQuickAi = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = quickPrompt.trim();
    if (!t || aiBusy) return;
    setQuickPrompt('');
    setAiSubTab('chat');
    setActiveTab('ai');
    await sendAiPrompt(t);
  };

  const submitInlinePaste = (trackId: string) => {
    if (!pasteText.trim()) return;
    const ok = applyPastedSnippetToTrack(trackId, pasteText);
    if (ok) {
      setPasteText('');
      setPasteTargetId(null);
    }
  };

  const isClipPinned = (trackId: string) => aiRefs.some((r) => r.trackId === trackId && (r.kind === 'clip' || r.kind === 'image'));
  const isCutPinned = (trackId: string) => aiRefs.some((r) => r.trackId === trackId && r.kind === 'transition');

  const durTotal = Math.max(0.2, totalDuration);
  const playPct = Math.max(0, Math.min(100, (playhead / durTotal) * 100));
  const timelineMinPx = Math.max(320, Math.round(durTotal * 42));

  const seekFromLaneClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    seek(pct * durTotal);
  };

  const rulerMarks = [0, 0.25, 0.5, 0.75, 1].map((p) => ({
    pct: p * 100,
    label: formatTC(p * durTotal),
  }));

  const voiceName = project.audio.voice ? assetMetaMap.get(project.audio.voice.asset)?.name || 'Voiceover' : null;
  const bgmName = project.audio.bgm ? assetMetaMap.get(project.audio.bgm.asset)?.name || 'Music' : null;
  const audioLabel = [voiceName, bgmName].filter(Boolean).join(' + ');

  return (
    <div className="flex flex-col gap-2 pb-3">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,video/*,audio/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) handleUploadedFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Contextual Transition Seam Strip */}
      {transTrack && !inspectorOpen && (
        <div className="flex flex-col gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-900/95 text-white px-2.5 py-2 shadow-md">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            <span className="text-[11px] font-semibold text-amber-400 whitespace-nowrap mr-1 shrink-0">
              Cut {transIndex}→{transIndex + 1}
            </span>
            {QUICK_TRANSITIONS.map((tr) => {
              const on = (transTrack.transition?.type || 'cut') === tr.id;
              return (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() =>
                    updateProject((d) => {
                      const target = d.tracks.find((x) => x.id === transTrack.id);
                      if (target) target.transition = { type: tr.id, sec: tr.id === 'cut' ? 0 : target.transition?.sec || 0.3 };
                    })
                  }
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                    on ? 'bg-amber-400 text-zinc-950 font-semibold' : 'bg-white/10 hover:bg-white/15 text-zinc-200'
                  }`}
                >
                  {tr.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                setPasteTargetId((p) => (p === transTrack.id ? null : transTrack.id));
                setPasteText('');
              }}
              className={`h-7 px-2 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                pasteTargetId === transTrack.id ? 'bg-blue-600 text-white' : 'bg-white/10 hover:bg-white/15 text-zinc-200'
              }`}
            >
              <ClipboardPaste className="w-3 h-3" />
              <span>Paste</span>
            </button>

            <button
              type="button"
              onClick={() =>
                toggleAiRef({
                  kind: 'transition',
                  trackId: transTrack.id,
                  clipIndex: transIndex,
                  label: `@Cut ${transIndex}→${transIndex + 1}`,
                  detail: `${transTrack.transition?.type || 'cut'} (${transTrack.transition?.sec || 0}s)`,
                })
              }
              className={`h-7 px-2 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                isCutPinned(transTrack.id) ? 'bg-blue-600 text-white' : 'bg-white/10 hover:bg-white/15 text-zinc-200'
              }`}
            >
              <AtSign className="w-3 h-3" />
              <span>{isCutPinned(transTrack.id) ? 'Pinned' : 'Ref AI'}</span>
            </button>

            <button
              type="button"
              onClick={() => openClipInspector(transTrack.id, 'motion')}
              className="h-7 px-2 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-medium whitespace-nowrap shrink-0"
            >
              More
            </button>

            <button
              type="button"
              onClick={() => setSelectedTransitionId(null)}
              aria-label="Close transition bar"
              className="ml-auto w-7 h-7 rounded-lg hover:bg-white/10 flex items-center justify-center shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {pasteTargetId === transTrack.id && (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && submitInlinePaste(transTrack.id)}
                placeholder='Paste transition ("fade 0.35", {"type":"zoom","sec":0.3}) or FX code…'
                className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-zinc-800 text-xs text-white placeholder:text-zinc-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => submitInlinePaste(transTrack.id)}
                className="h-8 px-3 rounded-lg bg-amber-400 text-zinc-950 text-xs font-semibold shrink-0"
              >
                Apply
              </button>
            </div>
          )}
        </div>
      )}

      {/* Contextual Clip / Picture Strip when a clip is selected on the timeline */}
      {selectedTrack && !inspectorOpen && (
        <div className="flex flex-col gap-1.5">
          <div
            className="rounded-xl bg-amber-400 text-zinc-950 px-1.5 py-1 flex items-center gap-1 overflow-x-auto no-scrollbar shadow-sm"
            role="toolbar"
            aria-label="Selected clip actions"
          >
            <button
              type="button"
              onClick={() => openClipInspector(selectedTrack.id, 'basics')}
              data-help-title="Edit Clip Details"
              data-help-desc="Opens color filters, brightness, speed, framing, motion, and visual effects for this clip."
              className="h-8 px-2.5 rounded-lg bg-zinc-950 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>

            <button
              type="button"
              onClick={() =>
                toggleAiRef({
                  kind: selectedTrack.type === 'image' ? 'image' : 'clip',
                  trackId: selectedTrack.id,
                  clipIndex: selectedIndex,
                  label: `@${selectedTrack.type === 'image' ? 'Image' : 'Clip'} ${selectedIndex + 1}`,
                  detail: selectedTrack.label,
                  timeStart: selectedSpan?.start,
                  timeEnd: selectedSpan?.end,
                })
              }
              data-help-title="Pin Clip Reference for AI"
              data-help-desc="Pins this clip or picture to your AI chat queue so you can stack multiple places to edit."
              className={`h-8 px-2 rounded-lg text-[11px] font-semibold inline-flex flex-col items-center justify-center leading-none gap-0.5 whitespace-nowrap shrink-0 transition-colors ${
                isClipPinned(selectedTrack.id) ? 'bg-blue-600 text-white' : 'hover:bg-zinc-950/10'
              }`}
            >
              <AtSign className="w-3.5 h-3.5" />
              <span className="text-[9px]">{isClipPinned(selectedTrack.id) ? 'Pinned' : 'Ref AI'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPasteTargetId((p) => (p === selectedTrack.id ? null : selectedTrack.id));
                setPasteText('');
              }}
              data-help-title="Paste Motion, Color, or FX Code"
              data-help-desc="Paste JSON or preset code directly onto this clip."
              className={`h-8 px-2 rounded-lg text-[11px] font-semibold inline-flex flex-col items-center justify-center leading-none gap-0.5 whitespace-nowrap shrink-0 ${
                pasteTargetId === selectedTrack.id ? 'bg-zinc-950 text-white' : 'hover:bg-zinc-950/10'
              }`}
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span className="text-[9px]">Paste</span>
            </button>

            <button
              type="button"
              onClick={splitSelectedClip}
              data-help-title="Split Clip"
              data-help-desc="Cuts the selected clip into two pieces so you can trim or rearrange them."
              className="h-8 px-2 rounded-lg hover:bg-zinc-950/10 text-[11px] font-semibold inline-flex flex-col items-center justify-center leading-none gap-0.5 whitespace-nowrap shrink-0"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span className="text-[9px]">Split</span>
            </button>

            <button
              type="button"
              disabled={selectedIndex <= 0}
              onClick={() => moveTrack(selectedIndex, -1)}
              className="h-8 px-2 rounded-lg hover:bg-zinc-950/10 disabled:opacity-35 text-[11px] font-semibold inline-flex flex-col items-center justify-center leading-none gap-0.5 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="text-[9px]">Earlier</span>
            </button>

            <button
              type="button"
              disabled={selectedIndex >= project.tracks.length - 1}
              onClick={() => moveTrack(selectedIndex, 1)}
              className="h-8 px-2 rounded-lg hover:bg-zinc-950/10 disabled:opacity-35 text-[11px] font-semibold inline-flex flex-col items-center justify-center leading-none gap-0.5 whitespace-nowrap shrink-0"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span className="text-[9px]">Later</span>
            </button>

            <button
              type="button"
              onClick={() => duplicateTrack(selectedTrack.id)}
              className="h-8 px-2 rounded-lg hover:bg-zinc-950/10 text-[11px] font-semibold inline-flex flex-col items-center justify-center leading-none gap-0.5 whitespace-nowrap shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              <span className="text-[9px]">Copy</span>
            </button>

            <button
              type="button"
              onClick={() => deleteTrack(selectedTrack.id)}
              className="h-8 px-2 rounded-lg hover:bg-red-600/15 text-red-900 text-[11px] font-semibold inline-flex flex-col items-center justify-center leading-none gap-0.5 whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="text-[9px]">Delete</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedTrackId(null)}
              aria-label="Deselect clip"
              className="ml-auto w-7 h-7 rounded-lg hover:bg-zinc-950/15 flex items-center justify-center shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {pasteTargetId === selectedTrack.id && (
            <div className="flex items-center gap-1.5 px-1">
              <input
                type="text"
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && submitInlinePaste(selectedTrack.id)}
                placeholder='Paste motion ("zoomIn"), look ("cinema"), transition JSON, or Canvas2D FX…'
                className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => submitInlinePaste(selectedTrack.id)}
                className="h-8 px-3 rounded-lg bg-blue-600 text-white text-xs font-semibold shrink-0"
              >
                Apply
              </button>
            </div>
          )}
        </div>
      )}

      {/* Multi-Track Timeline OR Compact Vertical List (Clean, minimal borders) */}
      {project.tracks.length === 0 ? (
        <div className="rounded-xl bg-zinc-100/70 dark:bg-zinc-900/50 p-4 text-center">
          <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">No clips yet</p>
          <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
            Tap Add Media below, add a Title Slide, or load a starter template.
          </p>
          <button
            type="button"
            onClick={() => setActiveModal('templates')}
            className="mt-2.5 inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-xl bg-white dark:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-200"
          >
            Browse Starter Templates
          </button>
        </div>
      ) : viewMode === 'tracks' ? (
        <div className="rounded-xl bg-zinc-100/80 dark:bg-zinc-900/65 overflow-hidden">
          <div className="flex">
            {/* Fixed Track Lane Labels */}
            <div className="w-7 shrink-0 bg-zinc-200/60 dark:bg-zinc-950/60 flex flex-col select-none divide-y divide-zinc-200/70 dark:divide-zinc-800/60">
              <div className="h-5" />
              <div className="h-11 flex items-center justify-center font-mono-tabular text-[10px] font-semibold text-zinc-500">
                V1
              </div>
              <div className="h-7 flex items-center justify-center font-mono-tabular text-[10px] font-semibold text-zinc-500">
                T1
              </div>
              {project.overlays.length > 0 && (
                <div className="h-6 flex items-center justify-center font-mono-tabular text-[10px] font-semibold text-zinc-500">
                  O1
                </div>
              )}
              <div className="h-6 flex items-center justify-center font-mono-tabular text-[10px] font-semibold text-zinc-500">
                A1
              </div>
            </div>

            {/* Horizontally Scrollable Shared Multi-Lane Grid */}
            <div ref={trackScrollRef} className="flex-1 min-w-0 overflow-x-auto no-scrollbar">
              <div className="relative w-full divide-y divide-zinc-200/60 dark:divide-zinc-800/50" style={{ minWidth: `${timelineMinPx}px` }}>
                {/* Playhead Needle */}
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-20 w-[2px] bg-red-500 dark:bg-white shadow-[0_0_6px_rgba(0,0,0,0.6)]"
                  style={{ left: `${playPct}%` }}
                >
                  <span className="absolute -top-0.5 -left-[4px] w-2.5 h-2.5 rounded-full bg-red-500 dark:bg-white ring-2 ring-zinc-950/60" />
                </div>

                {/* Time Ruler */}
                <div
                  onClick={seekFromLaneClick}
                  data-help-title="Timeline Ruler"
                  data-help-desc="Tap anywhere along the time bar to jump straight to that moment."
                  className="relative h-5 cursor-pointer select-none"
                >
                  {rulerMarks.map((mk, idx) => (
                    <span
                      key={idx}
                      style={{
                        left: `${mk.pct}%`,
                        transform:
                          idx === 0
                            ? 'translateX(4px)'
                            : idx === rulerMarks.length - 1
                            ? 'translateX(calc(-100% - 4px))'
                            : 'translateX(-50%)',
                      }}
                      className="absolute top-0.5 font-mono-tabular text-[9px] text-zinc-400 dark:text-zinc-500 whitespace-nowrap"
                    >
                      {mk.label}
                    </span>
                  ))}
                </div>

                {/* V1 Lane: Clips + Interactive Transition Seam Nodes */}
                <div className="relative h-11 p-1 flex items-center gap-0.5">
                  {spans.map((sp, i) => {
                    const tr = sp.track;
                    const meta = tr.asset ? assetMetaMap.get(tr.asset) : undefined;
                    const isSelected = tr.id === selectedTrackId;
                    const isPlayingHere = i === playingTrackIndex;
                    const hasTrans = tr.transition && tr.transition.type !== 'cut';
                    const isTransSelected = selectedTransitionId === tr.id;

                    return (
                      <React.Fragment key={tr.id}>
                        {i > 0 && (
                          <button
                            type="button"
                            onClick={() => selectTransitionOnTimeline(tr.id, i)}
                            title={`Edit transition into Clip ${i + 1} (${tr.transition?.type || 'cut'})`}
                            aria-label={`Edit transition into Clip ${i + 1}`}
                            data-help-title={`Transition Seam ${i}→${i + 1}`}
                            data-help-desc="Tap to pick a transition, paste transition/FX code, or pin this cut to AI."
                            className={`z-10 w-5 h-7 -mx-1 rounded-md flex items-center justify-center shrink-0 transition-transform ${
                              isTransSelected
                                ? 'bg-amber-400 text-zinc-950 scale-110 shadow'
                                : hasTrans
                                ? 'bg-blue-600 text-white'
                                : 'bg-zinc-300/90 dark:bg-zinc-700/90 text-zinc-700 dark:text-zinc-200 hover:bg-amber-400 hover:text-zinc-950'
                            }`}
                          >
                            <span className="text-[9px] font-bold leading-none">
                              {tr.transition?.type === 'fade'
                                ? 'F'
                                : tr.transition?.type === 'zoom'
                                ? 'Z'
                                : tr.transition?.type === 'flash'
                                ? '✦'
                                : tr.transition?.type === 'slideLeft'
                                ? '›'
                                : tr.transition?.type === 'wipeUp'
                                ? '▲'
                                : '│'}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => selectClipOnTimeline(tr.id, i)}
                          onDoubleClick={() => openClipInspector(tr.id, 'basics')}
                          style={{ flex: Math.max(0.25, sp.dur) }}
                          data-help-title={`Clip ${i + 1}: ${tr.label || 'Clip'}`}
                          data-help-desc="Tap once to select, paste code, or pin to AI; double-tap for full inspector."
                          className={`relative h-full min-w-[54px] rounded-lg overflow-hidden text-left transition-all ${
                            isSelected
                              ? 'ring-2 ring-amber-400'
                              : isPlayingHere
                              ? 'ring-1 ring-zinc-400'
                              : ''
                          }`}
                        >
                          {tr.type === 'card' ? (
                            <div
                              className="absolute inset-0 opacity-85"
                              style={{
                                background: `linear-gradient(135deg, ${tr.card?.bg1 || '#070B19'}, ${
                                  tr.card?.bg2 || '#1D4ED8'
                                })`,
                              }}
                            />
                          ) : meta?.thumbUrl ? (
                            <img
                              src={meta.thumbUrl}
                              alt={tr.label}
                              className="absolute inset-0 w-full h-full object-cover opacity-80"
                            />
                          ) : (
                            <div className="absolute inset-0 bg-zinc-800 flex items-center justify-center">
                              {tr.type === 'video' ? (
                                <Film className="w-3.5 h-3.5 text-zinc-400" />
                              ) : (
                                <ImageIcon className="w-3.5 h-3.5 text-zinc-400" />
                              )}
                            </div>
                          )}
                          <div className="relative z-10 h-full px-1.5 py-0.5 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex flex-col justify-between text-white">
                            <span className="text-[10px] font-semibold truncate leading-tight">
                              {String(i + 1).padStart(2, '0')}. {tr.label || 'Clip'}
                            </span>
                            <span className="font-mono-tabular text-[9px] text-white/80 leading-none">
                              {sp.dur.toFixed(1)}s
                            </span>
                          </div>
                        </button>
                      </React.Fragment>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Add clip at end"
                    aria-label="Add clip to timeline"
                    className="ml-0.5 w-8 h-full rounded-lg bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 flex items-center justify-center shrink-0 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                {/* T1 Lane: Timed Captions */}
                <div className="relative h-7 p-0.5">
                  {project.captions.items.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => setActiveTab('text')}
                      className="w-full h-full rounded bg-zinc-200/50 dark:bg-zinc-800/40 text-[10px] text-zinc-400 hover:text-zinc-200 flex items-center justify-center"
                    >
                      Tap to add captions
                    </button>
                  ) : (
                    project.captions.items.map((cap) => {
                      const s = Math.max(0, Math.min(durTotal, cap.start));
                      const e = Math.max(s + 0.1, Math.min(durTotal, cap.end));
                      const left = (s / durTotal) * 100;
                      const width = Math.max(6, ((e - s) / durTotal) * 100);
                      return (
                        <button
                          key={cap.id}
                          type="button"
                          onClick={() => {
                            seek(s + 0.05);
                            setActiveTab('text');
                          }}
                          style={{ left: `${left}%`, width: `${Math.min(100 - left, width)}%` }}
                          className="absolute top-0.5 bottom-0.5 rounded bg-emerald-600/85 hover:bg-emerald-500 text-white px-1.5 text-[10px] font-medium truncate text-left"
                        >
                          {cap.text}
                        </button>
                      );
                    })
                  )}
                </div>

                {/* O1 Lane: Auto-Scanned Overlays */}
                {project.overlays.length > 0 && (
                  <div className="relative h-6 p-0.5 flex items-center gap-1">
                    {project.overlays.map((ov) => (
                      <button
                        key={ov.id}
                        type="button"
                        onClick={() => {
                          setSelectedOverlayId(ov.id);
                          setActiveModal('overlay');
                        }}
                        className="h-full max-w-[160px] rounded bg-blue-600/85 hover:bg-blue-500 text-white px-2 text-[10px] font-semibold truncate shrink-0"
                      >
                        {ov.text || 'Badge'}
                      </button>
                    ))}
                  </div>
                )}

                {/* A1 Lane: Voice & Music */}
                <div className="relative h-6 p-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('text')}
                    className={`w-full h-full rounded px-2 flex items-center justify-between text-[10px] transition-colors ${
                      audioLabel
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 font-medium'
                        : 'bg-zinc-200/40 dark:bg-zinc-800/35 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span className="truncate">{audioLabel || 'Tap to add voiceover or music'}</span>
                    {project.audio.bgm && (
                      <span className="font-mono-tabular text-[9px] opacity-80 shrink-0 ml-2">
                        Soften {project.audio.bgm.duck !== false ? 'ON' : 'OFF'}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80 rounded-xl bg-zinc-50 dark:bg-zinc-900/50 overflow-hidden">
          {project.tracks.map((tr, i) => {
            const meta = tr.asset ? assetMetaMap.get(tr.asset) : undefined;
            const dur = getTrackDuration(tr).toFixed(1);
            const isSelected = tr.id === selectedTrackId;
            const isPlayingHere = i === playingTrackIndex;
            const metaParts = [
              `${dur}s`,
              tr.type === 'video' ? `${(tr.in || 0).toFixed(1)}–${(tr.out || 1).toFixed(1)}s` : null,
              tr.look !== 'none' ? tr.look : null,
              ...(tr.fx || []).map((f) => f.id),
            ].filter(Boolean);

            return (
              <div
                key={tr.id}
                onClick={() => selectClipOnTimeline(tr.id, i)}
                role="button"
                tabIndex={0}
                className={`flex items-center gap-2.5 p-2 cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-amber-50/70 dark:bg-amber-950/25'
                    : isPlayingHere
                    ? 'bg-zinc-100 dark:bg-zinc-800/40'
                    : 'hover:bg-zinc-100/70 dark:hover:bg-zinc-800/30'
                }`}
              >
                <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-zinc-950 shrink-0 flex items-center justify-center">
                  {tr.type === 'card' ? (
                    <div
                      className="w-full h-full flex items-center justify-center p-1 text-center text-[8px] font-bold text-white leading-tight"
                      style={{
                        background: `linear-gradient(135deg, ${tr.card?.bg1 || '#070B19'}, ${
                          tr.card?.bg2 || '#1D4ED8'
                        })`,
                      }}
                    >
                      {(tr.card?.headline || 'CARD').slice(0, 14)}
                    </div>
                  ) : meta?.thumbUrl ? (
                    <img src={meta.thumbUrl} alt={tr.label} className="w-full h-full object-cover" />
                  ) : (
                    <Film className="w-4 h-4 text-zinc-500" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {String(i + 1).padStart(2, '0')}. {tr.label || 'Clip'}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate font-mono-tabular">
                    {metaParts.join(' · ')}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => openClipInspector(tr.id, 'basics')}
                    className="h-7 px-2 rounded-lg bg-blue-600 text-white text-[11px] font-semibold"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={i === 0}
                    onClick={() => moveTrack(i, -1)}
                    aria-label={`Move clip ${i + 1} up`}
                    className="w-7 h-7 rounded-lg bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 disabled:opacity-30 flex items-center justify-center"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={i === project.tracks.length - 1}
                    onClick={() => moveTrack(i, 1)}
                    aria-label={`Move clip ${i + 1} down`}
                    className="w-7 h-7 rounded-lg bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 disabled:opacity-30 flex items-center justify-center"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Stacked AI References (if any pinned from clips/images/cuts) */}
      {aiRefs.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-[11px]">
          <span className="text-zinc-400 shrink-0">Refs:</span>
          {aiRefs.map((ref) => (
            <span
              key={ref.id}
              className="inline-flex items-center gap-1 h-6 pl-2 pr-1 rounded-md bg-blue-600/15 text-blue-600 dark:text-blue-400 font-medium whitespace-nowrap shrink-0"
            >
              <span>{ref.label}</span>
              <button
                type="button"
                onClick={() => removeAiRef(ref.id)}
                aria-label={`Remove ${ref.label}`}
                className="w-4 h-4 rounded hover:bg-blue-600/20 flex items-center justify-center"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={clearAiRefs}
            className="text-[10px] text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 whitespace-nowrap shrink-0 ml-1"
          >
            Clear
          </button>
        </div>
      )}

      {/* Inline Quick AI Prompt Bar + Skills.md Shortcut */}
      <form onSubmit={runQuickAi} className="flex items-center gap-1.5">
        <div className="flex-1 min-w-0 flex items-center gap-1.5 h-9 px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus-within:ring-1 focus-within:ring-blue-500">
          <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <input
            type="text"
            value={quickPrompt}
            onChange={(e) => setQuickPrompt(e.target.value)}
            placeholder={
              aiRefs.length
                ? `Ask AI about ${aiRefs.map((r) => r.label).join(' + ')}…`
                : 'Ask AI to edit (e.g. warm look, smooth fade)…'
            }
            data-help-title="Quick AI Command"
            data-help-desc="Type what you want changed in plain English (plus any pinned @References) and tap Run."
            className="flex-1 min-w-0 bg-transparent text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setAiSubTab('skills');
            setActiveTab('ai');
          }}
          data-help-title="Edit Skills.md System Prompts"
          data-help-desc="Opens the live skills.md system instructions panel so you can customize how AI edits your videos."
          className="h-9 px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-blue-500 inline-flex items-center gap-1 shrink-0"
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Skills</span>
        </button>
        <button
          type="submit"
          disabled={aiBusy || !quickPrompt.trim()}
          className="h-9 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 text-xs font-bold shrink-0 transition-colors"
        >
          Run
        </button>
      </form>

      {/* Single Horizontal Scrollable Tool Strip (Clean unboxed surfaces) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span>Add Media</span>
        </button>

        <button
          type="button"
          onClick={addBlankCard}
          className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs font-medium whitespace-nowrap shrink-0"
        >
          <Type className="w-3.5 h-3.5 text-blue-500 shrink-0" />
          <span>Title Slide</span>
        </button>

        <button
          type="button"
          onClick={splitAtPlayhead}
          className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
        >
          <Scissors className="w-3.5 h-3.5" />
          <span>Cut Here</span>
        </button>

        <button
          type="button"
          onClick={addOverlay}
          className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
        >
          <Layers className="w-3.5 h-3.5 text-blue-500" />
          <span>+ Badge</span>
        </button>

        <button
          type="button"
          onClick={() => scanAllMedia(false)}
          className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Scan Space</span>
        </button>

        <button
          type="button"
          disabled={aiBusy}
          onClick={runVisionDescribe}
          className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium text-zinc-800 dark:text-zinc-200 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Wand2 className="w-3.5 h-3.5" />
          <span>{aiBusy ? 'Scanning…' : 'AI Describe'}</span>
        </button>

        <button
          type="button"
          onClick={autoPlaceCaptionsY}
          className="min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
        >
          Auto Text Spot
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('pool')}
          className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
        >
          <FolderOpen className="w-3.5 h-3.5 text-zinc-500" />
          <span>Library ({assets.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            updateProject((d) => {
              d.meta.fill = true;
              d.tracks.forEach((t) => {
                t.fit = 'cover';
              });
            });
            notify('All clips set to fill screen');
          }}
          className="min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-300 whitespace-nowrap shrink-0"
        >
          Fill Screen
        </button>

        <button
          type="button"
          onClick={() => {
            updateProject((d) => {
              d.meta.fill = true;
              d.tracks.forEach((t) => {
                t.fit = 'contain-blur';
              });
            });
            notify('Added blurred background behind clips');
          }}
          className="min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-300 whitespace-nowrap shrink-0"
        >
          Blur Sides
        </button>

        <button
          type="button"
          onClick={() => {
            updateProject((d) => {
              d.tracks.forEach((t, i) => {
                if (i > 0) t.transition = { type: 'fade', sec: 0.25 };
              });
            });
            notify('Added smooth fades between all clips');
          }}
          className="min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-300 whitespace-nowrap shrink-0"
        >
          Fade Cuts
        </button>

        <button
          type="button"
          onClick={() => setViewMode((v) => (v === 'tracks' ? 'list' : 'tracks'))}
          className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-300 whitespace-nowrap shrink-0"
        >
          <List className="w-3.5 h-3.5" />
          <span>{viewMode === 'tracks' ? 'List' : 'Tracks'}</span>
        </button>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="min-h-[34px] px-2.5 rounded-xl bg-red-500/10 text-xs font-medium text-red-600 dark:text-red-400 whitespace-nowrap shrink-0"
          >
            Clear
          </button>
        ) : (
          <div className="inline-flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                replaceProject(emptyProject());
                setSelectedTrackId(null);
                setSelectedTransitionId(null);
                setInspectorOpen(false);
                seek(0);
                setConfirmReset(false);
                notify('Started blank project');
              }}
              className="min-h-[34px] px-2.5 rounded-xl bg-red-600 text-white text-xs font-semibold whitespace-nowrap"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="min-h-[34px] px-2 rounded-xl bg-zinc-200 dark:bg-zinc-800 text-xs font-medium whitespace-nowrap"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Automatic Spatial & White-Space Scan Status Strip (single flat line, zero boxes) */}
      {(layoutReport.whiteSpaceZones.length > 0 || layoutReport.warnings.length > 0 || project.tracks.length > 0) && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar text-[11px] text-zinc-500 dark:text-zinc-400 px-0.5">
          {layoutReport.warnings.length > 0 ? (
            <span className="text-amber-600 dark:text-amber-400 font-medium whitespace-nowrap">
              ⚠ {layoutReport.warnings[0]}
            </span>
          ) : (
            <span className="whitespace-nowrap">
              Auto-scan · Safe text: <strong className="font-medium text-zinc-700 dark:text-zinc-300">{layoutReport.cleanSpots.join(', ')}</strong>
              {layoutReport.whiteSpaceZones.length > 0 && (
                <> · White space: <strong className="font-medium text-zinc-700 dark:text-zinc-300">{layoutReport.whiteSpaceZones.slice(0, 2).join(', ')}</strong></>
              )}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
