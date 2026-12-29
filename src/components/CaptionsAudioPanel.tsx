import React, { useEffect, useRef, useState } from 'react';
import {
  Film,
  Layers,
  Mic,
  Music,
  Plus,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CaptionAnim, CaptionPreset } from '../types/studio';
import { findCalmOverlaySpot, formatTC, parseCaptionText } from '../engine/aiBridge';
import { DEFAULT_TEXT_FONT, TEXT_FONT_GROUPS, TEXT_FONTS, resolveFontCss } from '../engine/fonts';
import {
  clearWhistleCache,
  downloadWhistleModel,
  getWhistleModelState,
  subscribeWhistleModelState,
  transcribeAudioWithTimestamps,
  wordsToCaptionItems,
  type WhistleModelState,
} from '../engine/whistleStt';
import { resolveBgmWindow, resolveVoiceWindow } from '../engine/audio';
import { useStudio } from '../hooks/useStudioStore';
import { AudioWaveformEditor } from './AudioWaveformEditor';

const CAPTION_PRESETS: Array<{ id: CaptionPreset; label: string }> = [
  { id: 'classic', label: 'Classic Box' },
  { id: 'karaoke', label: 'Karaoke Word' },
  { id: 'outline', label: 'Bold Outline' },
  { id: 'minimal', label: 'Clean Shadow' },
  { id: 'breaking', label: 'News Banner' },
];

const CAPTION_ANIMS: Array<{ id: CaptionAnim; label: string }> = [
  { id: 'pop', label: 'Pop In' },
  { id: 'fade', label: 'Fade' },
  { id: 'slideUp', label: 'Slide Up' },
  { id: 'none', label: 'No Motion' },
];

const AUDIO_SPEEDS = [0.75, 1, 1.25, 1.5];

export interface CaptionsAudioPanelProps {
  initialSection?: 'captions' | 'audio' | 'overlays';
}

