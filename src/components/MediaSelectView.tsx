import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Film,
  Image as ImageIcon,
  Maximize2,
  Music,
  Plus,
  Upload,
  X,
} from 'lucide-react';
import { AssetMeta } from '../types/studio';
import { useStudio } from '../hooks/useStudioStore';

type MediaFilter = 'all' | 'video' | 'image' | 'audio';

function fmtDur(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const MediaSelectView: React.FC = () => {
  const {
    assets,
    pickerMode,
    canGoForward,
    goBack,
    goForward,
    importFilesToLibrary,
    createProjectFromAssets,
    createBlankProjectAndEdit,
    appendAssetsToActiveProject,
  } = useStudio();

  const [filter, setFilter] = useState<MediaFilter>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);
  const [previewAsset, setPreviewAsset] = useState<AssetMeta | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    if (!previewAsset) {
      setPreviewUrl(null);
      return;
    }
    if (previewAsset.type === 'image' && previewAsset.thumbUrl) {
      setPreviewUrl(previewAsset.thumbUrl);
      return;
    }
    const url = URL.createObjectURL(previewAsset.blob);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [previewAsset]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const assetMap = useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets]);

  const filtered = useMemo(() => {
    if (filter === 'all') return assets;
    return assets.filter((a) => a.type === filter);
  }, [assets, filter]);

  const selectedAssets = useMemo(
    () => selectedIds.map((id) => assetMap.get(id)).filter((a): a is AssetMeta => Boolean(a)),
    [assetMap, selectedIds]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleImport = async (files: FileList | File[]) => {
    setImporting(true);
    try {
      const added = await importFilesToLibrary(files);
      if (added.length) {
        setSelectedIds((prev) => [...prev, ...added.map((a) => a.id).filter((id) => !prev.includes(id))]);
      }
    } finally {
      setImporting(false);
    }
  };

  const handleConfirm = () => {
    if (!selectedAssets.length) return;
    if (pickerMode === 'append') {
      appendAssetsToActiveProject(selectedAssets, true);
    } else {
      createProjectFromAssets(selectedAssets, { replaceHistory: true });
    }
  };

  return (
    <div
      className={`h-dvh w-full flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden ${
        dragOver ? 'ring-2 ring-inset ring-blue-500' : ''
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files?.length) handleImport(e.dataTransfer.files);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,video/*,audio/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) handleImport(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Top Navigation Bar with Back + Forward + Upload from Device */}
      <header className="h-12 shrink-0 px-3 sm:px-5 border-b border-zinc-200/80 dark:border-zinc-800/70 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={goBack}
            aria-label="Back"
            className="w-10 h-10 rounded-xl hover:bg-zinc-200/60 dark:hover:bg-zinc-900 text-zinc-800 dark:text-zinc-200 flex items-center justify-center transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          {canGoForward && (
            <button
              type="button"
              onClick={goForward}
              aria-label="Forward"
              className="w-9 h-9 rounded-xl hover:bg-zinc-200/60 dark:hover:bg-zinc-900 text-zinc-500 hover:text-zinc-900 dark:hover:text-white flex items-center justify-center transition-colors shrink-0"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          <h1 className="text-sm sm:text-base font-bold tracking-tight truncate ml-1">
            {pickerMode === 'append' ? 'Add Clips' : 'Select & Add'}
          </h1>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {pickerMode === 'new' && (
            <button
              type="button"
              onClick={() => createBlankProjectAndEdit({ replaceHistory: true })}
              className="min-h-[36px] px-3 rounded-xl bg-zinc-200/70 dark:bg-zinc-900 text-xs font-semibold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5"
            >
              <Film className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-400" />
              <span>Blank</span>
            </button>
          )}

          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[36px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{importing ? 'Loading…' : 'From Device'}</span>
          </button>
        </div>
      </header>

      {/* Media Type Underline Tabs (All / Video / Photo / Audio) */}
      <nav className="shrink-0 grid grid-cols-4 border-b border-zinc-200/80 dark:border-zinc-800/70 px-2 sm:px-5">
        {(
          [
            ['all', 'All'],
            ['video', 'Video'],
            ['image', 'Photo'],
            ['audio', 'Audio'],
          ] as Array<[MediaFilter, string]>
        ).map(([id, label]) => {
          const active = filter === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`min-h-[40px] text-xs font-semibold border-b-2 transition-colors ${
                active
                  ? 'border-blue-600 text-zinc-950 dark:text-white'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          );
        })}
      </nav>

      {/* Media Grid */}
      <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-2 sm:p-4">
        {filtered.length === 0 ? (
          <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-4 gap-3">
            <div className="w-12 h-12 rounded-2xl bg-zinc-200/70 dark:bg-zinc-900 flex items-center justify-center">
              <Plus className="w-6 h-6 text-blue-500" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold">
                {assets.length === 0 ? 'Add photos, videos, or music' : `No ${filter} files yet`}
              </p>
              <p className="text-xs text-zinc-500 max-w-xs">
                Tap From Device above or drop files anywhere here to select and order them for your timeline.
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[42px] px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Upload className="w-4 h-4" />
              <span>Choose Files</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-1.5 sm:gap-2.5 max-w-5xl mx-auto">
            {filtered.map((a) => {
              const order = selectedIds.indexOf(a.id);
              const isSelected = order >= 0;

              return (
                <div
                  key={a.id}
                  onClick={() => toggleSelect(a.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleSelect(a.id);
                    }
                  }}
                  aria-pressed={isSelected}
                  className={`relative aspect-square rounded-xl overflow-hidden bg-zinc-900 cursor-pointer select-none transition-colors ${
                    isSelected ? 'ring-2 ring-blue-500' : 'hover:opacity-95'
                  }`}
                >
                  {a.thumbUrl ? (
                    <img src={a.thumbUrl} alt={a.name} width={160} height={160} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-2 text-zinc-300 gap-1">
                      {a.type === 'audio' ? (
                        <Music className="w-6 h-6 text-amber-400" />
                      ) : a.type === 'video' ? (
                        <Film className="w-6 h-6 text-blue-400" />
                      ) : (
                        <ImageIcon className="w-6 h-6" />
                      )}
                      <span className="text-[10px] truncate w-full text-center px-1">{a.name}</span>
                    </div>
                  )}

                  {/* Top-right Numbered Selection Circle (like reference) */}
                  <span
                    className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold transition-colors ${
                      isSelected
                        ? 'bg-blue-600 text-white shadow'
                        : 'bg-black/45 border border-white/60 text-transparent'
                    }`}
                  >
                    {isSelected ? order + 1 : ''}
                  </span>

                  {/* Bottom bar: duration + preview trigger */}
                  <div className="absolute inset-x-0 bottom-0 p-1.5 bg-black/75 flex items-center justify-between">
                    <span className="font-mono-tabular text-[10px] font-semibold text-white">
                      {a.type === 'video' || a.type === 'audio' ? fmtDur(a.duration) : 'PHOTO'}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewAsset(a);
                      }}
                      aria-label={`Preview ${a.name}`}
                      className="w-6 h-6 rounded-md bg-black/50 text-white/90 hover:text-white flex items-center justify-center"
                    >
                      <Maximize2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Thumb-Zone Bottom Selection Bar (like reference: Selected footage: N | Next) */}
      <footer className="shrink-0 border-t border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 px-3 sm:px-5 py-2.5 pb-safe flex items-center justify-between gap-3">
        <div className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto no-scrollbar">
          <span className="text-xs sm:text-sm font-medium text-zinc-700 dark:text-zinc-200 whitespace-nowrap shrink-0">
            Selected footage: <strong className="font-mono-tabular">{selectedAssets.length}</strong>
          </span>
          {selectedAssets.map((a, idx) => (
            <button
              key={a.id}
              type="button"
              onClick={() => toggleSelect(a.id)}
              title={`Tap to unselect ${a.name}`}
              className="relative w-9 h-9 rounded-lg overflow-hidden bg-zinc-900 shrink-0 ring-1 ring-white/15"
            >
              {a.thumbUrl ? (
                <img src={a.thumbUrl} alt={a.name} width={160} height={160} loading="lazy" decoding="async" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-zinc-400">
                  <Music className="w-3.5 h-3.5" />
                </div>
              )}
              <span className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-black/75 text-white text-[9px] flex items-center justify-center">
                {idx + 1}
              </span>
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={!selectedAssets.length}
          onClick={handleConfirm}
          className="min-h-[42px] px-5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <span>{pickerMode === 'append' ? 'Add' : 'Next'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </footer>

      {/* Quick Asset Lightbox Preview */}
      {previewAsset && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex flex-col items-center justify-center p-4"
          onClick={() => setPreviewAsset(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden flex flex-col"
          >
            <div className="flex items-center justify-between px-3 py-2 border-b border-zinc-800 text-xs text-zinc-200">
              <span className="truncate font-medium">{previewAsset.name}</span>
              <button
                type="button"
                onClick={() => setPreviewAsset(null)}
                className="w-8 h-8 rounded-lg hover:bg-zinc-900 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-black flex items-center justify-center max-h-[60dvh]">
              {previewUrl && previewAsset.type === 'video' ? (
                <video
                  src={previewUrl}
                  controls
                  autoPlay
                  playsInline
                  className="max-h-[55dvh] rounded-lg"
                />
              ) : previewUrl && previewAsset.type === 'audio' ? (
                <audio src={previewUrl} controls className="w-full" />
              ) : previewUrl ? (
                <img
                  src={previewUrl}
                  alt={previewAsset.name}
                  width={720}
                  height={405}
                  decoding="async"
                  className="max-h-[55dvh] rounded-lg object-contain"
                />
              ) : null}
            </div>
            <div className="p-3 flex justify-end border-t border-zinc-800">
              <button
                type="button"
                onClick={() => {
                  if (!selectedIds.includes(previewAsset.id)) toggleSelect(previewAsset.id);
                  setPreviewAsset(null);
                }}
                className="min-h-[38px] px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{selectedIds.includes(previewAsset.id) ? 'Selected' : 'Select Clip'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
