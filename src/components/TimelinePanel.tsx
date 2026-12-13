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
  Film,
  Image as ImageIcon,
  Layers,
  List,
  Music,
  Plus,
  Scissors,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Volume2,
  X,
} from 'lucide-react';
import { TransitionType } from '../types/studio';
import { emptyProject, getTrackDuration } from '../engine/renderer';
import { useStudio } from '../hooks/useStudioStore';
import { buildRulerMarks } from '../engine/timecode';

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
    openEditorPanel,
    openPicker,
    setAiSubTab,
    updateProject,
    previewScene,
    replaceProject,
    handleUploadedFiles,
    addBlankCard,
    splitAtPlayhead,
    duplicateTrack,
    deleteTrack,
    moveTrack,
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
    setSelectedTrackId(selectedTrackId === id ? null : id);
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

  const runQuickAi = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = quickPrompt.trim();
    if (!t || aiBusy) return;
    setQuickPrompt('');
    setAiSubTab('chat');
    openEditorPanel('ai');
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
  const timelineMinPx = Math.max(300, Math.round(durTotal * 46));

  const scrubbingRef = useRef(false);

  const seekFromClientX = (clientX: number, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    seek(pct * durTotal);
  };

  const onRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    scrubbingRef.current = true;
    seekFromClientX(e.clientX, e.currentTarget);
  };

  const onRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (scrubbingRef.current) seekFromClientX(e.clientX, e.currentTarget);
  };

  const onRulerPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    scrubbingRef.current = false;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  const rulerMarks = buildRulerMarks(durTotal);

  const voiceName = project.audio.voice ? assetMetaMap.get(project.audio.voice.asset)?.name || 'Voiceover' : null;
  const bgmName = project.audio.bgm ? assetMetaMap.get(project.audio.bgm.asset)?.name || 'Music' : null;
  const audioLabel = [voiceName, bgmName].filter(Boolean).join(' + ');

  return (
    <div className="flex flex-col gap-2 pb-2 min-h-full">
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
                  onClick={() => {
                    const sec = tr.id === 'cut' ? 0 : transTrack.transition?.sec || 0.3;
                    updateProject((d) => {
                      const target = d.tracks.find((x) => x.id === transTrack.id);
                      if (target) target.transition = { type: tr.id, sec };
                    });
                    const cut = spans[transIndex]?.start ?? 0;
                    previewScene(Math.max(0, cut - 0.3), cut + Math.max(0.2, sec) + 0.3);
                  }}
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

      {/* Contextual Clip / Picture Floating Action Bar (Reference-inspired Yellow Pill Toolbar) */}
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
              <span className="text-[9px]">Duplicate</span>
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

      {/* Multi-Track Interactive Timeline Lanes (Reference Style: Music, Subtitle, Sticker/Overlay, Video Clips + Inline +) */}
      {viewMode === 'tracks' ? (
        <div className="rounded-xl bg-zinc-100/75 dark:bg-zinc-900/55 overflow-hidden">
          <div className="flex">
            {/* Left Lane Icon Controls */}
            <div className="w-10 shrink-0 bg-zinc-200/50 dark:bg-zinc-950/60 flex flex-col select-none">
              <div className="h-5" />
              <button
                type="button"
                onClick={() => openEditorPanel('audio')}
                title="Music & Voiceover"
                aria-label="Add music or voiceover"
                className="h-8 flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors"
              >
                <Music className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => openEditorPanel('text')}
                title="Subtitles & Text"
                aria-label="Add subtitle"
                className="h-8 flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors"
              >
                <Type className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => openEditorPanel('overlay')}
                title="Stickers & Overlays"
                aria-label="Add sticker or overlay"
                className="h-8 flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors"
              >
                <Layers className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => openPicker('append')}
                title="Add Video or Photos"
                aria-label="Add clips"
                className="h-12 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-blue-500 transition-colors"
              >
                <Film className="w-4 h-4" />
              </button>
              {audioLabel && (
                <div className="h-5 flex items-center justify-center text-zinc-400">
                  <Volume2 className="w-3.5 h-3.5" />
                </div>
              )}
            </div>

            {/* Horizontally Scrollable Multi-Lane Timeline Grid */}
            <div ref={trackScrollRef} className="flex-1 min-w-0 overflow-x-auto no-scrollbar">
              <div className="relative w-full" style={{ minWidth: `${timelineMinPx}px` }}>
                {/* Playhead Needle */}
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-20 w-[2px] bg-red-500 dark:bg-white shadow-[0_0_6px_rgba(0,0,0,0.6)]"
                  style={{ left: `${playPct}%` }}
                >
                  <span className="absolute -top-0.5 -left-[4px] w-2.5 h-2.5 rounded-full bg-red-500 dark:bg-white" />
                </div>

                {/* Time Ruler */}
                <div
                  onPointerDown={onRulerPointerDown}
                  onPointerMove={onRulerPointerMove}
                  onPointerUp={onRulerPointerEnd}
                  onPointerCancel={onRulerPointerEnd}
                  data-help-title="Timeline Ruler"
                  data-help-desc="Drag along the time bar to scrub, or tap to jump to that moment."
                  className="relative h-5 cursor-ew-resize touch-none select-none"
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

                {/* A1 Music / Voiceover Lane (Tap to add music) */}
                <div className="relative h-8 py-0.5 px-1">
                  <button
                    type="button"
                    onClick={() => openEditorPanel('audio')}
                    className={`w-full h-full rounded-lg px-2.5 flex items-center justify-between text-[11px] transition-colors ${
                      audioLabel
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 font-medium'
                        : 'bg-zinc-200/60 dark:bg-zinc-800/55 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    <span className="truncate">{audioLabel || 'Tap to add music or voiceover'}</span>
                    {project.audio.bgm && (
                      <span className="font-mono-tabular text-[9px] opacity-80 shrink-0 ml-2">
                        Soften {project.audio.bgm.duck !== false ? 'ON' : 'OFF'}
                      </span>
                    )}
                  </button>
                </div>

                {/* T1 Subtitle Lane (Tap to add subtitle) */}
                <div className="relative h-8 py-0.5 px-1">
                  {project.captions.items.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => openEditorPanel('text')}
                      className="w-full h-full rounded-lg bg-zinc-200/60 dark:bg-zinc-800/55 text-[11px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 px-2.5 text-left"
                    >
                      Tap to add subtitle
                    </button>
                  ) : (
                    <div className="relative w-full h-full">
                      {project.captions.items.map((cap) => {
                        const s = Math.max(0, Math.min(durTotal, cap.start));
                        const e = Math.max(s + 0.1, Math.min(durTotal, cap.end));
                        const left = (s / durTotal) * 100;
                        const width = Math.max(8, ((e - s) / durTotal) * 100);
                        return (
                          <button
                            key={cap.id}
                            type="button"
                            onClick={() => {
                              seek(s + 0.05);
                              openEditorPanel('text');
                            }}
                            style={{ left: `${left}%`, width: `${Math.min(100 - left, width)}%` }}
                            className="absolute top-0 bottom-0 rounded-lg bg-emerald-600/85 hover:bg-emerald-500 text-white px-2 text-[10px] font-medium truncate text-left"
                          >
                            {cap.text}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* O1 Sticker / Overlay Lane (Always visible like reference: Tap to add sticker / Overlay) */}
                <div className="relative h-8 py-0.5 px-1 flex items-center gap-1">
                  {project.overlays.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => openEditorPanel('overlay')}
                      className="w-full h-full rounded-lg bg-zinc-200/60 dark:bg-zinc-800/55 text-[11px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 px-2.5 text-left"
                    >
                      Tap to add sticker / Overlay
                    </button>
                  ) : (
                    <>
                      {project.overlays.map((ov) => (
                        <button
                          key={ov.id}
                          type="button"
                          onClick={() => {
                            setSelectedOverlayId(ov.id);
                            setActiveModal('overlay');
                          }}
                          className="h-full max-w-[160px] rounded-lg bg-blue-600/85 hover:bg-blue-500 text-white px-2 text-[10px] font-semibold truncate shrink-0"
                        >
                          {ov.text || 'Overlay'}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => openEditorPanel('overlay')}
                        aria-label="Manage overlays"
                        className="h-full px-2 rounded-lg bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 text-[10px] font-semibold shrink-0"
                      >
                        +
                      </button>
                    </>
                  )}
                </div>

                {/* V1 Video & Image Clips Lane (Cover/Card + inline + Add buttons at start & end) */}
                <div className="relative h-12 p-1 flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openPicker('append')}
                    title="Add photos or videos"
                    aria-label="Select and add clips"
                    className="w-8 h-full rounded-lg bg-white dark:bg-zinc-100 hover:bg-zinc-200 text-zinc-900 flex items-center justify-center shrink-0 shadow-sm transition-colors"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                  </button>

                  {spans.length === 0 ? (
                    <div className="flex-1 h-full flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openPicker('append')}
                        className="flex-1 h-full rounded-lg bg-zinc-200/70 dark:bg-zinc-800/70 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 px-3 text-left truncate transition-colors"
                      >
                        Tap + to select photos or videos
                      </button>
                      <button
                        type="button"
                        onClick={addBlankCard}
                        className="h-full px-3 rounded-lg bg-zinc-200/70 dark:bg-zinc-800/70 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1 shrink-0"
                      >
                        <Type className="w-3.5 h-3.5 text-blue-500" />
                        <span>Title Card</span>
                      </button>
                    </div>
                  ) : (
                    <>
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
                                className="group relative z-20 h-full w-6 shrink-0 flex items-center justify-center"
                              >
                                <span
                                  aria-hidden="true"
                                  className={`absolute inset-y-0 left-1/2 -translate-x-1/2 w-[2px] rounded-full ${
                                    isTransSelected
                                      ? 'bg-amber-400/80'
                                      : hasTrans
                                      ? 'bg-blue-500/70'
                                      : 'bg-zinc-600/70'
                                  }`}
                                />
                                <span
                                  className={`relative h-6 w-6 rounded-full flex items-center justify-center shadow-md ring-2 transition-all ${
                                    isTransSelected
                                      ? 'bg-amber-400 text-zinc-950 ring-amber-200 scale-110'
                                      : hasTrans
                                      ? 'bg-blue-600 text-white ring-blue-400/40'
                                      : 'bg-zinc-700 text-zinc-100 ring-zinc-500/40 group-hover:bg-amber-400 group-hover:text-zinc-950 group-hover:ring-amber-200'
                                  }`}
                                >
                                  <span className="text-[10px] font-bold leading-none">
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
                                </span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => selectClipOnTimeline(tr.id, i)}
                              onDoubleClick={() => openClipInspector(tr.id, 'basics')}
                              style={{ flex: Math.max(0.25, sp.dur) }}
                              className={`relative h-full min-w-[58px] rounded-lg overflow-hidden text-left transition-all ${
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
                                  className="absolute inset-0 w-full h-full object-cover opacity-85"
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
                              <div className="relative z-10 h-full px-1.5 py-0.5 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex flex-col justify-between text-white">
                                <span className="text-[10px] font-semibold truncate leading-tight">
                                  {String(i + 1).padStart(2, '0')}. {tr.label || 'Clip'}
                                </span>
                                <span className="font-mono-tabular text-[9px] text-white/85 leading-none">
                                  {sp.dur.toFixed(1)}s
                                </span>
                              </div>
                            </button>
                          </React.Fragment>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() => openPicker('append')}
                        title="Add clip at end"
                        aria-label="Add clip at end"
                        className="w-8 h-full rounded-lg bg-white dark:bg-zinc-100 hover:bg-zinc-200 text-zinc-900 flex items-center justify-center shrink-0 shadow-sm transition-colors"
                      >
                        <Plus className="w-4 h-4 stroke-[2.5]" />
                      </button>
                    </>
                  )}
                </div>

                {/* Audio Volume Bar Strip */}
                {audioLabel && (
                  <div className="h-5 px-1 py-0.5">
                    <button
                      type="button"
                      onClick={() => openEditorPanel('audio')}
                      className="w-full h-full rounded bg-amber-500/20 text-[9px] font-mono-tabular text-amber-700 dark:text-amber-300 px-2 text-left truncate"
                    >
                      {audioLabel}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80 rounded-xl bg-zinc-50 dark:bg-zinc-900/50 overflow-hidden">
          {project.tracks.length === 0 ? (
            <div className="p-4 text-center text-xs text-zinc-500">No clips yet. Tap Add below to select photos or videos.</div>
          ) : (
            project.tracks.map((tr, i) => {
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
            })
          )}
        </div>
      )}

      {/* Stacked AI References (when pinned from clips/images/cuts) */}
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

      {/* Compact Quick AI Prompt Row + Skills Shortcut + View Mode Toggle */}
      <form onSubmit={runQuickAi} className="flex items-center gap-1.5 mt-auto">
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
            className="flex-1 min-w-0 bg-transparent text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setAiSubTab('skills');
            openEditorPanel('ai');
          }}
          title="Edit Skills.md system prompts"
          className="h-9 px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-blue-500 inline-flex items-center gap-1 shrink-0"
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Skills</span>
        </button>
        <button
          type="submit"
          disabled={aiBusy || !quickPrompt.trim()}
          className="h-9 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 text-xs font-bold shrink-0 transition-colors"
        >
          Run
        </button>
      </form>

      {/* Auto-scan + View Toggle + Clear (Single subtle line) */}
      <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 px-0.5">
        <div className="flex-1 min-w-0 overflow-x-auto no-scrollbar whitespace-nowrap">
          {layoutReport.warnings.length > 0 ? (
            <span className="text-amber-600 dark:text-amber-400 font-medium">
              ⚠ {layoutReport.warnings[0]}
            </span>
          ) : project.tracks.length > 0 ? (
            <span>
              Auto-scan · Safe text: <strong className="font-medium text-zinc-700 dark:text-zinc-300">{layoutReport.cleanSpots.join(', ')}</strong>
            </span>
          ) : (
            <span>Tap + on track or use tools below</span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setViewMode((v) => (v === 'tracks' ? 'list' : 'tracks'))}
            className="inline-flex items-center gap-1 text-[11px] font-medium hover:text-zinc-900 dark:hover:text-zinc-200"
          >
            <List className="w-3 h-3" />
            <span>{viewMode === 'tracks' ? 'List' : 'Tracks'}</span>
          </button>

          {project.tracks.length > 0 &&
            (!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="text-[11px] font-medium text-zinc-400 hover:text-red-500"
              >
                Clear
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    replaceProject(emptyProject());
                    setSelectedTrackId(null);
                    setSelectedTransitionId(null);
                    setInspectorOpen(false);
                    seek(0);
                    setConfirmReset(false);
                    notify('Cleared timeline');
                  }}
                  className="text-red-500 font-semibold"
                >
                  Confirm
                </button>
                <button type="button" onClick={() => setConfirmReset(false)} className="text-zinc-400">
                  Cancel
                </button>
              </span>
            ))}
        </div>
      </div>
    </div>
  );
};
