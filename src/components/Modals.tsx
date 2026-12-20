import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  History,
  Keyboard,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { OverlayAnim, OverlayKind } from '../types/studio';
import { extractJsonPayload } from '../engine/aiBridge';
import { DEFAULT_TEXT_FONT, TEXT_FONT_GROUPS, TEXT_FONTS, resolveFontCss } from '../engine/fonts';
import { emptyProject } from '../engine/renderer';
import { DEFAULT_VAULT } from '../engine/sandboxFx';
import { formatTC, useStudio } from '../hooks/useStudioStore';

export const Modals: React.FC = () => {
  const {
    project,
    fxVault,
    assets,
    spans,
    totalDuration,
    activeModal,
    selectedOverlayId,
    editingCustomFxId,
    undoCount,
    savedBlocks,
    snapshots,
    exportResult,
    setActiveModal,
    setSelectedTrackId,
    updateProject,
    replaceProject,
    useAssetFromPool,
    purgeUnusedMedia,
    applyAiJsonText,
    saveReusableBlock,
    deleteReusableBlock,
    saveCustomFx,
    restoreSnapshot,
    saveSnapshotNow,
    copyRawText,
    toggleTheme,
    seek,
    togglePlay,
    notify,
  } = useStudio();

  // Paste AI state
  const [pasteBox, setPasteBox] = useState('');
  const [blockName, setBlockName] = useState('');
  const [showSaveBlock, setShowSaveBlock] = useState(false);

  // Custom FX state
  const [cfxId, setCfxId] = useState('royalRain');
  const [cfxParams, setCfxParams] = useState('{"count":35,"speed":240}');
  const [cfxCode, setCfxCode] = useState(
    "ctx.strokeStyle='rgba(147,197,253,.45)';ctx.lineWidth=2;for(let i=0;i<params.count;i++){const x=rand()*width,y=(rand()*height+t*params.speed)%height;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-4,y+18);ctx.stroke();}"
  );

  // JSON Inspector state
  const [jsonSection, setJsonSection] = useState<string | null>(null);
  const [jsonText, setJsonText] = useState('');
  const [jsonValid, setJsonValid] = useState(true);
  const [confirmWipe, setConfirmWipe] = useState(false);

  // Command Palette state
  const [cmdQuery, setCmdQuery] = useState('');

  // Rename state
  const [renameVal, setRenameVal] = useState('');
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!activeModal) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveModal(null);
        return;
      }
      if (e.key !== 'Tab') return;
      const root = dialogRef.current;
      if (!root) return;
      const focusable = root.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const t = window.setTimeout(() => {
      if (dialogRef.current && !dialogRef.current.contains(document.activeElement)) dialogRef.current.focus();
    }, 0);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [activeModal, setActiveModal]);

  useEffect(() => {
    if (activeModal === 'pasteAi') {
      setPasteBox('');
      setShowSaveBlock(false);
      setBlockName(`Block ${savedBlocks.length + 1}`);
    } else if (activeModal === 'customFx') {
      if (editingCustomFxId && (fxVault[editingCustomFxId] || DEFAULT_VAULT[editingCustomFxId])) {
        const def = fxVault[editingCustomFxId] || DEFAULT_VAULT[editingCustomFxId];
        setCfxId(editingCustomFxId);
        setCfxParams(JSON.stringify(def.params || {}));
        setCfxCode(def.code || '');
      } else {
        setCfxId('royalRain');
        setCfxParams('{"count":35,"speed":240}');
        setCfxCode(
          "ctx.strokeStyle='rgba(147,197,253,.45)';ctx.lineWidth=2;for(let i=0;i<params.count;i++){const x=rand()*width,y=(rand()*height+t*params.speed)%height;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-4,y+18);ctx.stroke();}"
        );
      }
    } else if (activeModal === 'json') {
      setJsonSection(null);
      setConfirmWipe(false);
    } else if (activeModal === 'palette') {
      setCmdQuery('');
    } else if (activeModal === 'rename') {
      setRenameVal(project.meta.title || '');
    }
  }, [activeModal, editingCustomFxId, fxVault, project.meta.title, savedBlocks.length]);

  if (!activeModal) return null;

  const close = () => setActiveModal(null);

  const overlay = project.overlays.find((o) => o.id === selectedOverlayId);

  const jsonTargets = [
    {
      key: 'project',
      name: 'Whole Project',
      info: `${project.tracks.length} clips`,
      get: () => project,
      set: (v: unknown) => replaceProject(Object.assign(emptyProject(), v)),
    },
    {
      key: 'tracks',
      name: 'Tracks',
      info: `${project.tracks.length} items`,
      get: () => project.tracks,
      set: (v: unknown) => {
        if (!Array.isArray(v)) throw new Error('Tracks must be an array');
        updateProject((d) => {
          d.tracks = v;
        });
      },
    },
    {
      key: 'captions',
      name: 'Captions',
      info: `${project.captions.items.length} lines`,
      get: () => project.captions,
      set: (v: unknown) =>
        updateProject((d) => {
          d.captions = Object.assign(emptyProject().captions, v);
        }),
    },
    {
      key: 'overlays',
      name: 'Overlays',
      info: `${project.overlays.length} items`,
      get: () => project.overlays,
      set: (v: unknown) => {
        if (!Array.isArray(v)) throw new Error('Overlays must be an array');
        updateProject((d) => {
          d.overlays = v;
        });
      },
    },
    {
      key: 'customFx',
      name: 'Custom FX',
      info: `${Object.keys(project.customFx || {}).length} effects`,
      get: () => project.customFx || {},
      set: (v: unknown) =>
        updateProject((d) => {
          d.customFx = (v as typeof d.customFx) || {};
        }),
    },
    {
      key: 'meta',
      name: 'Settings',
      info: `${project.meta.ratio}, ${project.meta.res}`,
      get: () => project.meta,
      set: (v: unknown) =>
        updateProject((d) => {
          d.meta = Object.assign(emptyProject().meta, v);
        }),
    },
  ];

  // Health check items
  const getHealthItems = () => {
    const issues: Array<{ level: 'ok' | 'warn' | 'bad'; text: string }> = [];
    if (!project.tracks.length) issues.push({ level: 'bad', text: 'Timeline is empty. Add photos, videos, or a title card.' });
    spans.forEach((s) => {
      if (s.dur < 0.4) issues.push({ level: 'warn', text: `Clip ${s.index + 1} is ${s.dur.toFixed(2)}s, which may flash by.` });
    });
    if (project.meta.ratio === '9:16' && totalDuration > 90) {
      issues.push({ level: 'warn', text: `Duration is ${formatTC(totalDuration)}. Reels/Shorts often cap at 90s.` });
    }
    if (totalDuration > 180 && project.meta.res === '1080p') {
      issues.push({ level: 'warn', text: 'Longer 1080p renders can strain mobile memory; consider 720p.' });
    }
    const caps = project.captions.items || [];
    if (caps.some((c) => c.end <= c.start)) issues.push({ level: 'bad', text: 'A caption ends before it starts.' });
    if (caps.some((c) => c.start > totalDuration + 0.05)) {
      issues.push({ level: 'warn', text: 'Some captions start after the timeline ends.' });
    }
    if (!project.audio.voice && !project.audio.bgm) {
      issues.push({ level: 'warn', text: 'No voiceover or background music added.' });
    }
    if (!caps.length) issues.push({ level: 'warn', text: 'No captions yet; most mobile viewers watch muted.' });
    if (!issues.length) issues.push({ level: 'ok', text: 'All checks passed. Ready to export.' });
    return issues;
  };

  const commands = [
    { label: 'Play / Pause', action: () => togglePlay() },
    { label: 'Check Project Health', action: () => setActiveModal('health') },
    { label: 'Project Statistics', action: () => setActiveModal('stats') },
    { label: 'Recover Earlier Snapshot', action: () => setActiveModal('snapshots') },
    { label: 'Save Snapshot Now', action: () => { saveSnapshotNow(); notify('Saved recovery snapshot'); } },
    { label: 'Rename Project', action: () => setActiveModal('rename') },
    { label: 'Inspect Project JSON', action: () => setActiveModal('json') },
    { label: 'Toggle Light / Dark Theme', action: () => toggleTheme() },
    { label: 'Keyboard Shortcuts', action: () => setActiveModal('shortcuts') },
    ...spans.map((s) => ({
      label: `Jump to Clip ${s.index + 1}: ${s.track.label}`,
      action: () => seek(s.start + 0.01),
    })),
  ];

  const filteredCommands = commands
    .filter((c) => !cmdQuery.trim() || c.label.toLowerCase().includes(cmdQuery.toLowerCase()))
    .slice(0, 8);

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/60 overscroll-contain flex items-end sm:items-center justify-center sm:p-4"
      onClick={close}
      role="dialog"
      aria-modal="true"
      aria-label="Videen dialog"
      onKeyDown={(e) => {
        if (e.key === 'Escape') close();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[88dvh] bg-white dark:bg-zinc-950 border-t sm:border border-zinc-200 dark:border-zinc-800 rounded-t-2xl sm:rounded-2xl shadow-lg flex flex-col overflow-hidden focus:outline-none"
      >
        <div className="sm:hidden flex justify-center pt-2">
          <div className="w-9 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700" />
        </div>

        {/* MEDIA POOL */}
        {activeModal === 'pool' && (
          <>
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-sm font-semibold">Media Pool ({assets.length})</h3>
              <button type="button" onClick={close} aria-label="Close dialog" className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2.5 overflow-y-auto studio-scroll pb-safe">
              {assets.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4 text-center">No uploaded media files yet.</p>
              ) : (
                assets.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{a.name}</p>
                      <p className="text-[11px] text-zinc-500 font-mono-tabular">
                        {a.type}, {(a.blob.size / 1048576).toFixed(2)} MB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        useAssetFromPool(a);
                        close();
                      }}
                      className="min-h-[34px] px-3 rounded-lg bg-blue-600 text-white text-xs font-semibold shrink-0"
                    >
                      Add
                    </button>
                  </div>
                ))
              )}
              {assets.length > 0 && (
                <button
                  type="button"
                  onClick={purgeUnusedMedia}
                  className="w-full min-h-[40px] rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-semibold"
                >
                  Delete Unused Media
                </button>
              )}
            </div>
          </>
        )}

        {/* OVERLAY EDITOR */}
        {activeModal === 'overlay' && overlay && (
          <>
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-sm font-semibold">Edit Overlay</h3>
              <button type="button" onClick={close} className="min-h-[34px] px-3 rounded-lg bg-blue-600 text-white text-xs font-semibold">
                Done
              </button>
            </div>
            <div className="p-4 space-y-3 overflow-y-auto studio-scroll pb-safe">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs text-zinc-500 mb-1">Style</label>
                  <select
                    value={overlay.kind}
                    onChange={(e) =>
                      updateProject((d) => {
                        const o = d.overlays.find((x) => x.id === overlay.id);
                        if (o) o.kind = e.target.value as OverlayKind;
                      })
                    }
                    className="w-full h-10 px-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                  >
                    <option value="headline">Headline</option>
                    <option value="editorial">Editorial Card</option>
                    <option value="lower3rd">Lower-Third</option>
                    <option value="pill">Tag Pill</option>
                    <option value="watermark">Watermark</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-zinc-500 mb-1">Motion</label>
                  <select
                    value={overlay.anim || 'springLand'}
                    onChange={(e) =>
                      updateProject((d) => {
                        const o = d.overlays.find((x) => x.id === overlay.id);
                        if (o) o.anim = e.target.value as OverlayAnim;
                      })
                    }
                    className="w-full h-10 px-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                  >
                    <option value="springLand">Spring Land</option>
                    <option value="maskSlide">Mask Slide</option>
                    <option value="kineticPop">Kinetic Pop</option>
                    <option value="glide">Glide</option>
                    <option value="fade">Fade</option>
                    <option value="none">None</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-zinc-500 mb-1">Size</label>
                  <input
                    type="number"
                    min={overlay.kind === 'watermark' ? 16 : 26}
                    max={overlay.kind === 'watermark' ? 44 : 84}
                    value={overlay.size}
                    onChange={(e) =>
                      updateProject((d) => {
                        const o = d.overlays.find((x) => x.id === overlay.id);
                        if (o) {
                          const lo = o.kind === 'watermark' ? 16 : 26;
                          const hi = o.kind === 'watermark' ? 44 : 84;
                          o.size = Math.max(lo, Math.min(hi, Number(e.target.value) || 38));
                        }
                      })
                    }
                    className="w-full h-10 px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-500 mb-1">Headline Text</label>
                <input
                  type="text"
                  value={overlay.text}
                  onChange={(e) =>
                    updateProject((d) => {
                      const o = d.overlays.find((x) => x.id === overlay.id);
                      if (o) o.text = e.target.value;
                    }, false)
                  }
                  className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
                />
              </div>

              {overlay.kind !== 'watermark' && (
                <div>
                  <label className="block text-xs text-zinc-500 mb-1">Subtext (optional)</label>
                  <input
                    type="text"
                    value={overlay.subtext || ''}
                    onChange={(e) =>
                      updateProject((d) => {
                        const o = d.overlays.find((x) => x.id === overlay.id);
                        if (o) o.subtext = e.target.value;
                      }, false)
                    }
                    placeholder="Supporting editorial line…"
                    className="w-full h-9 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                  />
                </div>
              )}

              <div>
                <label htmlFor="overlay-font-select" className="block text-xs text-zinc-500 mb-1">
                  Font
                </label>
                <select
                  id="overlay-font-select"
                  name="overlay-font-select"
                  value={resolveFontCss(overlay.font || DEFAULT_TEXT_FONT)}
                  style={{ fontFamily: resolveFontCss(overlay.font || DEFAULT_TEXT_FONT) }}
                  onChange={(e) =>
                    updateProject((d) => {
                      const o = d.overlays.find((x) => x.id === overlay.id);
                      if (o) o.font = e.target.value;
                    })
                  }
                  className="w-full h-10 px-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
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

              <div className="grid grid-cols-4 gap-2">
                {(['x', 'y', 'start', 'end'] as const).map((k) => (
                  <div key={k}>
                    <label className="block text-xs text-zinc-600 dark:text-zinc-400 mb-1">{k}</label>
                    <input
                      type="number"
                      step={k === 'x' || k === 'y' ? 0.02 : 0.1}
                      value={overlay[k]}
                      onChange={(e) =>
                        updateProject((d) => {
                          const o = d.overlays.find((x) => x.id === overlay.id);
                          if (o) o[k] = Number(e.target.value) || 0;
                        })
                      }
                      className="w-full h-9 px-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs text-zinc-500 mb-1">Text Color</label>
                  <input
                    type="color"
                    value={overlay.color}
                    onChange={(e) =>
                      updateProject((d) => {
                        const o = d.overlays.find((x) => x.id === overlay.id);
                        if (o) o.color = e.target.value;
                      }, false)
                    }
                    className="w-full h-10 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-500 mb-1">Background</label>
                  <input
                    type="color"
                    value={overlay.bg}
                    onChange={(e) =>
                      updateProject((d) => {
                        const o = d.overlays.find((x) => x.id === overlay.id);
                        if (o) o.bg = e.target.value;
                      }, false)
                    }
                    className="w-full h-10 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </>
        )}

        {/* PASTE AI REPLY */}
        {activeModal === 'pasteAi' && (
          <>
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-sm font-semibold">Paste AI JSON Reply</h3>
              <button type="button" onClick={close} aria-label="Close dialog" className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 overflow-y-auto studio-scroll pb-safe">
              <textarea
                rows={7}
                value={pasteBox}
                onChange={(e) => setPasteBox(e.target.value)}
                onPaste={(e) => {
                  const text = e.clipboardData.getData('text');
                  setTimeout(() => {
                    try {
                      extractJsonPayload(text);
                      if (applyAiJsonText(text)) close();
                    } catch {}
                  }, 60);
                }}
                placeholder='{ "summary": "...", "ops": [ ... ] }'
                className="w-full p-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      setPasteBox(await navigator.clipboard.readText());
                    } catch {
                      notify('Clipboard blocked; paste manually', true);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Read Clipboard</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (applyAiJsonText(pasteBox)) close();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-xl bg-blue-600 text-white text-xs font-semibold"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Validate &amp; Apply</span>
                </button>
              </div>

              {!showSaveBlock ? (
                <button
                  type="button"
                  onClick={() => setShowSaveBlock(true)}
                  className="w-full min-h-[38px] rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium"
                >
                  Save as Reusable Block
                </button>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={blockName}
                    onChange={(e) => setBlockName(e.target.value)}
                    placeholder="Block name"
                    className="flex-1 h-10 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!pasteBox.trim() || !blockName.trim()) return;
                      saveReusableBlock(blockName.trim(), pasteBox.trim());
                      setShowSaveBlock(false);
                    }}
                    className="px-4 h-10 rounded-xl bg-blue-600 text-white text-xs font-semibold"
                  >
                    Save
                  </button>
                </div>
              )}
            </div>
          </>
        )}

        {/* CUSTOM JS FX */}
        {activeModal === 'customFx' && (
          <>
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-sm font-semibold">Sandboxed Canvas2D FX</h3>
              <button type="button" onClick={close} aria-label="Close dialog" className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 overflow-y-auto studio-scroll pb-safe">
              <p className="text-xs text-zinc-500">
                Runs in an isolated OffscreenCanvas Worker (250ms timeout). Vars:{' '}
                <code className="font-mono-tabular">ctx, width, height, t, localT, progress, frame, seed, params, rand(), clamp(), lerp()</code>
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs text-zinc-500 mb-1">Effect ID</label>
                  <input
                    type="text"
                    value={cfxId}
                    onChange={(e) => setCfxId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-500 mb-1">Params JSON</label>
                  <input
                    type="text"
                    value={cfxParams}
                    onChange={(e) => setCfxParams(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-zinc-500 mb-1">Canvas2D Body</label>
                <textarea
                  rows={6}
                  value={cfxCode}
                  onChange={(e) => setCfxCode(e.target.value)}
                  className="w-full p-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  const id = cfxId.trim().replace(/[^a-zA-Z0-9_]/g, '');
                  if (!id) return notify('Valid alphanumeric ID required', true);
                  let params: Record<string, number> = {};
                  try {
                    params = JSON.parse(cfxParams || '{}');
                  } catch {
                    return notify('Invalid Params JSON', true);
                  }
                  if (!cfxCode.trim()) return notify('JS code required', true);
                  saveCustomFx(id, params, cfxCode.trim());
                  close();
                }}
                className="w-full min-h-[42px] rounded-xl bg-blue-600 text-white text-xs font-semibold"
              >
                Save &amp; Apply Effect
              </button>
            </div>
          </>
        )}

        {/* JSON INSPECTOR */}
        {activeModal === 'json' && (
          <>
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-sm font-semibold">{jsonSection ? `Edit ${jsonSection}` : 'Project JSON Inspector'}</h3>
              <button type="button" onClick={close} aria-label="Close dialog" className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 overflow-y-auto studio-scroll pb-safe">
              {!jsonSection ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    {jsonTargets.map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => {
                          setJsonSection(t.key);
                          setJsonText(JSON.stringify(t.get(), null, 2));
                          setJsonValid(true);
                        }}
                        className="text-left p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-blue-500/40"
                      >
                        <div className="text-xs font-semibold">{t.name}</div>
                        <div className="text-[11px] text-zinc-500 font-mono-tabular mt-0.5">{t.info}</div>
                      </button>
                    ))}
                  </div>

                  {savedBlocks.length > 0 && (
                    <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                      <p className="text-xs font-semibold text-zinc-500">Saved JSON Blocks</p>
                      {savedBlocks.map((bk, idx) => (
                        <div
                          key={`${bk.name}-${idx}`}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
                        >
                          <span className="text-xs font-medium truncate">{bk.name}</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                if (applyAiJsonText(bk.text)) close();
                              }}
                              className="px-3 py-1 rounded-lg bg-blue-600 text-white text-xs font-semibold"
                            >
                              Apply
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteReusableBlock(idx)}
                              className="p-1.5 text-zinc-400 hover:text-red-500"
                              aria-label="Delete block"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="pt-2">
                    {!confirmWipe ? (
                      <button
                        type="button"
                        onClick={() => setConfirmWipe(true)}
                        className="w-full min-h-[40px] rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-semibold"
                      >
                        Wipe Project
                      </button>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            replaceProject(emptyProject());
                            setSelectedTrackId(null);
                            setConfirmWipe(false);
                            notify('Wiped project');
                          }}
                          className="min-h-[40px] rounded-xl bg-red-600 text-white text-xs font-semibold"
                        >
                          Confirm Wipe
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmWipe(false)}
                          className="min-h-[40px] rounded-xl bg-zinc-200 dark:bg-zinc-800 text-xs font-medium"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between text-xs">
                    <span className={jsonValid ? 'text-emerald-500 font-medium' : 'text-red-500 font-medium'}>
                      {jsonValid ? 'Valid JSON' : 'Syntax error'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          setJsonText(JSON.stringify(JSON.parse(jsonText), null, 2));
                        } catch {
                          notify('Fix JSON syntax first', true);
                        }
                      }}
                      className="text-blue-500 font-medium"
                    >
                      Format
                    </button>
                  </div>
                  <textarea
                    rows={10}
                    value={jsonText}
                    onChange={(e) => {
                      setJsonText(e.target.value);
                      try {
                        JSON.parse(e.target.value);
                        setJsonValid(true);
                      } catch {
                        setJsonValid(false);
                      }
                    }}
                    className="w-full p-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono-tabular"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyRawText(jsonText);
                        if (ok) notify('Copied JSON');
                      }}
                      className="min-h-[38px] rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium inline-flex items-center justify-center gap-1"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setJsonSection(null)}
                      className="min-h-[38px] rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          const parsed = JSON.parse(jsonText);
                          const target = jsonTargets.find((t) => t.key === jsonSection);
                          target?.set(parsed);
                          setJsonSection(null);
                          notify('Saved JSON changes');
                        } catch (e: unknown) {
                          notify((e as Error)?.message || 'Invalid JSON', true);
                        }
                      }}
                      className="min-h-[38px] rounded-xl bg-blue-600 text-white text-xs font-semibold"
                    >
                      Save
                    </button>
                  </div>
                </>
              )}
            </div>
          </>
        )}

        {/* EXPORT DONE */}
        {activeModal === 'exportDone' && exportResult && (
          <>
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-sm font-semibold">Export Complete</h3>
              <button type="button" onClick={close} aria-label="Close dialog" className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 overflow-y-auto studio-scroll pb-safe">
              <video
                src={exportResult.url}
                controls
                playsInline
                className="w-full max-h-[40dvh] rounded-xl bg-black"
              />
              <p className="text-xs font-mono-tabular text-zinc-500 text-center">{exportResult.metaText}</p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={async () => {
                    if (navigator.canShare?.({ files: [exportResult.file] })) {
                      try {
                        await navigator.share({ files: [exportResult.file], title: project.meta.title || 'Videen' });
                        return;
                      } catch {}
                    }
                    const a = document.createElement('a');
                    a.href = exportResult.url;
                    a.download = exportResult.file.name;
                    a.click();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl bg-blue-600 text-white text-xs font-semibold"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Save / Share</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const a = document.createElement('a');
                    a.href = exportResult.url;
                    a.download = exportResult.file.name;
                    a.click();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold"
                >
                  <Download className="w-4 h-4" />
                  <span>Download</span>
                </button>
              </div>
            </div>
          </>
        )}

        {/* COMMAND PALETTE */}
        {activeModal === 'palette' && (
          <div className="p-3 space-y-2">
            <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2">
              <input
                type="text"
                autoFocus
                aria-label="Search commands or clips"
                name="commandSearch"
                autoComplete="off"
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Type a command or clip…"
                className="flex-1 h-10 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              />
              <button type="button" onClick={close} aria-label="Close dialog" className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-900 max-h-[52dvh] overflow-y-auto studio-scroll">
              {filteredCommands.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => {
                    close();
                    setTimeout(c.action, 0);
                  }}
                  className="w-full text-left px-3 py-2.5 text-sm text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-lg"
                >
                  {c.label}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
              <button type="button" onClick={() => setActiveModal('health')} className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-white">
                <Activity className="w-3.5 h-3.5" /> Health
              </button>
              <button type="button" onClick={() => setActiveModal('stats')} className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-white">
                <BarChart3 className="w-3.5 h-3.5" /> Stats
              </button>
              <button type="button" onClick={() => setActiveModal('snapshots')} className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-white">
                <History className="w-3.5 h-3.5" /> Snapshots
              </button>
              <button type="button" onClick={() => setActiveModal('shortcuts')} className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-white">
                <Keyboard className="w-3.5 h-3.5" /> Keys
              </button>
            </div>
          </div>
        )}

        {/* HEALTH CHECK */}
        {activeModal === 'health' && (
          <>
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-sm font-semibold">Project Health Check</h3>
              <button type="button" onClick={close} aria-label="Close dialog" className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2 overflow-y-auto studio-scroll pb-safe">
              {getHealthItems().map((it, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-xl text-xs border ${
                    it.level === 'bad'
                      ? 'bg-red-500/10 border-red-500/30 text-red-500'
                      : it.level === 'warn'
                      ? 'bg-amber-500/10 border-amber-500/30 text-amber-500'
                      : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
                  }`}
                >
                  <span className="font-semibold mr-2">
                    {it.level === 'ok' ? 'OK' : it.level === 'bad' ? 'Fix' : 'Note'}
                  </span>
                  {it.text}
                </div>
              ))}
            </div>
          </>
        )}

        {/* STATS */}
        {activeModal === 'stats' && (
          <>
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-sm font-semibold">Project Statistics</h3>
              <button type="button" onClick={close} aria-label="Close dialog" className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 divide-y divide-zinc-200 dark:divide-zinc-800 text-xs pb-safe">
              {[
                ['Clips', spans.length],
                ['Total Duration', formatTC(totalDuration)],
                ['Captions', project.captions.items.length],
                ['Overlays', project.overlays.length],
                ['Format', `${project.meta.ratio}, ${project.meta.res}, ${project.meta.fps} fps`],
                ['Undo History', `${undoCount} step(s)`],
              ].map(([k, v]) => (
                <div key={String(k)} className="flex items-center justify-between py-2.5">
                  <span className="text-zinc-500">{k}</span>
                  <span className="font-mono-tabular font-semibold">{v}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {/* SNAPSHOTS */}
        {activeModal === 'snapshots' && (
          <>
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-sm font-semibold">Recovery Snapshots</h3>
              <button type="button" onClick={close} aria-label="Close dialog" className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2.5 overflow-y-auto studio-scroll pb-safe">
              <button
                type="button"
                onClick={() => {
                  saveSnapshotNow();
                  notify('Saved snapshot');
                }}
                className="w-full min-h-[40px] rounded-xl bg-blue-600 text-white text-xs font-semibold"
              >
                Save Snapshot Now
              </button>
              {snapshots.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-3">No snapshots saved yet.</p>
              ) : (
                snapshots.map((s, i) => (
                  <div
                    key={s.t + i}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
                  >
                    <div>
                      <p className="text-xs font-semibold">{s.title}</p>
                      <p className="text-[11px] text-zinc-500 font-mono-tabular">
                        {s.clips} clips, {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(s.t))}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        restoreSnapshot(s);
                        close();
                      }}
                      className="min-h-[34px] px-3 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-xs font-semibold"
                    >
                      Restore
                    </button>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {/* SHORTCUTS */}
        {activeModal === 'shortcuts' && (
          <>
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-sm font-semibold">Keyboard Shortcuts</h3>
              <button type="button" onClick={close} aria-label="Close dialog" className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 divide-y divide-zinc-200 dark:divide-zinc-800 text-xs pb-safe">
              {[
                ['Space / K', 'Play or pause'],
                ['J / L', 'Jump back / forward 1s'],
                ['← / →', 'Step 0.1s'],
                ['[ / ]', 'Previous / next clip'],
                ['S', 'Split clip at playhead'],
                ['Z', 'Toggle focus monitor'],
                ['⌘K / Ctrl+K', 'Command palette'],
                ['⌘Z / Ctrl+Z', 'Undo (Shift for Redo)'],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between py-2">
                  <span className="text-zinc-500">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 font-mono-tabular font-semibold">
                    {k}
                  </kbd>
                </div>
              ))}
            </div>
          </>
        )}

        {/* RENAME */}
        {activeModal === 'rename' && (
          <>
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-sm font-semibold">Rename Project</h3>
              <button type="button" onClick={close} aria-label="Close dialog" className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 pb-safe">
              <input
                type="text"
                autoFocus
                maxLength={60}
                value={renameVal}
                onChange={(e) => setRenameVal(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    updateProject((d) => {
                      d.meta.title = renameVal.trim() || 'Videen';
                    });
                    close();
                  }
                }}
                className="w-full h-11 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  updateProject((d) => {
                    d.meta.title = renameVal.trim() || 'Videen';
                  });
                  close();
                }}
                className="w-full min-h-[42px] rounded-xl bg-blue-600 text-white text-xs font-semibold"
              >
                Save Name
              </button>
            </div>
          </>
        )}

        {/* iOS INSTALL GUIDE */}
        {activeModal === 'iosInstall' && (
          <>
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-sm font-semibold">Install on iPhone or iPad</h3>
              <button type="button" onClick={close} aria-label="Close dialog" className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-sm text-zinc-700 dark:text-zinc-300 pb-safe">
              <p>
                1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.
              </p>
              <p>
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
              <p className="text-xs text-zinc-500">
                Videen launches full-screen and works completely offline once cached.
              </p>
              <button
                type="button"
                onClick={close}
                className="w-full min-h-[42px] rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold"
              >
                Got it
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