export const CaptionsAudioPanel: React.FC<CaptionsAudioPanelProps> = ({ initialSection = 'captions' }) => {
  const {
    project,
    assets,
    assetMetaMap,
    audioBufferCache,
    totalDuration,
    playhead,
    updateProject,
    saveUndoCheckpoint,
    pickAudioSlot,
    attachAudioAsset,
    saveAudioBlobToSlot,
    openClipInspector,
    setSelectedOverlayId,
    setActiveModal,
    togglePlay,
    seek,
    cutLongPauses,
    normalizeLoudness,
    notify,
  } = useStudio();

  const [capDraft, setCapDraft] = useState('');
  const [subPane, setSubPane] = useState<'captions' | 'audio' | 'overlays'>(initialSection);
  const [tapLines, setTapLines] = useState<string[]>([]);
  const [tapIdx, setTapIdx] = useState(0);

  // Voiceover mic recording state
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const recStreamRef = useRef<MediaStream | null>(null);
  const recTimerRef = useRef<number | null>(null);
  const recChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    setSubPane(initialSection);
  }, [initialSection]);

  useEffect(() => {
    return () => {
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
      if (mediaRecRef.current && mediaRecRef.current.state !== 'inactive') {
        try {
          mediaRecRef.current.stop();
        } catch {}
      }
      recStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const capDirtyRef = useRef(false);
  const capDraftRef = useRef(capDraft);
  capDraftRef.current = capDraft;
  const totalDurRef = useRef(totalDuration);
  totalDurRef.current = totalDuration;
  const updateProjectRef = useRef(updateProject);
  updateProjectRef.current = updateProject;
  const voiceInputRef = useRef<HTMLInputElement | null>(null);
  const bgmInputRef = useRef<HTMLInputElement | null>(null);

  const flushCaptionDraft = () => {
    if (!capDirtyRef.current) return;
    capDirtyRef.current = false;
    const items = parseCaptionText(capDraftRef.current, totalDurRef.current);
    updateProjectRef.current((d) => {
      d.captions.items = items;
    }, false);
  };

  useEffect(() => {
    if (!capDirtyRef.current) {
      setCapDraft(
        (project.captions.items || []).map((c) => `${formatTC(c.start)} | ${c.text}`).join('\n')
      );
    }
  }, [project.captions.items]);

  // Live-sync edited captions to video canvas quickly without requiring blur/touch
  useEffect(() => {
    if (!capDirtyRef.current) return;
    const timer = window.setTimeout(() => {
      flushCaptionDraft();
    }, 80);
    return () => window.clearTimeout(timer);
  }, [capDraft, totalDuration]);

  // Flush unsaved caption typing if the panel unmounts before debounce fires
  useEffect(() => {
    return () => {
      flushCaptionDraft();
    };
  }, []);

  const voice = project.audio.voice;
  const bgm = project.audio.bgm;
  const voiceBuf = voice ? audioBufferCache.get(voice.asset) : undefined;
  const bgmBuf = bgm ? audioBufferCache.get(bgm.asset) : undefined;
  const audioPoolAssets = assets.filter((a) => a.type === 'audio');
  const videoAudioTracks = project.tracks
    .map((tr, idx) => ({ tr, idx }))
    .filter(({ tr }) => tr.type === 'video' && tr.asset && assetMetaMap.get(tr.asset)?.hasAudio);

  const voiceWin = voice
    ? resolveVoiceWindow(voice, voiceBuf?.duration ?? assetMetaMap.get(voice.asset)?.duration ?? 10)
    : null;
  const bgmWin = bgm
    ? resolveBgmWindow(bgm, bgmBuf?.duration ?? assetMetaMap.get(bgm.asset)?.duration ?? 30, Math.max(1, totalDuration))
    : null;

  const startVoiceRecording = async () => {
    if (recording) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      notify('Microphone recording is not supported in this browser', true);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recStreamRef.current = stream;
      recChunksRef.current = [];
      const mime =
        ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) =>
          MediaRecorder.isTypeSupported(m)
        ) || '';
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      mediaRecRef.current = rec;
      rec.ondataavailable = (ev) => {
        if (ev.data?.size) recChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        if (recTimerRef.current) {
          window.clearInterval(recTimerRef.current);
          recTimerRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        recStreamRef.current = null;
        setRecording(false);
        setRecSeconds(0);
        const blob = new Blob(recChunksRef.current, { type: rec.mimeType || 'audio/webm' });
        if (blob.size > 0) {
          const stamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          await saveAudioBlobToSlot('voice', blob, `Voiceover ${stamp}.webm`);
        }
      };
      rec.start(200);
      setRecording(true);
      setRecSeconds(0);
      recTimerRef.current = window.setInterval(() => {
        setRecSeconds((s) => s + 1);
      }, 1000);
    } catch {
      notify('Microphone permission denied', true);
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecRef.current && mediaRecRef.current.state !== 'inactive') {
      mediaRecRef.current.stop();
    }
  };

  const handleSaveCaptions = () => {
    capDirtyRef.current = false;
    const items = parseCaptionText(capDraft, totalDuration);
    updateProject((d) => {
      d.captions.items = items;
    });
    notify(`Saved ${items.length} caption line(s)`);
  };

  const handleAutoSpread = () => {
    capDirtyRef.current = false;
    const lines = capDraft
      .split('\n')
      .map((l) => l.replace(/^[^|]+\|\s*/, '').trim())
      .filter(Boolean);
    if (!lines.length) {
      notify('Write your caption lines in the box first', true);
      return;
    }
    const rawTot = voiceWin ? Math.min(totalDuration, voiceWin.offset + voiceWin.tlDur) : totalDuration;
    const tot = rawTot > 0 ? rawTot : lines.length * 2.4;
    const sp = tot / lines.length;
    const items = lines.map((text, i) => ({
      id: 'c' + (i + 1),
      text,
      start: Number((i * sp).toFixed(2)),
      end: Number(Math.max(i * sp + 0.1, (i + 1) * sp - 0.05).toFixed(2)),
    }));
    updateProject((d) => {
      d.captions.items = items;
    });
    notify('Spread captions evenly across video');
  };

  const startTapSync = () => {
    capDirtyRef.current = false;
    const lines = capDraft
      .split('\n')
      .map((l) => l.replace(/^[^|]+\|\s*/, '').trim())
      .filter(Boolean);
    if (!lines.length) {
      notify('Write caption lines before tapping to sync', true);
      return;
    }
    setTapLines(lines);
    setTapIdx(0);
    updateProject((d) => {
      d.captions.items = [{ id: 'c1', text: lines[0], start: 0, end: totalDuration }];
    });
    seek(0);
    togglePlay(true);
  };

  const tapNextLine = () => {
    if (!tapLines.length) return;
    const nt = Number(playhead.toFixed(2));
    const nextIdx = tapIdx + 1;
    if (nextIdx >= tapLines.length) {
      updateProject((d) => {
        if (d.captions.items[tapIdx]) {
          d.captions.items[tapIdx].end = Math.max(d.captions.items[tapIdx].start + 0.15, Number((nt - 0.04).toFixed(2)));
        }
      });
      setTapLines([]);
      togglePlay(false);
      notify('Captions synced to playback');
      return;
    }
    updateProject((d) => {
      if (d.captions.items[tapIdx]) {
        d.captions.items[tapIdx].end = Math.max(d.captions.items[tapIdx].start + 0.15, Number((nt - 0.04).toFixed(2)));
      }
      d.captions.items.push({
        id: 'c' + (nextIdx + 1),
        text: tapLines[nextIdx],
        start: nt,
        end: totalDuration,
      });
    });
    setTapIdx(nextIdx);
  };

  const tapUndoLine = () => {
    if (tapIdx <= 0) return;
    const prevIdx = tapIdx - 1;
    const prevStart = project.captions.items[prevIdx]?.start ?? 0;
    updateProject((d) => {
      d.captions.items.pop();
      if (d.captions.items[prevIdx]) d.captions.items[prevIdx].end = totalDuration;
    });
    setTapIdx(prevIdx);
    seek(prevStart);
    togglePlay(true);
  };

  const stopTapSync = () => {
    updateProject((d) => {
      const cur = d.captions.items[tapIdx];
      if (cur && playhead > cur.start + 0.2) {
        cur.end = Number(playhead.toFixed(2));
      }
    });
    setTapLines([]);
    togglePlay(false);
  };

  const st = project.captions.style;
  const [sttBusy, setSttBusy] = useState(false);
  const [sttPct, setSttPct] = useState(0);
  const [sttPhase, setSttPhase] = useState<'download' | 'inference'>('inference');
  const [whistleState, setWhistleState] = useState<WhistleModelState>(() => getWhistleModelState());
  const [whistleBusy, setWhistleBusy] = useState(false);

  useEffect(() => subscribeWhistleModelState(setWhistleState), []);

  const handleDownloadWhistle = async () => {
    setWhistleBusy(true);
    try {
      await downloadWhistleModel();
      notify('Whistle model cached — transcription will work offline');
    } catch (e: unknown) {
      notify((e as Error)?.message || 'Whistle download failed', true);
    } finally {
      setWhistleBusy(false);
    }
  };

  const handleClearWhistle = () => {
    clearWhistleCache();
    notify('Whistle model cache cleared');
  };

  const handleAutoTranscribe = async () => {
    const assetId =
      project.audio.voice?.asset ||
      project.tracks.find((t) => t.type === 'video' && t.asset && assetMetaMap.get(t.asset)?.hasAudio)?.asset ||
      project.audio.bgm?.asset ||
      project.tracks.find((t) => t.type === 'video' && t.asset)?.asset;
    const audioBlob = assetId ? assets.find((a) => a.id === assetId)?.blob : undefined;
    const predecoded = assetId ? audioBufferCache.get(assetId) : undefined;
    if (!audioBlob && !predecoded) {
      notify('Add a voiceover, audio, or video clip first', true);
      return;
    }
    setSttBusy(true);
    setSttPct(0);
    setSttPhase(whistleState.status === 'cached' ? 'inference' : 'download');
    try {
      const res = await transcribeAudioWithTimestamps(audioBlob || new Blob(), {
        predecoded,
        onProgress: (pct) => setSttPct(pct),
        onPhase: (phase) => setSttPhase(phase),
      });
      const items = res.words?.length
        ? wordsToCaptionItems(res.words, 5)
        : res.text.trim()
          ? [{ id: `cap_${Date.now()}`, start: 0, end: Math.max(1, res.durationInSeconds || totalDuration), text: res.text.trim() }]
          : [];
      if (!items.length) {
        notify('No speech detected in audio');
        return;
      }
      updateProject((d) => {
        d.captions.items = items;
        if (res.words?.length) d.captions.transcriptWords = res.words;
        if (res.text.trim()) d.captions.transcriptText = res.text.trim();
      });
      if (items[0].start > playhead && items[0].start <= Math.max(0.5, totalDuration)) {
        seek(items[0].start);
      }
      notify(
        `Transcribed ${items.length} caption${items.length === 1 ? '' : 's'} with Whistle${res.words?.length ? ` (${res.words.length} timed words saved for the AI)` : ''}`
      );
    } catch (e: unknown) {
      notify((e as Error)?.message || 'Auto-transcribe failed', true);
    } finally {
      setSttBusy(false);
      setSttPct(0);
    }
  };

  const addSmartOverlay = () => {
    const id = 'o_' + Math.random().toString(36).slice(2, 6);
    const spot = findCalmOverlaySpot(project, playhead);
    const stSec = Number(Math.max(0, playhead).toFixed(2));
    const maxTotal = Math.max(stSec + 3.2, totalDuration || 10);
    const enSec = Number(Math.min(maxTotal, stSec + 3.2).toFixed(2));
    updateProject((d) => {
      d.overlays.push({
        id,
        kind: 'editorial',
        text: 'KEY MOMENT',
        subtext: 'Scene highlight',
        x: spot.x,
        y: spot.y,
        start: stSec,
        end: enSec,
        size: 38,
        color: spot.color,
        bg: spot.bg,
        anim: 'springLand',
      });
    });
    setSelectedOverlayId(id);
    setActiveModal('overlay');
    notify(spot.zone ? `Placed editorial card in ${spot.zone}` : 'Placed editorial card in calm open spot');
  };

  return (
    <div className="flex flex-col gap-3.5 pb-4">
      {/* Compact Section Tabs: Subtitles | Voice & Music | Overlays */}
      <div className="flex items-center gap-4 border-b border-zinc-200/80 dark:border-zinc-800/80 shrink-0 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setSubPane('captions')}
          data-help-title="Subtitles & Captions"
          data-help-desc="Write on-screen words and pick caption colors and styles."
          className={`pb-2 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
            subPane === 'captions'
              ? 'border-blue-600 text-zinc-950 dark:text-white'
              : 'border-transparent text-zinc-500 dark:text-zinc-400'
          }`}
        >
          Subtitles ({project.captions.items.length})
        </button>
        <button
          type="button"
          onClick={() => setSubPane('audio')}
          data-help-title="Voice & Music"
          data-help-desc="Trim audio, adjust fade-in and fade-out, record voiceover, and balance volume levels."
          className={`pb-2 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
            subPane === 'audio'
              ? 'border-blue-600 text-zinc-950 dark:text-white'
              : 'border-transparent text-zinc-500 dark:text-zinc-400'
          }`}
        >
          Voice &amp; Music
        </button>
        <button
          type="button"
          onClick={() => setSubPane('overlays')}
          data-help-title="Stickers & Overlays"
          data-help-desc="Add badges, watermarks, and lower-thirds in calm spots on your video."
          className={`pb-2 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
            subPane === 'overlays'
              ? 'border-blue-600 text-zinc-950 dark:text-white'
              : 'border-transparent text-zinc-500 dark:text-zinc-400'
          }`}
        >
          Overlays ({project.overlays.length})
        </button>
      </div>

      {/* Captions Section */}
      <section className={`space-y-2.5 ${subPane === 'captions' ? 'block' : 'hidden'}`}>
        <div className="flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Subtitles &amp; Captions
          </h2>
          <span className="text-[11px] text-zinc-500 font-mono-tabular">
            {project.captions.items.length} lines, live on video
          </span>
        </div>

        <textarea
          rows={3}
          aria-label="Caption lines"
          name="captionText"
          value={capDraft}
          onChange={(e) => {
            capDirtyRef.current = true;
            setCapDraft(e.target.value);
          }}
          onBlur={() => {
            flushCaptionDraft();
          }}
          placeholder={'One line per sentence, or 00:00.0 | First line…'}
          className="w-full p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs sm:text-sm font-mono-tabular text-zinc-900 dark:text-zinc-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        />

        {/* Horizontal Scrollable Caption Actions */}
        <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
          <button
            type="button"
            onClick={handleSaveCaptions}
            data-help-title="Update Captions"
            data-help-desc="Saves the text you typed above onto your video screen."
            className="min-h-[34px] px-3 rounded-xl bg-blue-600 text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            Apply Text
          </button>
          <button
            type="button"
            onClick={handleAutoSpread}
            data-help-title="Spread Lines Evenly"
            data-help-desc="Automatically spaces your sentences evenly from the start to the end of your video."
            className="min-h-[34px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
          >
            Space Evenly
          </button>
          <button
            type="button"
            onClick={startTapSync}
            data-help-title="Tap to Match Voice Timing"
            data-help-desc="Plays your video so you can tap in real time whenever the next sentence starts."
            className="min-h-[34px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
          >
            Tap to Time
          </button>
          <button
            type="button"
            disabled={sttBusy}
            onClick={handleAutoTranscribe}
            data-help-title="Auto-Transcribe Audio (Whistle)"
            data-help-desc="Runs lightweight on-device Whistle STT to generate timed captions."
            className="min-h-[34px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white whitespace-nowrap shrink-0"
          >
            {sttBusy
              ? sttPhase === 'download'
                ? `Downloading speech model… ${sttPct * 2}%`
                : `Transcribing… ${sttPct}%`
              : 'Auto-Transcribe'}
          </button>
          <button
            type="button"
            onClick={cutLongPauses}
            data-help-title="Cut the Long Pauses"
            data-help-desc="Uses the Whistle word timings to slice out silences longer than about half a second. Undo brings them back."
            className="min-h-[34px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-100 whitespace-nowrap shrink-0"
          >
            Cut the long pauses
          </button>
          <button
            type="button"
            disabled={whistleBusy || whistleState.status === 'cached'}
            onClick={handleDownloadWhistle}
            data-help-title="Download Whistle Model"
            data-help-desc="Download the 16.9 MB on-device speech model once, at your pace. Transcription then works offline."
            title="One-time 16.9 MB download. After that, captions work offline."
            className="min-h-[34px] px-2.5 rounded-xl text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 disabled:opacity-50 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
          >
            {whistleBusy || whistleState.status === 'downloading'
              ? `Downloading… ${whistleState.progress}%`
              : whistleState.status === 'cached'
                ? 'Speech model ready ✓'
                : 'Speech model (16.9 MB)'}
          </button>
          {whistleState.status === 'cached' && (
            <button
              type="button"
              onClick={handleClearWhistle}
              className="min-h-[34px] px-2.5 rounded-xl text-xs font-medium text-zinc-500 hover:text-red-500 whitespace-nowrap shrink-0"
            >
              Clear cache
            </button>
          )}
        </div>

        {(project.captions.transcriptWords?.length ?? 0) > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                Transcript — tap a word to jump there
              </span>
              <span className="text-[11px] text-zinc-600 dark:text-zinc-400 font-mono-tabular">
                {project.captions.transcriptWords!.length} words
              </span>
            </div>
            <div className="flex flex-wrap gap-1 p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 max-h-36 overflow-y-auto studio-scroll">
              {project.captions.transcriptWords!.map((w, i) => {
                const active = playhead >= w.start && playhead <= w.end;
                const passed = playhead > w.end;
                return (
                  <button
                    key={`${i}-${w.start}`}
                    type="button"
                    onClick={() => seek(w.start)}
                    title={`${formatTC(w.start)} – ${formatTC(w.end)}`}
                    className={`px-1.5 py-0.5 rounded-md text-[12px] leading-snug transition-colors ${
                      active
                        ? 'bg-blue-600 text-white font-semibold'
                        : passed
                          ? 'text-zinc-400 dark:text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                          : 'text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {w.word.trim()}
                  </button>
                );
              })}
            </div>
            {project.captions.transcriptText && (
              <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400 px-0.5">
                {project.captions.transcriptText}
              </p>
            )}
          </div>
        )}

        {tapLines.length > 0 && (
          <div className="p-2.5 rounded-xl bg-blue-600/10 border border-blue-500/30 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-blue-500 dark:text-blue-400 font-mono-tabular">
                Line {tapIdx + 1} of {tapLines.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={tapUndoLine}
                  className="px-2.5 py-1 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-xs font-medium"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={stopTapSync}
                  className="px-2.5 py-1 rounded-lg bg-red-500/15 text-red-500 text-xs font-medium"
                >
                  Stop
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={tapNextLine}
              className="w-full min-h-[40px] rounded-xl bg-blue-600 text-white text-xs sm:text-sm font-semibold active:scale-[0.99]"
            >
              Show Next Line Now
            </button>
          </div>
        )}

        {/* Horizontal Scrollable Caption Styles */}
        <div>
          <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">Caption Style</label>
          <div className="flex flex-wrap items-center gap-1.5">
            {CAPTION_PRESETS.map((p) => {
              const on = st.preset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    updateProject((d) => {
                      d.captions.style.preset = p.id;
                    })
                  }
                  data-help-title={`${p.label} Caption Style`}
                  data-help-desc="Changes the background box and highlight look of your captions."
                  className={`min-h-[32px] px-2.5 rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 ${
                    on
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Horizontal Scrollable Caption Animation */}
        <div>
          <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">Text Entrance</label>
          <div className="flex flex-wrap items-center gap-1.5">
            {CAPTION_ANIMS.map((a) => {
              const on = st.anim === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() =>
                    updateProject((d) => {
                      d.captions.style.anim = a.id;
                    })
                  }
                  data-help-title={`${a.label} Animation`}
                  data-help-desc="Chooses how each caption appears on screen."
                  className={`min-h-[32px] px-2.5 rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 ${
                    on
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {a.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <div className="sm:col-span-2">
            <label htmlFor="cap-font" className="block text-[11px] text-zinc-600 dark:text-zinc-400 mb-1">
              Font
            </label>
            <select
              id="cap-font"
              name="captionFont"
              aria-label="Caption font family"
              value={resolveFontCss(st.font || DEFAULT_TEXT_FONT)}
              style={{ fontFamily: resolveFontCss(st.font || DEFAULT_TEXT_FONT) }}
              onChange={(e) =>
                updateProject((d) => {
                  d.captions.style.font = e.target.value;
                })
              }
              className="w-full h-8 px-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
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
          <div className="grid grid-cols-4 sm:grid-cols-3 sm:col-span-3 gap-2">
            <div>
              <label htmlFor="cap-size" className="block text-[11px] text-zinc-600 dark:text-zinc-400 mb-1">
                Size
              </label>
              <input
                id="cap-size"
                name="captionSize"
                type="number"
                aria-label="Caption font size in pixels"
                min={16}
                max={88}
                value={st.size}
                onChange={(e) =>
                  updateProject((d) => {
                    d.captions.style.size = Math.max(16, Math.min(88, Number(e.target.value) || 40));
                  })
                }
                className="w-full h-8 px-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label htmlFor="cap-y" className="block text-[11px] text-zinc-600 dark:text-zinc-400 mb-1">
                Pos Y
              </label>
              <input
                id="cap-y"
                name="captionY"
                type="number"
                aria-label="Caption vertical position (0.08 top to 0.92 bottom)"
                min={0.08}
                max={0.92}
                step={0.02}
                value={st.y}
                onChange={(e) =>
                  updateProject((d) => {
                    d.captions.style.y = Math.max(0.08, Math.min(0.92, Number(e.target.value) || 0.78));
                  })
                }
                className="w-full h-8 px-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
              />
            </div>
            <div className="col-span-2 sm:col-span-1 grid grid-cols-2 gap-1.5">
              <div>
                <label htmlFor="cap-color" className="block text-[11px] text-zinc-600 dark:text-zinc-400 mb-1">
                  Color
                </label>
                <input
                  id="cap-color"
                  name="captionColor"
                  type="color"
                  aria-label="Caption text color"
                  value={st.color}
                  onChange={(e) =>
                    updateProject((d) => {
                      d.captions.style.color = e.target.value;
                    })
                  }
                  className="w-full h-8 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5 cursor-pointer"
                />
              </div>
              <div>
                <label htmlFor="cap-highlight" className="block text-[11px] text-zinc-600 dark:text-zinc-400 mb-1">
                  Active
                </label>
                <input
                  id="cap-highlight"
                  name="captionHighlight"
                  type="color"
                  aria-label="Caption active word highlight color"
                  value={st.highlight}
                  onChange={(e) =>
                    updateProject((d) => {
                      d.captions.style.highlight = e.target.value;
                    })
                  }
                  className="w-full h-8 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5 cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Audio Mixer, Trim & Fade Studio Section */}
      <section className={`space-y-4 ${subPane === 'audio' ? 'block' : 'hidden'}`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Audio Studio
          </h2>
          <span className="text-[11px] font-mono-tabular text-zinc-500">
            Timeline {formatTC(totalDuration)}. Drag handles to trim &amp; fade
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void normalizeLoudness()}
            data-help-title="Clean Audio (−14 LUFS)"
            data-help-desc="Makes your voice and music hit −14 LUFS — the loudness TikTok/YouTube expect — without clipping. Undo resets it."
            className="min-h-[34px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white whitespace-nowrap"
          >
            Clean audio (−14 LUFS)
          </button>
          {(project.audio.masterGain ?? 1) !== 1 && (
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Master gain {((project.audio.masterGain ?? 1) >= 1 ? '+' : '')}
              {(20 * Math.log10(project.audio.masterGain ?? 1)).toFixed(1)} dB applied
            </span>
          )}
        </div>

        <input
          ref={voiceInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) pickAudioSlot('voice', e.target.files[0]);
            e.target.value = '';
          }}
        />
        <input
          ref={bgmInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) pickAudioSlot('bgm', e.target.files[0]);
            e.target.value = '';
          }}
        />

        {/* VOICEOVER TRACK */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Mic className="w-4 h-4 text-blue-500 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {voice ? assetMetaMap.get(voice.asset)?.name || 'Voiceover' : 'Voiceover'}
                </div>
                <div className="text-[11px] text-zinc-500 font-mono-tabular truncate">
                  {voice && voiceWin
                    ? `${voiceWin.muted ? 'Muted' : `${Math.round(voiceWin.vol * 100)}%`}, ${voiceWin.tlDur.toFixed(1)}s @ ${formatTC(voiceWin.offset)}`
                    : 'No voiceover track'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {voice && (
                <button
                  type="button"
                  onClick={() =>
                    updateProject((d) => {
                      if (d.audio.voice) d.audio.voice.muted = !d.audio.voice.muted;
                    })
                  }
                  aria-label={voice.muted ? 'Unmute voiceover' : 'Mute voiceover'}
                  title={voice.muted ? 'Unmute' : 'Mute'}
                  className={`min-h-[34px] w-8 rounded-lg border flex items-center justify-center transition-colors ${
                    voice.muted
                      ? 'bg-red-500/15 border-red-500/30 text-red-500'
                      : 'bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                  }`}
                >
                  {voice.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
              )}

              <button
                type="button"
                onClick={recording ? stopVoiceRecording : startVoiceRecording}
                data-help-title="Record Voiceover"
                data-help-desc="Record narration directly from your microphone onto the voiceover track."
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  recording
                    ? 'bg-red-600 text-white'
                    : 'bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200'
                }`}
              >
                {recording ? <Square className="w-3 h-3 fill-current" /> : <Mic className="w-3 h-3 text-red-500" />}
                <span className="font-mono-tabular">
                  {recording ? `Stop (${formatTC(recSeconds)})` : 'Record'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => voiceInputRef.current?.click()}
                data-help-title="Upload Voiceover"
                data-help-desc="Upload a voice recording file from your device."
                className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-medium whitespace-nowrap shrink-0"
              >
                <Upload className="w-3 h-3" />
                <span>File</span>
              </button>

              {voice && (
                <button
                  type="button"
                  onClick={() =>
                    updateProject((d) => {
                      d.audio.voice = null;
                    })
                  }
                  aria-label="Remove voiceover"
                  className="min-h-[34px] w-8 rounded-lg text-zinc-600 dark:text-zinc-400 hover:text-red-500 flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {!voice && audioPoolAssets.length > 0 && (
            <div className="flex items-center gap-2">
              <label htmlFor="voice-library-select" className="text-[11px] text-zinc-600 dark:text-zinc-400 shrink-0">
                From library:
              </label>
              <select
                id="voice-library-select"
                name="voiceLibraryAsset"
                value=""
                onChange={(e) => {
                  const found = audioPoolAssets.find((a) => a.id === e.target.value);
                  if (found) attachAudioAsset('voice', found);
                }}
                className="flex-1 h-8 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
              >
                <option value="">Choose imported audio…</option>
                {audioPoolAssets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.duration.toFixed(1)}s)
                  </option>
                ))}
              </select>
            </div>
          )}

          {voice && voiceBuf && voiceWin && (
            <AudioWaveformEditor
              buffer={voiceBuf}
              accentColor="#2563EB"
              inSec={voiceWin.inSec}
              outSec={voiceWin.outSec}
              fadeIn={voiceWin.fadeIn}
              fadeOut={voiceWin.fadeOut}
              vol={voiceWin.vol}
              speed={voiceWin.speed}
              muted={voiceWin.muted}
              onChangeStart={saveUndoCheckpoint}
              onChangeTrim={(nextIn, nextOut) =>
                updateProject((d) => {
                  if (d.audio.voice) {
                    d.audio.voice.in = nextIn;
                    d.audio.voice.out = nextOut;
                  }
                }, false)
              }
              onChangeFades={(nextFi, nextFo) =>
                updateProject((d) => {
                  if (d.audio.voice) {
                    d.audio.voice.fadeIn = nextFi;
                    d.audio.voice.fade = nextFi;
                    d.audio.voice.fadeOut = nextFo;
                  }
                }, false)
              }
              onResetTrim={() =>
                updateProject((d) => {
                  if (d.audio.voice) {
                    d.audio.voice.in = 0;
                    d.audio.voice.out = Number(voiceBuf.duration.toFixed(2));
                    d.audio.voice.fadeIn = 0.08;
                    d.audio.voice.fade = 0.08;
                    d.audio.voice.fadeOut = 0.12;
                  }
                })
              }
            />
          )}

          {voice && voiceWin && (
            <div className="space-y-2.5">
              {/* Trim Start / Trim End / Timeline Delay */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="voice-trim-in" className="block text-[11px] text-zinc-600 dark:text-zinc-400 mb-1">
                    Trim Start (s)
                  </label>
                  <input
                    id="voice-trim-in"
                    name="voiceTrimIn"
                    type="number"
                    min={0}
                    max={Math.max(0, voiceWin.outSec - 0.1)}
                    step={0.1}
                    value={voiceWin.inSec}
                    onChange={(e) =>
                      updateProject((d) => {
                        if (!d.audio.voice) return;
                        const maxIn = Math.max(0, (d.audio.voice.out ?? voiceWin.outSec) - 0.1);
                        d.audio.voice.in = Math.max(0, Math.min(maxIn, Number(e.target.value) || 0));
                      })
                    }
                    className="w-full h-8 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <label htmlFor="voice-trim-out" className="block text-[11px] text-zinc-600 dark:text-zinc-400 mb-1">
                    Trim End (s)
                  </label>
                  <input
                    id="voice-trim-out"
                    name="voiceTrimOut"
                    type="number"
                    min={voiceWin.inSec + 0.1}
                    max={voiceBuf ? Number(voiceBuf.duration.toFixed(2)) : 3600}
                    step={0.1}
                    value={voiceWin.outSec}
                    onChange={(e) =>
                      updateProject((d) => {
                        if (!d.audio.voice) return;
                        const maxD = voiceBuf ? voiceBuf.duration : 3600;
                        d.audio.voice.out = Math.max((d.audio.voice.in ?? 0) + 0.1, Math.min(maxD, Number(e.target.value) || maxD));
                      })
                    }
                    className="w-full h-8 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="voice-delay" className="text-[11px] text-zinc-600 dark:text-zinc-400">
                      Delay (s)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        updateProject((d) => {
                          if (d.audio.voice) d.audio.voice.offset = Number(playhead.toFixed(2));
                        })
                      }
                      className="text-[10px] font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                    >
                      At playhead
                    </button>
                  </div>
                  <input
                    id="voice-delay"
                    name="voiceDelay"
                    type="number"
                    min={0}
                    max={600}
                    step={0.1}
                    value={voiceWin.offset}
                    onChange={(e) =>
                      updateProject((d) => {
                        if (d.audio.voice) d.audio.voice.offset = Math.max(0, Number(e.target.value) || 0);
                      })
                    }
                    className="w-full h-8 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
                  />
                </div>
              </div>

              {/* Volume + Fade In + Fade Out */}
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label htmlFor="voice-vol" className="block text-[11px] text-zinc-600 dark:text-zinc-400 mb-1 font-mono-tabular">
                    Gain {Math.round(voiceWin.vol * 100)}%
                  </label>
                  <input
                    id="voice-vol"
                    name="voiceVolume"
                    type="range"
                    min={0}
                    max={1.6}
                    step={0.05}
                    value={voiceWin.vol}
                    onPointerDown={saveUndoCheckpoint}
                    onChange={(e) =>
                      updateProject((d) => {
                        if (d.audio.voice) d.audio.voice.vol = Number(e.target.value);
                      }, false)
                    }
                    className="w-full accent-blue-600 mt-1"
                  />
                </div>
                <div>
                  <label htmlFor="voice-fade-in" className="block text-[11px] text-zinc-600 dark:text-zinc-400 mb-1 font-mono-tabular">
                    Fade In {voiceWin.fadeIn.toFixed(2)}s
                  </label>
                  <input
                    id="voice-fade-in"
                    name="voiceFadeIn"
                    type="range"
                    min={0}
                    max={5}
                    step={0.05}
                    value={voiceWin.fadeIn}
                    onPointerDown={saveUndoCheckpoint}
                    onChange={(e) =>
                      updateProject((d) => {
                        if (d.audio.voice) {
                          const v = Number(e.target.value);
                          d.audio.voice.fadeIn = v;
                          d.audio.voice.fade = v;
                        }
                      }, false)
                    }
                    className="w-full accent-blue-600 mt-1"
                  />
                </div>
                <div>
                  <label htmlFor="voice-fade-out" className="block text-[11px] text-zinc-600 dark:text-zinc-400 mb-1 font-mono-tabular">
                    Fade Out {voiceWin.fadeOut.toFixed(2)}s
                  </label>
                  <input
                    id="voice-fade-out"
                    name="voiceFadeOut"
                    type="range"
                    min={0}
                    max={5}
                    step={0.05}
                    value={voiceWin.fadeOut}
                    onPointerDown={saveUndoCheckpoint}
                    onChange={(e) =>
                      updateProject((d) => {
                        if (d.audio.voice) d.audio.voice.fadeOut = Number(e.target.value);
                      }, false)
                    }
                    className="w-full accent-blue-600 mt-1"
                  />
                </div>
              </div>

              {/* Voice Speed */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-zinc-500">Playback Speed</span>
                <div className="flex items-center gap-1">
                  {AUDIO_SPEEDS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() =>
                        updateProject((d) => {
                          if (d.audio.voice) d.audio.voice.speed = sp;
                        })
                      }
                      className={`h-7 px-2.5 rounded-lg text-[11px] font-mono-tabular border whitespace-nowrap transition-colors ${
                        Math.abs(voiceWin.speed - sp) < 0.02
                          ? 'bg-blue-600 border-blue-600 text-white font-semibold'
                          : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {sp}×
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* BACKGROUND MUSIC TRACK */}
        <div className="space-y-3 pt-3.5 border-t border-zinc-200/80 dark:border-zinc-800/80">
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Music className="w-4 h-4 text-amber-500 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {bgm ? assetMetaMap.get(bgm.asset)?.name || 'Music track' : 'Background Music'}
                </div>
                <div className="text-[11px] text-zinc-500 font-mono-tabular truncate">
                  {bgm && bgmWin
                    ? `${bgmWin.muted ? 'Muted' : `${Math.round(bgmWin.vol * 100)}%`}, ${bgmWin.srcDur.toFixed(1)}s selection`
                    : 'No background music'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {bgm && (
                <button
                  type="button"
                  onClick={() =>
                    updateProject((d) => {
                      if (d.audio.bgm) d.audio.bgm.muted = !d.audio.bgm.muted;
                    })
                  }
                  aria-label={bgm.muted ? 'Unmute music' : 'Mute music'}
                  title={bgm.muted ? 'Unmute' : 'Mute'}
                  className={`min-h-[34px] w-8 rounded-lg border flex items-center justify-center transition-colors ${
                    bgm.muted
                      ? 'bg-red-500/15 border-red-500/30 text-red-500'
                      : 'bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                  }`}
                >
                  {bgm.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
              )}

              <button
                type="button"
                onClick={() => bgmInputRef.current?.click()}
                data-help-title="Add Background Music"
                data-help-desc="Pick a music track to play behind your video."
                className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-medium whitespace-nowrap shrink-0"
              >
                <Upload className="w-3 h-3" />
                <span>File</span>
              </button>

              {bgm && (
                <button
                  type="button"
                  onClick={() =>
                    updateProject((d) => {
                      d.audio.bgm = null;
                    })
                  }
                  aria-label="Remove music"
                  className="min-h-[34px] w-8 rounded-lg text-zinc-600 dark:text-zinc-400 hover:text-red-500 flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {!bgm && audioPoolAssets.length > 0 && (
            <div className="flex items-center gap-2">
              <label htmlFor="bgm-library-select" className="text-[11px] text-zinc-600 dark:text-zinc-400 shrink-0">
                From library:
              </label>
              <select
                id="bgm-library-select"
                name="bgmLibraryAsset"
                value=""
                onChange={(e) => {
                  const found = audioPoolAssets.find((a) => a.id === e.target.value);
                  if (found) attachAudioAsset('bgm', found);
                }}
                className="flex-1 h-8 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
              >
                <option value="">Choose imported audio…</option>
                {audioPoolAssets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.duration.toFixed(1)}s)
                  </option>
                ))}
              </select>
            </div>
          )}

          {bgm && bgmBuf && bgmWin && (
            <AudioWaveformEditor
              buffer={bgmBuf}
              accentColor="#F59E0B"
              inSec={bgmWin.inSec}
              outSec={bgmWin.outSec}
              fadeIn={bgmWin.fadeIn}
              fadeOut={bgmWin.fadeOut}
              vol={bgmWin.vol}
              speed={bgmWin.speed}
              muted={bgmWin.muted}
              onChangeStart={saveUndoCheckpoint}
              onChangeTrim={(nextIn, nextOut) =>
                updateProject((d) => {
                  if (d.audio.bgm) {
                    d.audio.bgm.in = nextIn;
                    d.audio.bgm.out = nextOut;
                  }
                }, false)
              }
              onChangeFades={(nextFi, nextFo) =>
                updateProject((d) => {
                  if (d.audio.bgm) {
                    d.audio.bgm.fadeIn = nextFi;
                    d.audio.bgm.fadeOut = nextFo;
                  }
                }, false)
              }
              onResetTrim={() =>
                updateProject((d) => {
                  if (d.audio.bgm) {
                    d.audio.bgm.in = 0;
                    d.audio.bgm.out = Number(bgmBuf.duration.toFixed(2));
                    d.audio.bgm.fadeIn = 0.25;
                    d.audio.bgm.fadeOut = 0.8;
                  }
                })
              }
            />
          )}

          {bgm && bgmWin && (
            <div className="space-y-2.5">
              {/* Trim Start / Trim End / Timeline Delay */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="bgm-trim-in" className="block text-[11px] text-zinc-600 dark:text-zinc-400 mb-1">
                    Trim Start (s)
                  </label>
                  <input
                    id="bgm-trim-in"
                    name="bgmTrimIn"
                    type="number"
                    min={0}
                    max={Math.max(0, bgmWin.outSec - 0.1)}
                    step={0.1}
                    value={bgmWin.inSec}
                    onChange={(e) =>
                      updateProject((d) => {
                        if (!d.audio.bgm) return;
                        const maxIn = Math.max(0, (d.audio.bgm.out ?? bgmWin.outSec) - 0.1);
                        d.audio.bgm.in = Math.max(0, Math.min(maxIn, Number(e.target.value) || 0));
                      })
                    }
                    className="w-full h-8 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="bgm-trim-out" className="text-[11px] text-zinc-600 dark:text-zinc-400">
                      Trim End (s)
                    </label>
                    {totalDuration > 0.2 && (
                      <button
                        type="button"
                        onClick={() =>
                          updateProject((d) => {
                            if (!d.audio.bgm) return;
                            const maxD = bgmBuf ? bgmBuf.duration : 3600;
                            const targetOut = bgmWin.inSec + Math.max(0.2, (totalDuration - bgmWin.offset) * bgmWin.speed);
                            d.audio.bgm.out = Number(Math.min(maxD, targetOut).toFixed(2));
                          })
                        }
                        className="text-[10px] font-medium text-amber-600 dark:text-amber-400 hover:underline whitespace-nowrap"
                      >
                        Fit video
                      </button>
                    )}
                  </div>
                  <input
                    id="bgm-trim-out"
                    name="bgmTrimOut"
                    type="number"
                    min={bgmWin.inSec + 0.1}
                    max={bgmBuf ? Number(bgmBuf.duration.toFixed(2)) : 3600}
                    step={0.1}
                    value={bgmWin.outSec}
                    onChange={(e) =>
                      updateProject((d) => {
                        if (!d.audio.bgm) return;
                        const maxD = bgmBuf ? bgmBuf.duration : 3600;
                        d.audio.bgm.out = Math.max((d.audio.bgm.in ?? 0) + 0.1, Math.min(maxD, Number(e.target.value) || maxD));
                      })
                    }
                    className="w-full h-8 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="bgm-delay" className="text-[11px] text-zinc-600 dark:text-zinc-400">
                      Delay (s)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        updateProject((d) => {
                          if (d.audio.bgm) d.audio.bgm.offset = Number(playhead.toFixed(2));
                        })
                      }
                      className="text-[10px] font-medium text-amber-600 dark:text-amber-400 hover:underline whitespace-nowrap"
                    >
                      At playhead
                    </button>
                  </div>
                  <input
                    id="bgm-delay"
                    name="bgmDelay"
                    type="number"
                    min={0}
                    max={600}
                    step={0.1}
                    value={bgmWin.offset}
                    onChange={(e) =>
                      updateProject((d) => {
                        if (d.audio.bgm) d.audio.bgm.offset = Math.max(0, Number(e.target.value) || 0);
                      })
                    }
                    className="w-full h-8 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
                  />
                </div>
              </div>

              {/* Volume + Fade In + Fade Out */}
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label htmlFor="bgm-vol" className="block text-[11px] text-zinc-600 dark:text-zinc-400 mb-1 font-mono-tabular">
                    Music {Math.round(bgmWin.vol * 100)}%
                  </label>
                  <input
                    id="bgm-vol"
                    name="bgmVolume"
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={bgmWin.vol}
                    onPointerDown={saveUndoCheckpoint}
                    onChange={(e) =>
                      updateProject((d) => {
                        if (d.audio.bgm) d.audio.bgm.vol = Number(e.target.value);
                      }, false)
                    }
                    className="w-full accent-amber-500 mt-1"
                  />
                </div>
                <div>
                  <label htmlFor="bgm-fade-in" className="block text-[11px] text-zinc-600 dark:text-zinc-400 mb-1 font-mono-tabular">
                    Fade In {bgmWin.fadeIn.toFixed(2)}s
                  </label>
                  <input
                    id="bgm-fade-in"
                    name="bgmFadeIn"
                    type="range"
                    min={0}
                    max={8}
                    step={0.05}
                    value={bgmWin.fadeIn}
                    onPointerDown={saveUndoCheckpoint}
                    onChange={(e) =>
                      updateProject((d) => {
                        if (d.audio.bgm) d.audio.bgm.fadeIn = Number(e.target.value);
                      }, false)
                    }
                    className="w-full accent-amber-500 mt-1"
                  />
                </div>
                <div>
                  <label htmlFor="bgm-fade-out" className="block text-[11px] text-zinc-600 dark:text-zinc-400 mb-1 font-mono-tabular">
                    Fade Out {bgmWin.fadeOut.toFixed(2)}s
                  </label>
                  <input
                    id="bgm-fade-out"
                    name="bgmFadeOut"
                    type="range"
                    min={0}
                    max={8}
                    step={0.05}
                    value={bgmWin.fadeOut}
                    onPointerDown={saveUndoCheckpoint}
                    onChange={(e) =>
                      updateProject((d) => {
                        if (d.audio.bgm) d.audio.bgm.fadeOut = Number(e.target.value);
                      }, false)
                    }
                    className="w-full accent-amber-500 mt-1"
                  />
                </div>
              </div>

              {/* Music Speed + Ducking + Loop */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {AUDIO_SPEEDS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() =>
                        updateProject((d) => {
                          if (d.audio.bgm) d.audio.bgm.speed = sp;
                        })
                      }
                      className={`h-8 px-2 rounded-lg text-[11px] font-mono-tabular border whitespace-nowrap transition-colors ${
                        Math.abs(bgmWin.speed - sp) < 0.02
                          ? 'bg-amber-500 border-amber-500 text-zinc-950 font-semibold'
                          : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {sp}×
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateProject((d) => {
                        if (d.audio.bgm) d.audio.bgm.duck = d.audio.bgm.duck === false;
                      })
                    }
                    data-help-title="Auto-Lower Music for Voice"
                    data-help-desc="Automatically softens the music whenever someone speaks so voices stay clear."
                    className={`min-h-[34px] px-2.5 rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 ${
                      bgm.duck !== false
                        ? 'bg-blue-600/15 border-blue-500/40 text-blue-600 dark:text-blue-400'
                        : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-500'
                    }`}
                  >
                    Soften for Voice: {bgm.duck !== false ? 'ON' : 'OFF'}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      updateProject((d) => {
                        if (d.audio.bgm) d.audio.bgm.loop = d.audio.bgm.loop === false;
                      })
                    }
                    data-help-title="Repeat Music"
                    data-help-desc="Loops the trimmed music selection if your video is longer than the song."
                    className={`min-h-[34px] px-2.5 rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 ${
                      bgm.loop !== false
                        ? 'bg-blue-600/15 border-blue-500/40 text-blue-600 dark:text-blue-400'
                        : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-500'
                    }`}
                  >
                    Loop: {bgm.loop !== false ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* VIDEO CLIP EMBEDDED AUDIO OVERVIEW */}
        {videoAudioTracks.length > 0 && (
          <div className="space-y-2 pt-3.5 border-t border-zinc-200/80 dark:border-zinc-800/80">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Video Clip Audio ({videoAudioTracks.length})
              </h3>
              <span className="text-[11px] text-zinc-500">Per-clip fades &amp; mute</span>
            </div>
            <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
              {videoAudioTracks.map(({ tr, idx }) => (
                <div key={tr.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Film className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {String(idx + 1).padStart(2, '0')}. {tr.label || 'Video clip'}
                      </div>
                      <div className="text-[11px] text-zinc-500 font-mono-tabular">
                        {tr.audioMuted ? 'Muted' : `${Math.round((tr.vol ?? 1) * 100)}%`}, fade {(tr.audioFadeIn ?? 0).toFixed(1)}s / {(tr.audioFadeOut ?? 0).toFixed(1)}s
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        updateProject((d) => {
                          const target = d.tracks.find((x) => x.id === tr.id);
                          if (target) target.audioMuted = !target.audioMuted;
                        })
                      }
                      aria-label={tr.audioMuted ? `Unmute ${tr.label}` : `Mute ${tr.label}`}
                      className={`h-8 w-8 rounded-lg border flex items-center justify-center ${
                        tr.audioMuted
                          ? 'bg-red-500/15 border-red-500/30 text-red-500'
                          : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {tr.audioMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => openClipInspector(tr.id, 'audio')}
                      className="h-8 px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium whitespace-nowrap shrink-0"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Overlays & Stickers Section */}
      <section className={`space-y-3 ${subPane === 'overlays' ? 'block' : 'hidden'}`}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Badges, Watermarks &amp; Lower-Thirds
            </h2>
            <p className="text-[11px] text-zinc-500">
              Automatically placed in calm white-space areas so subjects stay uncovered.
            </p>
          </div>
          <button
            type="button"
            onClick={addSmartOverlay}
            className="min-h-[36px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Overlay</span>
          </button>
        </div>

        {project.overlays.length === 0 ? (
          <div className="py-8 text-center rounded-xl bg-zinc-100/70 dark:bg-zinc-900/50 space-y-2">
            <Layers className="w-6 h-6 text-blue-500 mx-auto" />
            <p className="text-xs text-zinc-500">No overlays yet. Tap Add Overlay to place one cleanly.</p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {project.overlays.map((ov) => (
              <div key={ov.id} className="py-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOverlayId(ov.id);
                    setActiveModal('overlay');
                  }}
                  className="flex-1 min-w-0 text-left"
                >
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {ov.text || 'Badge'}
                  </div>
                  <div className="text-[11px] text-zinc-500 font-mono-tabular">
                    {ov.kind}, x:{Math.round(ov.x * 100)}% y:{Math.round(ov.y * 100)}%, {ov.start}s–{ov.end >= 900 ? 'end' : `${ov.end}s`}
                  </div>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedOverlayId(ov.id);
                      setActiveModal('overlay');
                    }}
                    className="h-8 px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-xs font-medium"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateProject((d) => {
                        d.overlays = d.overlays.filter((x) => x.id !== ov.id);
                      })
                    }
                    aria-label={`Delete overlay ${ov.text}`}
                    className="w-8 h-8 rounded-lg text-zinc-600 dark:text-zinc-400 hover:text-red-500 flex items-center justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
