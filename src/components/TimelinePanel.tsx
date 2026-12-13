import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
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
import { emptyProject, getTrackDuration } from '../engine/renderer';
import { formatTC, useStudio } from '../hooks/useStudioStore';

export const TimelinePanel: React.FC = () => {
  const {
    project,
    assets,
    assetMetaMap,
    selectedTrackId,
    inspectorOpen,
    playingTrackIndex,
    playhead,
    totalDuration,
    aiBusy,
    setSelectedTrackId,
    setInspectorOpen,
    openClipInspector,
    setSelectedOverlayId,
    setActiveModal,
    setActiveTab,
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

  const selectedIndex = project.tracks.findIndex((t) => t.id === selectedTrackId);
  const selectedTrack = selectedIndex >= 0 ? project.tracks[selectedIndex] : null;
  const selectedSpan = selectedIndex >= 0 ? spans[selectedIndex] : null;

  const selectClipOnTimeline = (id: string, index: number) => {
    setSelectedTrackId(id);
    const sp = spans[index];
    if (sp) seek(sp.start + Math.min(0.25, sp.dur * 0.2));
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
    updateProject((d) => {
      d.overlays.push({
        id,
        kind: 'pill',
        text: '@ROYALCUT',
        x: 0.5,
        y: 0.09,
        start: 0,
        end: 999,
        size: 20,
        color: '#FFFFFF',
        bg: '#1D4ED8',
      });
    });
    setSelectedOverlayId(id);
    setActiveModal('overlay');
  };

  const runQuickAi = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = quickPrompt.trim();
    if (!t || aiBusy) return;
    setQuickPrompt('');
    setActiveTab('ai');
    await sendAiPrompt(t);
  };

  const durTotal = Math.max(0.2, totalDuration);
  const playPct = Math.max(0, Math.min(100, (playhead / durTotal) * 100));
  const timelineMinPx = Math.max(320, Math.round(durTotal * 40));

  const seekFromLaneClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    seek(pct * durTotal);
  };

  const rulerMarks = [0, 0.25, 0.5, 0.75, 1].map((p) => ({
    pct: p * 100,
    label: formatTC(p * durTotal),
  }));

  const voiceName = project.audio.voice
    ? assetMetaMap.get(project.audio.voice.asset)?.name || 'Voiceover'
    : null;
  const bgmName = project.audio.bgm
    ? assetMetaMap.get(project.audio.bgm.asset)?.name || 'Music'
    : null;
  const audioLabel = [voiceName, bgmName].filter(Boolean).join(' + ');

  const notesEntries = Object.entries(project.notes || {});

  return (
    <div className="flex flex-col gap-2.5 pb-3">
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

      {/* FrontRow-Inspired Contextual Action Strip when a clip is selected on the timeline */}
      {selectedTrack && !inspectorOpen && (
        <div
          className="rounded-xl bg-amber-400 text-zinc-950 px-1.5 py-1 flex items-center gap-1 overflow-x-auto no-scrollbar shadow-md border border-amber-300"
          role="toolbar"
          aria-label="Selected clip actions"
        >
          <button
            type="button"
            onClick={() => openClipInspector(selectedTrack.id)}
            data-help-title="Edit Clip Details"
            data-help-desc="Opens color filters, brightness, speed, framing, motion, and visual effects for this clip."
            className="h-8 px-2.5 rounded-lg bg-zinc-950 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Edit</span>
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
            data-help-title="Move Earlier"
            data-help-desc="Shifts this clip earlier in the video sequence."
            className="h-8 px-2 rounded-lg hover:bg-zinc-950/10 disabled:opacity-35 text-[11px] font-semibold inline-flex flex-col items-center justify-center leading-none gap-0.5 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="text-[9px]">Earlier</span>
          </button>

          <button
            type="button"
            disabled={selectedIndex >= project.tracks.length - 1}
            onClick={() => moveTrack(selectedIndex, 1)}
            data-help-title="Move Later"
            data-help-desc="Shifts this clip later in the video sequence."
            className="h-8 px-2 rounded-lg hover:bg-zinc-950/10 disabled:opacity-35 text-[11px] font-semibold inline-flex flex-col items-center justify-center leading-none gap-0.5 whitespace-nowrap shrink-0"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span className="text-[9px]">Later</span>
          </button>

          <button
            type="button"
            onClick={() => duplicateTrack(selectedTrack.id)}
            data-help-title="Duplicate Clip"
            data-help-desc="Creates an exact copy of this clip right beside it."
            className="h-8 px-2 rounded-lg hover:bg-zinc-950/10 text-[11px] font-semibold inline-flex flex-col items-center justify-center leading-none gap-0.5 whitespace-nowrap shrink-0"
          >
            <Copy className="w-3.5 h-3.5" />
            <span className="text-[9px]">Copy</span>
          </button>

          <button
            type="button"
            onClick={() => deleteTrack(selectedTrack.id)}
            data-help-title="Delete Clip"
            data-help-desc="Removes this clip from your timeline (Undo brings it right back)."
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
      )}

      {/* Multi-Track Timeline OR Compact Vertical List */}
      {project.tracks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 p-4 text-center">
          <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">No clips yet</p>
          <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
            Tap Add Media below, add a Title Slide, or load a starter template.
          </p>
          <button
            type="button"
            onClick={() => setActiveModal('templates')}
            data-help-title="Starter Templates"
            data-help-desc="Loads a pre-built video layout with text and effects you can swap in seconds."
            className="mt-2.5 inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-200"
          >
            Browse Starter Templates
          </button>
        </div>
      ) : viewMode === 'tracks' ? (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-zinc-50/70 dark:bg-zinc-900/50 overflow-hidden">
          <div className="flex">
            {/* Fixed Track Lane Labels */}
            <div className="w-7 shrink-0 border-r border-zinc-200 dark:border-zinc-800/80 bg-zinc-100/80 dark:bg-zinc-950/70 flex flex-col select-none">
              <div className="h-5 border-b border-zinc-200/70 dark:border-zinc-800/60" />
              <div
                className="h-11 flex items-center justify-center font-mono-tabular text-[10px] font-semibold text-zinc-500 border-b border-zinc-200/60 dark:border-zinc-800/50"
                title="Video & photo clips"
              >
                V1
              </div>
              <div
                className="h-7 flex items-center justify-center font-mono-tabular text-[10px] font-semibold text-zinc-500 border-b border-zinc-200/60 dark:border-zinc-800/50"
                title="Text captions"
              >
                T1
              </div>
              {project.overlays.length > 0 && (
                <div
                  className="h-6 flex items-center justify-center font-mono-tabular text-[10px] font-semibold text-zinc-500 border-b border-zinc-200/60 dark:border-zinc-800/50"
                  title="On-screen badges & watermarks"
                >
                  O1
                </div>
              )}
              <div
                className="h-6 flex items-center justify-center font-mono-tabular text-[10px] font-semibold text-zinc-500"
                title="Voice & music"
              >
                A1
              </div>
            </div>

            {/* Horizontally Scrollable Shared Multi-Lane Grid */}
            <div
              ref={trackScrollRef}
              className="flex-1 min-w-0 overflow-x-auto no-scrollbar"
            >
              <div
                className="relative w-full"
                style={{ minWidth: `${timelineMinPx}px` }}
              >
                {/* High-Contrast Playhead Needle across all lanes */}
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
                  className="relative h-5 border-b border-zinc-200/70 dark:border-zinc-800/60 cursor-pointer select-none"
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

                {/* V1 Lane: Clips + Inline Quick-Add Button */}
                <div className="relative h-11 p-1 flex items-stretch gap-1 border-b border-zinc-200/60 dark:border-zinc-800/50">
                  {spans.map((sp, i) => {
                    const tr = sp.track;
                    const meta = tr.asset ? assetMetaMap.get(tr.asset) : undefined;
                    const isSelected = tr.id === selectedTrackId;
                    const isPlayingHere = i === playingTrackIndex;

                    return (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => selectClipOnTimeline(tr.id, i)}
                        onDoubleClick={() => openClipInspector(tr.id)}
                        style={{ flex: Math.max(0.25, sp.dur) }}
                        data-help-title={`Clip ${i + 1}: ${tr.label || 'Clip'}`}
                        data-help-desc="Tap once to select and show quick clip actions, or tap Edit / double-tap to customize colors, timing, and effects."
                        className={`relative h-full min-w-[56px] rounded-lg overflow-hidden text-left transition-all border ${
                          isSelected
                            ? 'border-amber-400 ring-2 ring-amber-400/80'
                            : isPlayingHere
                            ? 'border-zinc-400 dark:border-zinc-400'
                            : 'border-zinc-300/70 dark:border-zinc-700/70 hover:border-zinc-400'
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
                        {isSelected && (
                          <>
                            <span className="absolute inset-y-0 left-0 w-1 bg-amber-400 z-20" />
                            <span className="absolute inset-y-0 right-0 w-1 bg-amber-400 z-20" />
                          </>
                        )}
                        <div className="relative z-10 h-full px-1.5 py-0.5 bg-gradient-to-t from-black/75 via-black/30 to-black/15 flex flex-col justify-between text-white">
                          <span className="text-[10px] font-semibold truncate leading-tight">
                            {String(i + 1).padStart(2, '0')}. {tr.label || 'Clip'}
                          </span>
                          <span className="font-mono-tabular text-[9px] text-white/80 leading-none">
                            {sp.dur.toFixed(1)}s
                          </span>
                        </div>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Add clip at end"
                    aria-label="Add clip to timeline"
                    data-help-title="Add Clip Here"
                    data-help-desc="Adds a new photo or video clip directly onto the end of your timeline."
                    className="w-8 h-full rounded-lg bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 border border-dashed border-zinc-400/60 dark:border-zinc-600 text-zinc-700 dark:text-zinc-200 flex items-center justify-center shrink-0 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                {/* T1 Lane: Timed Captions */}
                <div className="relative h-7 p-0.5 border-b border-zinc-200/60 dark:border-zinc-800/50">
                  {project.captions.items.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => setActiveTab('text')}
                      data-help-title="Add Captions or Text"
                      data-help-desc="Opens the Text & Audio tab so you can write subtitles or add voice."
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
                          data-help-title={`Caption: ${cap.text}`}
                          data-help-desc="Tap to edit subtitle wording, style, color, or timing."
                          className="absolute top-0.5 bottom-0.5 rounded bg-emerald-600/85 hover:bg-emerald-500 text-white px-1.5 text-[10px] font-medium truncate text-left border border-emerald-400/30"
                        >
                          {cap.text}
                        </button>
                      );
                    })
                  )}
                </div>

                {/* O1 Lane: On-Screen Badges & Watermarks */}
                {project.overlays.length > 0 && (
                  <div className="relative h-6 p-0.5 flex items-center gap-1 border-b border-zinc-200/60 dark:border-zinc-800/50">
                    {project.overlays.map((ov) => (
                      <button
                        key={ov.id}
                        type="button"
                        onClick={() => {
                          setSelectedOverlayId(ov.id);
                          setActiveModal('overlay');
                        }}
                        data-help-title={`On-Screen Badge: ${ov.text}`}
                        data-help-desc="Tap to edit or remove this floating badge or watermark."
                        className="h-full max-w-[160px] rounded bg-blue-600/85 hover:bg-blue-500 text-white px-2 text-[10px] font-semibold truncate border border-blue-400/40 shrink-0"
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
                    data-help-title="Voice & Background Music"
                    data-help-desc="Tap to attach voiceover or background music and balance volumes."
                    className={`w-full h-full rounded px-2 flex items-center justify-between text-[10px] transition-colors ${
                      audioLabel
                        ? 'bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 font-medium'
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
        <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 overflow-hidden">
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
                    ? 'bg-zinc-50 dark:bg-zinc-800/40'
                    : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/30'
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
                    onClick={() => openClipInspector(tr.id)}
                    className="h-7 px-2 rounded-lg bg-blue-600 text-white text-[11px] font-semibold"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={i === 0}
                    onClick={() => moveTrack(i, -1)}
                    aria-label={`Move clip ${i + 1} up`}
                    className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 disabled:opacity-30 flex items-center justify-center"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={i === project.tracks.length - 1}
                    onClick={() => moveTrack(i, 1)}
                    aria-label={`Move clip ${i + 1} down`}
                    className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 disabled:opacity-30 flex items-center justify-center"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Inline Quick AI Prompt Bar */}
      <form onSubmit={runQuickAi} className="flex items-center gap-1.5">
        <div className="flex-1 min-w-0 flex items-center gap-1.5 h-9 px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus-within:border-blue-500">
          <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <input
            type="text"
            value={quickPrompt}
            onChange={(e) => setQuickPrompt(e.target.value)}
            placeholder="Ask AI to edit (e.g. warm look, faster cuts)…"
            data-help-title="Quick AI Command"
            data-help-desc="Type what you want changed in plain English and tap Run to watch AI edit and preview that clip."
            className="flex-1 min-w-0 bg-transparent text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={aiBusy || !quickPrompt.trim()}
          data-help-title="Run AI Edit"
          data-help-desc="Runs your quick AI edit right now and opens the chat clip preview."
          className="h-9 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 text-xs font-bold shrink-0 transition-colors"
        >
          Run
        </button>
      </form>

      {/* Single Horizontal Scrollable Tool Strip (All Clip, Badge & Helper Tools) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          data-help-title="Add Photos, Videos, or Music"
          data-help-desc="Pick photos, video clips, or audio files from your phone or computer to add to your timeline."
          className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span>Add Media</span>
        </button>

        <button
          type="button"
          onClick={addBlankCard}
          data-help-title="Add Title Slide"
          data-help-desc="Creates a bold animated text card you can customize with your own headline and colors."
          className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs font-medium whitespace-nowrap shrink-0"
        >
          <Type className="w-3.5 h-3.5 text-blue-500 shrink-0" />
          <span>Title Slide</span>
        </button>

        <button
          type="button"
          onClick={splitAtPlayhead}
          data-help-title="Cut Clip Here"
          data-help-desc="Slices the clip right where the red time bar sits so you can trim or delete part of it."
          className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
        >
          <Scissors className="w-3.5 h-3.5" />
          <span>Cut Here</span>
        </button>

        <button
          type="button"
          onClick={addOverlay}
          data-help-title="Add Text Badge or Watermark"
          data-help-desc="Places a permanent @username, badge, or banner on top of your video."
          className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
        >
          <Layers className="w-3.5 h-3.5 text-blue-500" />
          <span>+ Badge</span>
        </button>

        <button
          type="button"
          onClick={() => scanAllMedia(false)}
          data-help-title="Check Empty Space"
          data-help-desc="Checks where empty background space sits in your photos and videos so text stays easy to read."
          className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Check Space</span>
        </button>

        <button
          type="button"
          disabled={aiBusy}
          onClick={runVisionDescribe}
          data-help-title="AI Scene Summary"
          data-help-desc="Asks AI to look at your clips and describe what is in them so edits match the scene."
          className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Wand2 className="w-3.5 h-3.5" />
          <span>{aiBusy ? 'Scanning…' : 'AI Describe'}</span>
        </button>

        <button
          type="button"
          onClick={autoPlaceCaptionsY}
          data-help-title="Auto Place Captions"
          data-help-desc="Automatically moves your captions to the cleanest spot where they won't cover faces or subjects."
          className="min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
        >
          Auto Text Spot
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('pool')}
          data-help-title="Uploaded Media Library"
          data-help-desc="Shows all photos, videos, and sounds you already uploaded so you can reuse them anytime."
          className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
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
          data-help-title="Fill Screen"
          data-help-desc="Zooms every photo and video slightly so there are no black bars around the edges."
          className="min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 whitespace-nowrap shrink-0"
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
          data-help-title="Blur Background"
          data-help-desc="Fits the whole photo or video inside the frame with a soft blurred copy filling the empty sides."
          className="min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 whitespace-nowrap shrink-0"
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
          data-help-title="Smooth Fade Cuts"
          data-help-desc="Adds a smooth cross-fade transition between every clip in your video."
          className="min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 whitespace-nowrap shrink-0"
        >
          Fade Cuts
        </button>

        <button
          type="button"
          onClick={() => setViewMode((v) => (v === 'tracks' ? 'list' : 'tracks'))}
          data-help-title="Switch Timeline View"
          data-help-desc="Switches between multi-lane track view and a vertical clip list."
          className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 whitespace-nowrap shrink-0"
        >
          <List className="w-3.5 h-3.5" />
          <span>{viewMode === 'tracks' ? 'List' : 'Tracks'}</span>
        </button>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            data-help-title="Start Blank Project"
            data-help-desc="Clears the current timeline clips so you can start fresh (asks to confirm first)."
            className="min-h-[34px] px-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs font-medium text-red-600 dark:text-red-400 whitespace-nowrap shrink-0"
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

      {/* Compact Horizontal Badges Row only if user has overlays (in List view) or scene notes */}
      {viewMode === 'list' && project.overlays.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {project.overlays.map((ov) => (
            <div
              key={ov.id}
              className="inline-flex items-center gap-1 min-h-[32px] pl-2.5 pr-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shrink-0"
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedOverlayId(ov.id);
                  setActiveModal('overlay');
                }}
                className="text-[11px] font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap"
              >
                {ov.text || 'Badge'}
              </button>
              <button
                type="button"
                onClick={() =>
                  updateProject((d) => {
                    d.overlays = d.overlays.filter((o) => o.id !== ov.id);
                  })
                }
                aria-label={`Remove ${ov.text}`}
                className="w-5 h-5 rounded text-zinc-400 hover:text-red-500 flex items-center justify-center"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {notesEntries.length > 0 && (
        <div className="flex gap-2 overflow-x-auto no-scrollbar text-[11px] text-zinc-500 dark:text-zinc-400">
          {notesEntries.map(([id, note]) => (
            <span key={id} className="whitespace-nowrap shrink-0">
              <strong className="font-medium text-zinc-700 dark:text-zinc-300">{note.name || id}</strong> ·{' '}
              {note.bestTextBand || '?'}
              {note.desc ? ` — ${note.desc}` : ''}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
