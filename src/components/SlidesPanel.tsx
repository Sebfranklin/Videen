import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  Film,
  ImagePlus,
  Plus,
  Trash2,
} from 'lucide-react';
import { useStudio } from '../hooks/useStudioStore';
import { detectClosestSlideFormat } from '../engine/mediaRatio';
import {
  MAX_SLIDES_PER_DECK,
  SLIDE_FORMATS,
  SLIDE_FORMAT_LIST,
  STARTER_LOOKS,
  SlideBgKind,
  SlideFontFamily,
  SlideFormatId,
  SlideItem,
  SlideLayout,
  SlideLookId,
  SlideMotif,
  createBlankSlide,
  createStarterSlideDeck,
  duplicateSlide,
  safeImageDataUrl,
  wcagContrastRatio,
} from '../engine/slideDeck';
import {
  exportCarouselAsGifBlob,
  exportSlideAsGifBlob,
  exportSlideAsJpgBlob,
  exportSlideAsPngBlob,
  exportSlideAsSvgBlob,
  exportStoryboardHtml,
  renderSlideToSvg,
} from '../engine/slideExport';

interface ExportedAsset {
  id: string;
  name: string;
  url: string;
  formatLabel: string;
  sizeKb: number;
}

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function triggerDownload(url: string, filename: string): void {
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch {
    // Fallback inline gallery lets users right-click or long-press save
  }
}

