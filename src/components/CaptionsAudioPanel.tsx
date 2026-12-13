import React, { useEffect, useRef, useState } from 'react';
import { Layers, Mic, Music, Plus, Trash2, Upload } from 'lucide-react';
import { CaptionAnim, CaptionPreset } from '../types/studio';
import { findCalmOverlaySpot, formatTC, parseCaptionText } from '../engine/aiBridge';
import { drawWaveform } from '../engine/audio';
import { useStudio } from '../hooks/useStudioStore';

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

export interface CaptionsAudioPanelProps {
  initialSection?: 'captions' | 'audio' | 'overlays';
}

export const CaptionsAudioPanel: React.FC<CaptionsAudioPanelProps> = ({ initialSection = 'captions' }) => {
  const {
    project,
    assetMetaMap,
    audioBufferCache,
    totalDuration,
    playhead,
    updateProject,
    pickAudioSlot,
    setSelectedOverlayId,
    setActiveModal,
    togglePlay,
    seek,
    notify,
  } = useStudio();

  const [capDraft, setCapDraft] = useState('');
  const [subPane, setSubPane] = useState<'captions' | 'audio' | 'overlays'>(initialSection);
  const [tapLines, setTapLines] = useState<string[]>([]);
  const [tapIdx, setTapIdx] = useState(0);

  useEffect(() => {
    setSubPane(initialSection);
  }, [initialSection]);

  const capDirtyRef = useRef(false);
  const voiceInputRef = useRef<HTMLInputElement | null>(null);
  const bgmInputRef = useRef<HTMLInputElement | null>(null);
  const voiceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgmCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!capDirtyRef.current) {
      setCapDraft(
        (project.captions.items || []).map((c) => `${formatTC(c.start)} | ${c.text}`).join('\n')
      );
    }
  }, [project.captions.items]);

  // Live-sync edited captions to video canvas automatically without requiring a tap
  useEffect(() => {
    if (!capDirtyRef.current) return;
    const timer = window.setTimeout(() => {
      const items = parseCaptionText(capDraft, totalDuration);
      updateProject((d) => {
        d.captions.items = items;
      }, false);
      capDirtyRef.current = false;
    }, 350);
    return () => window.clearTimeout(timer);
  }, [capDraft, totalDuration, updateProject]);

  const voice = project.audio.voice;
  const bgm = project.audio.bgm;
  const voiceBuf = voice ? audioBufferCache.get(voice.asset) : undefined;
  const bgmBuf = bgm ? audioBufferCache.get(bgm.asset) : undefined;

  useEffect(() => {
    if (voiceBuf) drawWaveform(voiceCanvasRef.current, voiceBuf, '#2563EB');
  }, [voiceBuf, voice, subPane]);

  useEffect(() => {
    if (bgmBuf) drawWaveform(bgmCanvasRef.current, bgmBuf, '#EF4444');
  }, [bgmBuf, bgm, subPane]);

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
    const tot = voiceBuf ? Math.min(totalDuration, voiceBuf.duration) : totalDuration;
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

  const addSmartOverlay = () => {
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
          data-help-desc="Add voiceover or background music and balance volume levels."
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
            {project.captions.items.length} lines · live on video
          </span>
        </div>

        <textarea
          rows={3}
          value={capDraft}
          onChange={(e) => {
            capDirtyRef.current = true;
            setCapDraft(e.target.value);
          }}
          onBlur={() => {
            if (capDirtyRef.current) {
              capDirtyRef.current = false;
              const items = parseCaptionText(capDraft, totalDuration);
              updateProject((d) => {
                d.captions.items = items;
              }, false);
            }
          }}
          placeholder={'One line per sentence, or 00:00.0 | First line'}
          className="w-full p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs sm:text-sm font-mono-tabular text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500"
        />

        {/* Horizontal Scrollable Caption Actions */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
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
        </div>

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
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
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
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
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

        <div className="grid grid-cols-4 gap-2">
          <div>
            <label className="block text-[11px] text-zinc-500 mb-1">Size</label>
            <input
              type="number"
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
            <label className="block text-[11px] text-zinc-500 mb-1">Height</label>
            <input
              type="number"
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
          <div>
            <label className="block text-[11px] text-zinc-500 mb-1">Color</label>
            <input
              type="color"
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
            <label className="block text-[11px] text-zinc-500 mb-1">Active</label>
            <input
              type="color"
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
      </section>

      {/* Audio Mixer Section */}
      <section className={`space-y-3 ${subPane === 'audio' ? 'block' : 'hidden'}`}>
        <div className="flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100">Voice &amp; Music</h2>
          <span className="text-[11px] font-mono-tabular text-zinc-500">Auto-balance</span>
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

        {/* Voiceover */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center gap-2 min-w-0">
              <Mic className="w-4 h-4 text-blue-500 shrink-0" />
              <span className="text-xs font-medium truncate">
                {voice ? assetMetaMap.get(voice.asset)?.name || 'Voiceover' : 'No voiceover added'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => voiceInputRef.current?.click()}
                data-help-title="Add Voiceover Audio"
                data-help-desc="Upload a voice recording to play over your video."
                className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-medium"
              >
                <Upload className="w-3 h-3" />
                <span>Pick</span>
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
                  className="min-h-[34px] w-8 rounded-lg text-zinc-400 hover:text-red-500 flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {voiceBuf && (
            <canvas
              ref={voiceCanvasRef}
              width={360}
              height={32}
              className="w-full h-8 rounded-lg bg-zinc-900 border border-zinc-800"
            />
          )}

          {voice && (
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">
                  Volume {Math.round((voice.vol ?? 1) * 100)}%
                </label>
                <input
                  type="range"
                  min={0}
                  max={1.6}
                  step={0.05}
                  value={voice.vol ?? 1}
                  onChange={(e) =>
                    updateProject((d) => {
                      if (d.audio.voice) d.audio.voice.vol = Number(e.target.value);
                    }, false)
                  }
                  className="w-full accent-blue-600 mt-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Start Delay</label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  step={0.1}
                  value={voice.offset ?? 0}
                  onChange={(e) =>
                    updateProject((d) => {
                      if (d.audio.voice) d.audio.voice.offset = Math.max(0, Number(e.target.value) || 0);
                    })
                  }
                  className="w-full h-9 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Fade In</label>
                <input
                  type="number"
                  min={0}
                  max={3}
                  step={0.05}
                  value={voice.fade ?? 0.08}
                  onChange={(e) =>
                    updateProject((d) => {
                      if (d.audio.voice) d.audio.voice.fade = Math.max(0, Math.min(3, Number(e.target.value) || 0));
                    })
                  }
                  className="w-full h-9 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
                />
              </div>
            </div>
          )}
        </div>

        {/* Background Music */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center gap-2 min-w-0">
              <Music className="w-4 h-4 text-red-500 shrink-0" />
              <span className="text-xs font-medium truncate">
                {bgm ? assetMetaMap.get(bgm.asset)?.name || 'Music track' : 'No background music'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => bgmInputRef.current?.click()}
                data-help-title="Add Background Music"
                data-help-desc="Pick a music track to play softly behind your video."
                className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-medium"
              >
                <Upload className="w-3 h-3" />
                <span>Pick</span>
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
                  className="min-h-[34px] w-8 rounded-lg text-zinc-400 hover:text-red-500 flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {bgmBuf && (
            <canvas
              ref={bgmCanvasRef}
              width={360}
              height={32}
              className="w-full h-8 rounded-lg bg-zinc-900 border border-zinc-800"
            />
          )}

          {bgm && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              <div className="w-28 shrink-0">
                <label className="block text-[11px] text-zinc-500 mb-1">
                  Music {Math.round((bgm.vol ?? 0.2) * 100)}%
                </label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={bgm.vol ?? 0.2}
                  onChange={(e) =>
                    updateProject((d) => {
                      if (d.audio.bgm) d.audio.bgm.vol = Number(e.target.value);
                    }, false)
                  }
                  className="w-full accent-blue-600"
                />
              </div>

              <button
                type="button"
                onClick={() =>
                  updateProject((d) => {
                    if (d.audio.bgm) d.audio.bgm.duck = d.audio.bgm.duck === false;
                  })
                }
                data-help-title="Auto-Lower Music for Voice"
                data-help-desc="Automatically softens the music whenever someone speaks so voices stay clear."
                className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 ${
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
                data-help-desc="Loops the music track if your video is longer than the song."
                className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 ${
                  bgm.loop !== false
                    ? 'bg-blue-600/15 border-blue-500/40 text-blue-600 dark:text-blue-400'
                    : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-500'
                }`}
              >
                Loop Music: {bgm.loop !== false ? 'ON' : 'OFF'}
              </button>
            </div>
          )}
        </div>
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
                    {ov.kind} · x:{Math.round(ov.x * 100)}% y:{Math.round(ov.y * 100)}% · {ov.start}s–{ov.end >= 900 ? 'end' : `${ov.end}s`}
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
                    className="w-8 h-8 rounded-lg text-zinc-400 hover:text-red-500 flex items-center justify-center"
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