export const SlidesPanel: React.FC = () => {
  const {
    slideDeck,
    setSlideDeck,
    importSlidesToTimeline,
    loadSlidesAsEditableTracks,
    sendAiPrompt,
    openEditorPanel,
    aiBusy,
    notify,
  } = useStudio();

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [showSafeMargins, setShowSafeMargins] = useState(false);
  const [exportScale, setExportScale] = useState<1 | 2>(2);
  const [jpgQuality, setJpgQuality] = useState(0.92);
  const [gifDelayMs, setGifDelayMs] = useState(1800);
  const [busyExport, setBusyExport] = useState<string | null>(null);
  const [exports, setExports] = useState<ExportedAsset[]>([]);
  const [aiBrief, setAiBrief] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [importingToTimeline, setImportingToTimeline] = useState(false);
  const exportsRef = useRef<ExportedAsset[]>([]);
  exportsRef.current = exports;

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      exportsRef.current.forEach((item) => URL.revokeObjectURL(item.url));
    };
  }, []);

  const safeIndex = Math.min(Math.max(0, selectedIndex), Math.max(0, slideDeck.slides.length - 1));
  const activeSlide = slideDeck.slides[safeIndex] || slideDeck.slides[0];
  const spec = SLIDE_FORMATS[slideDeck.format];
  const isApproved = slideDeck.status === 'approved';
  const isThumb = slideDeck.format === '16:9';

  const contrastRatio = useMemo(
    () => (activeSlide ? wcagContrastRatio(activeSlide.ink, activeSlide.bg1) : 21),
    [activeSlide]
  );
  const passesBodyAA = contrastRatio >= 4.5;
  const passesLargeAA = contrastRatio >= 3.0;

  const slidePreviews = useMemo(
    () =>
      slideDeck.slides.map((s) =>
        svgToDataUrl(renderSlideToSvg(s, slideDeck, { showSafeMargins }))
      ),
    [slideDeck, showSafeMargins]
  );

  const updateDeck = (patch: Partial<typeof slideDeck>) => {
    setSlideDeck((prev) => ({
      ...prev,
      ...patch,
      updatedAt: Date.now(),
    }));
  };

  const updateSlide = (idx: number, patch: Partial<SlideItem>) => {
    setSlideDeck((prev) => {
      const slides = prev.slides.map((s, i) => (i === idx ? { ...s, ...patch } : s));
      return {
        ...prev,
        slides,
        updatedAt: Date.now(),
      };
    });
  };

  const handleFormatChange = (format: SlideFormatId) => {
    setSlideDeck((prev) => ({
      ...prev,
      format,
      status: 'storyboard',
      slides: prev.slides.map((s) =>
        format === '16:9'
          ? { ...s, layout: 'thumbnail', showSwipeCue: false }
          : {
              ...s,
              layout: s.layout === 'thumbnail' ? 'poster' : s.layout,
            }
      ),
      updatedAt: Date.now(),
    }));
  };

  const handleApplyStarterLook = (lookId: SlideLookId) => {
    const next = createStarterSlideDeck(lookId, slideDeck.format);
    setSlideDeck(next);
    setSelectedIndex(0);
    setConfirmDeleteId(null);
    notify(`Loaded ${next.lookName} starter deck`);
  };

  const handleAddSlide = () => {
    if (slideDeck.slides.length >= MAX_SLIDES_PER_DECK) {
      notify(`Maximum ${MAX_SLIDES_PER_DECK} slides per carousel`, true);
      return;
    }
    const created = createBlankSlide(slideDeck, slideDeck.slides.length);
    setSlideDeck((prev) => ({
      ...prev,
      status: 'storyboard',
      slides: [...prev.slides, created],
      updatedAt: Date.now(),
    }));
    setSelectedIndex(slideDeck.slides.length);
  };

  const handleDuplicateSlide = (idx: number) => {
    if (slideDeck.slides.length >= MAX_SLIDES_PER_DECK) {
      notify(`Maximum ${MAX_SLIDES_PER_DECK} slides per carousel`, true);
      return;
    }
    const source = slideDeck.slides[idx];
    if (!source) return;
    const copy = duplicateSlide(source, idx + 1);
    setSlideDeck((prev) => ({
      ...prev,
      status: 'storyboard',
      slides: [...prev.slides.slice(0, idx + 1), copy, ...prev.slides.slice(idx + 1)],
      updatedAt: Date.now(),
    }));
    setSelectedIndex(idx + 1);
  };

  const handleMoveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= slideDeck.slides.length) return;
    setSlideDeck((prev) => {
      const next = [...prev.slides];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return { ...prev, status: 'storyboard', slides: next, updatedAt: Date.now() };
    });
    setSelectedIndex(target);
  };

  const handleDeleteSlide = (idx: number) => {
    if (slideDeck.slides.length <= 1) {
      notify('Keep at least one slide in the deck', true);
      return;
    }
    setSlideDeck((prev) => ({
      ...prev,
      status: 'storyboard',
      slides: prev.slides.filter((_, i) => i !== idx),
      updatedAt: Date.now(),
    }));
    setSelectedIndex((prev) => Math.max(0, Math.min(prev, slideDeck.slides.length - 2)));
    setConfirmDeleteId(null);
  };

  const handleUploadBackgroundImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeSlide) return;
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
      notify('Choose a PNG, JPG, WebP, or GIF image', true);
      return;
    }
    if (file.size > 4_000_000) {
      notify('Image must be under 4 MB', true);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const safe = safeImageDataUrl(reader.result);
      if (!safe) {
        notify('Could not read that image file', true);
        return;
      }
      const probe = new Image();
      probe.onload = () => {
        const detected = detectClosestSlideFormat(probe.naturalWidth, probe.naturalHeight, slideDeck.format);
        const shouldAdapt = detected !== slideDeck.format;
        setSlideDeck((prev) => {
          const nextFormat = shouldAdapt ? detected : prev.format;
          return {
            ...prev,
            format: nextFormat,
            status: 'storyboard',
            slides: prev.slides.map((s, idx) => {
              const updated =
                idx === safeIndex ? { ...s, imageDataUrl: safe, bgKind: 'image' as const } : s;
              if (!shouldAdapt) return updated;
              return nextFormat === '16:9'
                ? { ...updated, layout: 'thumbnail', showSwipeCue: false }
                : { ...updated, layout: updated.layout === 'thumbnail' ? 'poster' : updated.layout };
            }),
            updatedAt: Date.now(),
          };
        });
        notify(
          shouldAdapt
            ? `Attached image and adapted deck to ${SLIDE_FORMATS[detected].shortLabel}`
            : 'Background image attached'
        );
      };
      probe.onerror = () => {
        updateSlide(safeIndex, { imageDataUrl: safe, bgKind: 'image' });
        notify('Background image attached');
      };
      probe.src = safe;
    };
    reader.readAsDataURL(file);
  };

  const recordExport = (name: string, blob: Blob, formatLabel: string) => {
    const url = URL.createObjectURL(blob);
    triggerDownload(url, name);
    setExports((prev) => [
      {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        url,
        formatLabel,
        sizeKb: Math.max(1, Math.round(blob.size / 1024)),
      },
      ...prev,
    ]);
  };

  const clearExports = () => {
    exports.forEach((item) => URL.revokeObjectURL(item.url));
    setExports([]);
  };

  const runExportAll = async (format: 'png' | 'jpg' | 'svg' | 'gif-single' | 'gif-carousel' | 'html') => {
    if (!isApproved) {
      notify('Approve the storyboard before exporting', true);
      return;
    }
    setBusyExport(format);
    try {
      if (format === 'gif-carousel') {
        const blob = await exportCarouselAsGifBlob(slideDeck, {
          maxWidth: isThumb ? 720 : 640,
          frameDelayMs: gifDelayMs,
        });
        const name = `${slideDeck.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28) || 'carousel'}.gif`;
        recordExport(name, blob, 'Animated GIF');
        notify('Exported animated carousel GIF');
      } else if (format === 'gif-single' && activeSlide) {
        const blob = await exportSlideAsGifBlob(activeSlide, slideDeck, isThumb ? 800 : 720);
        const name = `${String(safeIndex + 1).padStart(2, '0')}-${activeSlide.name}.gif`;
        recordExport(name, blob, 'GIF');
        notify(`Exported ${name}`);
      } else if (format === 'html') {
        const blob = exportStoryboardHtml(slideDeck);
        const name = `${slideDeck.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28) || 'storyboard'}.html`;
        recordExport(name, blob, 'Storyboard HTML');
        notify('Exported offline storyboard HTML');
      } else {
        for (let i = 0; i < slideDeck.slides.length; i++) {
          const s = slideDeck.slides[i];
          const prefix = `${String(i + 1).padStart(2, '0')}-${s.name}`;
          if (format === 'svg') {
            const blob = exportSlideAsSvgBlob(s, slideDeck);
            recordExport(`${prefix}.svg`, blob, 'SVG');
          } else if (format === 'png') {
            const blob = await exportSlideAsPngBlob(s, slideDeck, exportScale);
            recordExport(`${prefix}.png`, blob, `PNG ${exportScale}x`);
          } else if (format === 'jpg') {
            const blob = await exportSlideAsJpgBlob(s, slideDeck, exportScale, jpgQuality);
            recordExport(`${prefix}.jpg`, blob, `JPG ${Math.round(jpgQuality * 100)}%`);
          }
        }
        notify(`Exported ${slideDeck.slides.length} slide${slideDeck.slides.length === 1 ? '' : 's'} as ${format.toUpperCase()}`);
      }
    } catch (e: unknown) {
      notify((e as Error)?.message || 'Export failed', true);
    } finally {
      setBusyExport(null);
    }
  };

  const handleAskAiForSlides = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = aiBrief.trim();
    if (!clean || aiBusy) return;
    const prompt = `Design a ${SLIDE_FORMATS[slideDeck.format].label} (${spec.width}x${spec.height}) social media slideDeck for Videen. Request: ${clean}`;
    setAiBrief('');
    openEditorPanel('ai');
    await sendAiPrompt(prompt, null);
  };

  const handleSendToTimeline = async () => {
    setImportingToTimeline(true);
    try {
      await importSlidesToTimeline(slideDeck);
    } finally {
      setImportingToTimeline(false);
    }
  };

  if (!activeSlide) return null;

  return (
    <div className="space-y-6 pb-8 max-w-5xl">
      {/* Header and Two-Gate Status */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 min-w-[220px]">
          <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Social slides and thumbnails
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {isApproved
              ? `Approved ${spec.width}×${spec.height} deck ready for local JPG, PNG, GIF, and SVG export.`
              : `Review the ${spec.width}×${spec.height} storyboard first, then approve to unlock exports.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadSlidesAsEditableTracks(slideDeck)}
            className="min-h-[40px] px-3.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Film className="w-4 h-4" />
            <span>Edit on timeline</span>
          </button>
          {isApproved ? (
            <button
              type="button"
              onClick={() => updateDeck({ status: 'storyboard' })}
              className="min-h-[40px] px-3.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer transition-colors"
            >
              Return to storyboard
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                updateDeck({ status: 'approved' });
                notify('Storyboard approved — exports unlocked');
              }}
              className="min-h-[40px] px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>Approve storyboard</span>
            </button>
          )}
        </div>
      </div>

      {/* AI Draft Bar (activates flyer-carousel + unvibe skills automatically) */}
      <form
        onSubmit={handleAskAiForSlides}
        className="rounded-xl bg-zinc-100/80 dark:bg-zinc-900 p-3.5 space-y-2"
      >
        <label
          htmlFor="slides-ai-brief"
          className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200"
        >
          Draft or revise slides with Videen AI
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="slides-ai-brief"
            name="slides-ai-brief"
            type="text"
            value={aiBrief}
            onChange={(e) => setAiBrief(e.target.value)}
            placeholder="e.g. 5-slide LinkedIn carousel on why short hooks lift retention"
            className="flex-1 min-h-[42px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="submit"
            disabled={!aiBrief.trim() || aiBusy}
            className="min-h-[42px] px-4 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-sm font-semibold hover:bg-zinc-800 dark:hover:bg-white disabled:opacity-40 cursor-pointer transition-colors shrink-0"
          >
            {aiBusy ? 'Drafting…' : 'Draft storyboard'}
          </button>
        </div>
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          Uses the built-in carousel and unvibe design rules automatically and lands back here for approval.
        </p>
      </form>

      {/* Deck Controls: Title, Format, Starter Looks */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label htmlFor="slides-deck-title" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Deck title
          </label>
          <input
            id="slides-deck-title"
            name="slides-deck-title"
            type="text"
            value={slideDeck.title}
            onChange={(e) => updateDeck({ title: e.target.value })}
            className="w-full min-h-[40px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="slides-format-select" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Canvas size and destination
          </label>
          <select
            id="slides-format-select"
            name="slides-format-select"
            value={slideDeck.format}
            onChange={(e) => handleFormatChange(e.target.value as SlideFormatId)}
            className="w-full min-h-[40px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {SLIDE_FORMAT_LIST.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label} — {f.width}×{f.height} ({f.platformHint})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Distinct Starter Looks */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Starter looks</h3>
          <div className="flex items-center gap-3">
            <label htmlFor="slides-font-select" className="text-xs text-zinc-600 dark:text-zinc-400">
              Typeface
            </label>
            <select
              id="slides-font-select"
              name="slides-font-select"
              value={slideDeck.fontFamily}
              onChange={(e) => updateDeck({ fontFamily: e.target.value as SlideFontFamily })}
              className="min-h-[34px] px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="sans">IBM Plex Sans</option>
              <option value="geometric">Futura Geometric</option>
              <option value="serif">Georgia Serif</option>
              <option value="editorial">Baskerville Editorial</option>
              <option value="condensed">Impact Condensed</option>
              <option value="display">Heavy Display</option>
              <option value="mono">IBM Plex Mono</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {STARTER_LOOKS.map((look) => {
            const active = slideDeck.lookName === look.name;
            return (
              <button
                key={look.id}
                type="button"
                onClick={() => handleApplyStarterLook(look.id)}
                className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/25'
                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-400 dark:hover:border-zinc-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {look.name}
                  </span>
                  <span className="inline-flex items-center gap-1" aria-hidden="true">
                    <span
                      className="w-3.5 h-3.5 rounded-sm border border-zinc-300 dark:border-zinc-600"
                      style={{ backgroundColor: look.swatchBg }}
                    />
                    <span
                      className="w-3.5 h-3.5 rounded-sm border border-zinc-300 dark:border-zinc-600"
                      style={{ backgroundColor: look.swatchInk }}
                    />
                    <span
                      className="w-3.5 h-3.5 rounded-sm border border-zinc-300 dark:border-zinc-600"
                      style={{ backgroundColor: look.swatchAccent }}
                    />
                  </span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-snug">
                  {look.summary}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Storyboard Strip */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Storyboard ({slideDeck.slides.length} {slideDeck.slides.length === 1 ? 'slide' : 'slides'})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer min-h-[36px] px-2">
              <input
                type="checkbox"
                checked={showSafeMargins}
                onChange={(e) => setShowSafeMargins(e.target.checked)}
                className="accent-blue-600"
              />
              <span>Show safe margins</span>
            </label>
            <button
              type="button"
              onClick={handleAddSlide}
              className="min-h-[38px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add slide</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {slideDeck.slides.map((slide, idx) => {
            const selected = idx === safeIndex;
            return (
              <div key={slide.id} className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedIndex(idx)}
                  aria-current={selected ? 'true' : undefined}
                  aria-label={`Select slide ${idx + 1}: ${slide.headline}`}
                  className={`block w-full overflow-hidden rounded-lg border-2 transition-colors cursor-pointer bg-zinc-200 dark:bg-zinc-900 ${
                    selected
                      ? 'border-blue-600'
                      : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                  }`}
                >
                  <img
                    src={slidePreviews[idx]}
                    alt={slide.headline}
                    width={spec.width}
                    height={spec.height}
                    className="w-full h-auto block"
                  />
                </button>
                <div className="flex items-center justify-between gap-1 px-0.5">
                  <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 truncate">
                    {idx + 1}. {slide.name}
                  </span>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveSlide(idx, -1)}
                      aria-label={`Move slide ${idx + 1} left`}
                      className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-30 text-zinc-600 dark:text-zinc-400 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === slideDeck.slides.length - 1}
                      onClick={() => handleMoveSlide(idx, 1)}
                      aria-label={`Move slide ${idx + 1} right`}
                      className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-30 text-zinc-600 dark:text-zinc-400 cursor-pointer"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* YouTube Thumbnail 3-Size Check (16:9 only) */}
      {isThumb && (
        <div className="rounded-xl bg-zinc-100/80 dark:bg-zinc-900 p-4 space-y-3">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Thumbnail size check
          </h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Verify the headline reads clearly at 320 px (with YouTube runtime corner) and 160 px.
          </p>
          <div className="flex flex-wrap items-end gap-5">
            <div className="space-y-1.5">
              <div className="relative w-[320px] max-w-full rounded-lg overflow-hidden border border-zinc-300 dark:border-zinc-700">
                <img
                  src={slidePreviews[safeIndex]}
                  alt={`320px check: ${activeSlide.headline}`}
                  width={320}
                  height={180}
                  className="w-full h-auto block"
                />
                <span className="absolute right-1.5 bottom-1.5 px-1.5 py-0.5 rounded bg-black/85 text-white text-[11px] font-semibold tabular-nums">
                  12:34
                </span>
              </div>
              <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                320 px feed preview
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="w-[160px] rounded-md overflow-hidden border border-zinc-300 dark:border-zinc-700">
                <img
                  src={slidePreviews[safeIndex]}
                  alt={`160px check: ${activeSlide.headline}`}
                  width={160}
                  height={90}
                  className="w-full h-auto block"
                />
              </div>
              <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                160 px shelf preview
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Selected Slide Inspector */}
      <div className="rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Edit slide {safeIndex + 1}
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleDuplicateSlide(safeIndex)}
              className="min-h-[36px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Duplicate</span>
            </button>
            {confirmDeleteId === activeSlide.id ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleDeleteSlide(safeIndex)}
                  className="min-h-[36px] px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Confirm delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="min-h-[36px] px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={slideDeck.slides.length <= 1}
                onClick={() => setConfirmDeleteId(activeSlide.id)}
                className="min-h-[36px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            )}
          </div>
        </div>

        {/* Live WCAG Contrast Readout */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs ${
            passesBodyAA
              ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
              : passesLargeAA
                ? 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
          }`}
        >
          <span className="font-medium tabular-nums">
            Contrast ratio: {contrastRatio.toFixed(2)}:1 (text vs background)
          </span>
          <span>
            {passesBodyAA
              ? 'Passes WCAG AA for body and display text'
              : passesLargeAA
                ? 'Passes large display text only (increase contrast for body copy)'
                : 'Too low — darken ink or lighten background'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="space-y-1 md:col-span-2">
            <label htmlFor="slide-headline" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Headline
            </label>
            <textarea
              id="slide-headline"
              name="slide-headline"
              rows={2}
              value={activeSlide.headline}
              onChange={(e) => updateSlide(safeIndex, { headline: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {!isThumb && (
            <div className="space-y-1 md:col-span-2">
              <label htmlFor="slide-body" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Supporting line
              </label>
              <textarea
                id="slide-body"
                name="slide-body"
                rows={2}
                value={activeSlide.body}
                onChange={(e) => updateSlide(safeIndex, { body: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="slide-name" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Export file slug
            </label>
            <input
              id="slide-name"
              name="slide-name"
              type="text"
              value={activeSlide.name}
              onChange={(e) => updateSlide(safeIndex, { name: e.target.value })}
              className="w-full min-h-[38px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {!isThumb && (
            <div className="space-y-1">
              <label htmlFor="slide-handle" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Handle or site
              </label>
              <input
                id="slide-handle"
                name="slide-handle"
                type="text"
                value={activeSlide.handle}
                onChange={(e) => updateSlide(safeIndex, { handle: e.target.value })}
                placeholder="@yourhandle"
                className="w-full min-h-[38px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}

          {!isThumb && (
            <div className="space-y-1">
              <label htmlFor="slide-cta" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Action label (best on last slide)
              </label>
              <input
                id="slide-cta"
                name="slide-cta"
                type="text"
                value={activeSlide.cta}
                onChange={(e) => updateSlide(safeIndex, { cta: e.target.value })}
                placeholder="Save this post"
                className="w-full min-h-[38px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="slide-layout" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Layout
            </label>
            <select
              id="slide-layout"
              name="slide-layout"
              value={activeSlide.layout}
              onChange={(e) => updateSlide(safeIndex, { layout: e.target.value as SlideLayout })}
              className="w-full min-h-[38px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="poster">Poster</option>
              <option value="split">Split band</option>
              <option value="editorial">Editorial</option>
              <option value="card">Framed card</option>
              <option value="thumbnail">YouTube thumbnail</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="slide-bg-kind" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Background style
            </label>
            <select
              id="slide-bg-kind"
              name="slide-bg-kind"
              value={activeSlide.bgKind}
              onChange={(e) => updateSlide(safeIndex, { bgKind: e.target.value as SlideBgKind })}
              className="w-full min-h-[38px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="solid">Flat solid</option>
              <option value="grid">Grid texture</option>
              <option value="dots">Dot matrix</option>
              <option value="gradient">Two-stop gradient</option>
              <option value="image" disabled={!activeSlide.imageDataUrl}>
                Uploaded photo
              </option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="slide-motif" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Vector visual mark
            </label>
            <select
              id="slide-motif"
              name="slide-motif"
              value={activeSlide.motif}
              onChange={(e) => updateSlide(safeIndex, { motif: e.target.value as SlideMotif })}
              className="w-full min-h-[38px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="none">None</option>
              <option value="frame">Editorial frame</option>
              <option value="bars">Rhythm bars</option>
              <option value="orbit">Orbit mark</option>
              <option value="compass">Compass diamond</option>
              <option value="grid">Module grid</option>
            </select>
          </div>

          {/* Colors */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 md:col-span-2">
            {(
              [
                ['bg1', 'Background'],
                ['bg2', 'Secondary'],
                ['ink', 'Text ink'],
                ['accent', 'Accent'],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="space-y-1">
                <label htmlFor={`slide-color-${key}`} className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  {label}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id={`slide-color-${key}`}
                    name={`slide-color-${key}`}
                    type="color"
                    value={activeSlide[key]}
                    onChange={(e) => updateSlide(safeIndex, { [key]: e.target.value })}
                    className="h-9 w-10 rounded border border-zinc-300 dark:border-zinc-700 cursor-pointer bg-transparent p-0.5"
                  />
                  <span className="text-xs font-mono text-zinc-600 dark:text-zinc-400">
                    {activeSlide[key]}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Photo upload and swipe cue */}
          <div className="flex flex-wrap items-center gap-3 md:col-span-2 pt-1">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleUploadBackgroundImage}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] px-3.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ImagePlus className="w-4 h-4" />
              <span>{activeSlide.imageDataUrl ? 'Replace photo' : 'Upload background photo'}</span>
            </button>
            {activeSlide.imageDataUrl && (
              <button
                type="button"
                onClick={() => updateSlide(safeIndex, { imageDataUrl: undefined, bgKind: 'solid' })}
                className="min-h-[40px] px-3 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
              >
                Remove photo
              </button>
            )}
            {!isThumb && (
              <label className="inline-flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer min-h-[40px]">
                <input
                  type="checkbox"
                  checked={activeSlide.showSwipeCue}
                  onChange={(e) => updateSlide(safeIndex, { showSwipeCue: e.target.checked })}
                  className="accent-blue-600"
                />
                <span>Show swipe cue on this slide</span>
              </label>
            )}
          </div>
        </div>
      </div>

      {/* Export Gate */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Export files (local, offline)
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {isApproved
                ? 'Choose any format below. Exported files also appear underneath to right-click or long-press save.'
                : 'Approve the storyboard above to unlock PNG, JPG, GIF, SVG, and HTML downloads.'}
            </p>
          </div>
          {!isApproved && (
            <button
              type="button"
              onClick={() => {
                updateDeck({ status: 'approved' });
                notify('Storyboard approved — exports unlocked');
              }}
              className="min-h-[38px] px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              Approve now
            </button>
          )}
        </div>

        {/* Export tuning */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="space-y-1">
            <label htmlFor="export-scale" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              PNG / JPG resolution
            </label>
            <select
              id="export-scale"
              name="export-scale"
              value={exportScale}
              onChange={(e) => setExportScale(Number(e.target.value) === 1 ? 1 : 2)}
              className="w-full min-h-[38px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100"
            >
              <option value={2}>2× sharp ({spec.width * 2}×{spec.height * 2})</option>
              <option value={1}>1× standard ({spec.width}×{spec.height})</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="export-jpg-quality" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
              JPG quality: {Math.round(jpgQuality * 100)}%
            </label>
            <input
              id="export-jpg-quality"
              name="export-jpg-quality"
              type="range"
              min={0.6}
              max={1}
              step={0.02}
              value={jpgQuality}
              onChange={(e) => setJpgQuality(Number(e.target.value))}
              className="w-full accent-blue-600 h-9"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="export-gif-delay" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
              GIF slide delay: {(gifDelayMs / 1000).toFixed(1)}s
            </label>
            <input
              id="export-gif-delay"
              name="export-gif-delay"
              type="range"
              min={600}
              max={4000}
              step={200}
              value={gifDelayMs}
              onChange={(e) => setGifDelayMs(Number(e.target.value))}
              className="w-full accent-blue-600 h-9"
            />
          </div>
        </div>

        {/* Export format buttons */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!isApproved || Boolean(busyExport)}
            onClick={() => void runExportAll('png')}
            className="min-h-[42px] px-4 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-white disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{busyExport === 'png' ? 'Exporting PNG…' : 'Export PNGs'}</span>
          </button>
          <button
            type="button"
            disabled={!isApproved || Boolean(busyExport)}
            onClick={() => void runExportAll('jpg')}
            className="min-h-[42px] px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{busyExport === 'jpg' ? 'Exporting JPG…' : 'Export JPGs'}</span>
          </button>
          <button
            type="button"
            disabled={!isApproved || Boolean(busyExport)}
            onClick={() => void runExportAll('svg')}
            className="min-h-[42px] px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{busyExport === 'svg' ? 'Exporting SVG…' : 'Export SVGs'}</span>
          </button>
          <button
            type="button"
            disabled={!isApproved || Boolean(busyExport)}
            onClick={() => void runExportAll('gif-carousel')}
            className="min-h-[42px] px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{busyExport === 'gif-carousel' ? 'Encoding GIF…' : 'Carousel GIF'}</span>
          </button>
          <button
            type="button"
            disabled={!isApproved || Boolean(busyExport)}
            onClick={() => void runExportAll('gif-single')}
            className="min-h-[42px] px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{busyExport === 'gif-single' ? 'Encoding…' : 'Slide GIF'}</span>
          </button>
          <button
            type="button"
            disabled={!isApproved || Boolean(busyExport)}
            onClick={() => void runExportAll('html')}
            className="min-h-[42px] px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
          >
            {busyExport === 'html' ? 'Saving HTML…' : 'Storyboard HTML'}
          </button>
          <button
            type="button"
            disabled={importingToTimeline}
            onClick={() => void handleSendToTimeline()}
            className="min-h-[42px] px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Film className="w-4 h-4" />
            <span>{importingToTimeline ? 'Adding…' : 'Add to timeline'}</span>
          </button>
        </div>

        {/* Inline Export Gallery (right-click / long-press fallback) */}
        {exports.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Exported files ({exports.length})
              </h4>
              <button
                type="button"
                onClick={clearExports}
                className="text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
              >
                Clear list
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {exports.map((item) => (
                <div key={item.id} className="space-y-1">
                  {item.formatLabel !== 'Storyboard HTML' ? (
                    <div className="overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900">
                      <img
                        src={item.url}
                        alt={item.name}
                        className="w-full h-auto block"
                      />
                    </div>
                  ) : (
                    <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 p-4 text-xs text-zinc-600 dark:text-zinc-300">
                      Offline HTML preview
                    </div>
                  )}
                  <a
                    href={item.url}
                    download={item.name}
                    className="block text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline truncate"
                  >
                    {item.name}
                  </a>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                    {item.formatLabel}, {item.sizeKb} KB
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
