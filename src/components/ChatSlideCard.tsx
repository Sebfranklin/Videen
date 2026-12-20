import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  Layers,
  SlidersHorizontal,
} from 'lucide-react';
import {
  SLIDE_FORMATS,
  SLIDE_FORMAT_LIST,
  STARTER_LOOKS,
  SlideDeck,
  SlideFontFamily,
  SlideFormatId,
  SlideLookId,
  createStarterSlideDeck,
  wcagContrastRatio,
} from '../engine/slideDeck';
import {
  exportCarouselAsGifBlob,
  exportSlideAsGifBlob,
  exportSlideAsJpgBlob,
  exportSlideAsPngBlob,
  exportSlideAsSvgBlob,
  renderSlideToSvg,
} from '../engine/slideExport';

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
}

interface ChatSlideCardProps {
  deck: SlideDeck;
  onChangeDeck: (next: SlideDeck) => void;
  onEditOnTimeline: (deck: SlideDeck) => void;
  onOpenFullStudio: () => void;
  onAskRevision: (prompt: string) => void;
  busy?: boolean;
}

export const ChatSlideCard: React.FC<ChatSlideCardProps> = ({
  deck,
  onChangeDeck,
  onEditOnTimeline,
  onOpenFullStudio,
  onAskRevision,
  busy = false,
}) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [showMargins, setShowMargins] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [exportingFmt, setExportingFmt] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const safeIdx = Math.min(Math.max(0, activeIdx), Math.max(0, deck.slides.length - 1));
  const activeSlide = deck.slides[safeIdx];
  const spec = SLIDE_FORMATS[deck.format];
  const isApproved = deck.status === 'approved';

  const previews = useMemo(
    () => deck.slides.map((s) => svgDataUrl(renderSlideToSvg(s, deck, { showSafeMargins: showMargins }))),
    [deck, showMargins]
  );

  const contrast = useMemo(
    () => (activeSlide ? wcagContrastRatio(activeSlide.ink, activeSlide.bg1) : 21),
    [activeSlide]
  );

  if (!activeSlide) return null;

  const setFormat = (format: SlideFormatId) => {
    onChangeDeck({
      ...deck,
      format,
      status: 'storyboard',
      slides: deck.slides.map((s) =>
        format === '16:9'
          ? { ...s, layout: 'thumbnail', showSwipeCue: false }
          : { ...s, layout: s.layout === 'thumbnail' ? 'poster' : s.layout }
      ),
      updatedAt: Date.now(),
    });
  };

  const applyLook = (lookId: SlideLookId) => {
    const template = createStarterSlideDeck(lookId, deck.format);
    const refSlide = template.slides[0];
    onChangeDeck({
      ...deck,
      lookName: template.lookName,
      fontFamily: template.fontFamily,
      status: 'storyboard',
      slides: deck.slides.map((s, idx) => ({
        ...s,
        bgKind: refSlide.bgKind,
        bg1: idx === deck.slides.length - 1 && template.slides.length > 1
          ? template.slides[template.slides.length - 1].bg1
          : refSlide.bg1,
        bg2: refSlide.bg2,
        ink: idx === deck.slides.length - 1 && template.slides.length > 1
          ? template.slides[template.slides.length - 1].ink
          : refSlide.ink,
        accent: idx === deck.slides.length - 1 && template.slides.length > 1
          ? template.slides[template.slides.length - 1].accent
          : refSlide.accent,
      })),
      updatedAt: Date.now(),
    });
  };

  const setFont = (fontFamily: SlideFontFamily) => {
    onChangeDeck({ ...deck, fontFamily, status: 'storyboard', updatedAt: Date.now() });
  };

  const runExport = async (fmt: 'png' | 'jpg' | 'svg' | 'gif' | 'gif-one') => {
    setExportingFmt(fmt);
    setExportError(null);
    try {
      if (fmt === 'gif') {
        const blob = await exportCarouselAsGifBlob(deck, { maxWidth: deck.format === '16:9' ? 720 : 640 });
        downloadBlob(blob, `${deck.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28) || 'carousel'}.gif`);
      } else if (fmt === 'gif-one') {
        const blob = await exportSlideAsGifBlob(activeSlide, deck, 720);
        downloadBlob(blob, `${String(safeIdx + 1).padStart(2, '0')}-${activeSlide.name}.gif`);
      } else {
        for (let i = 0; i < deck.slides.length; i++) {
          const s = deck.slides[i];
          const base = `${String(i + 1).padStart(2, '0')}-${s.name}`;
          if (fmt === 'svg') downloadBlob(exportSlideAsSvgBlob(s, deck), `${base}.svg`);
          else if (fmt === 'png') downloadBlob(await exportSlideAsPngBlob(s, deck, 2), `${base}.png`);
          else if (fmt === 'jpg') downloadBlob(await exportSlideAsJpgBlob(s, deck, 2, 0.92), `${base}.jpg`);
        }
      }
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Export failed. Try again.');
    } finally {
      setExportingFmt(null);
    }
  };

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 overflow-hidden">
      {/* Compact Header */}
      <div className="px-3 py-2 flex items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            {deck.title}
          </p>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
            {deck.lookName}, {spec.width}×{spec.height}, {deck.slides.length}{' '}
            {deck.slides.length === 1 ? 'slide' : 'slides'}, contrast {contrast.toFixed(1)}:1
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setShowCustomize((v) => !v)}
            aria-expanded={showCustomize}
            className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
              showCustomize
                ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950'
                : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>Style</span>
          </button>
          <button
            type="button"
            onClick={() => onEditOnTimeline(deck)}
            className="min-h-[30px] px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Film className="w-3 h-3" />
            <span>Edit on timeline</span>
          </button>
        </div>
      </div>

      {/* Inline Interactive Style / Format / Ratio Picker */}
      {showCustomize && (
        <div className="px-3 py-2.5 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950/70 space-y-2.5">
          <div className="space-y-1">
            <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Ratio and format</span>
            <div className="flex flex-wrap gap-1.5">
              {SLIDE_FORMAT_LIST.map((f) => {
                const active = deck.format === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFormat(f.id)}
                    className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium cursor-pointer transition-colors border ${
                      active
                        ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400'
                    }`}
                  >
                    {f.shortLabel} {f.id === '16:9' ? 'YT' : f.id === '4:5' ? 'Carousel' : f.id === '9:16' ? 'Story' : f.id === '3:4' ? 'Portrait' : 'Square'}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="space-y-1">
              <span className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Look</span>
              <div className="flex flex-wrap gap-1.5">
                {STARTER_LOOKS.map((look) => {
                  const active = deck.lookName === look.name;
                  return (
                    <button
                      key={look.id}
                      type="button"
                      onClick={() => applyLook(look.id)}
                      className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer border transition-colors ${
                        active
                          ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-sm border border-zinc-300 dark:border-zinc-600"
                        style={{ backgroundColor: look.swatchBg }}
                        aria-hidden="true"
                      />
                      <span>{look.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <span className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Font</span>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['sans', 'Sans'],
                    ['geometric', 'Geometric'],
                    ['serif', 'Serif'],
                    ['editorial', 'Editorial'],
                    ['condensed', 'Condensed'],
                    ['display', 'Display'],
                    ['mono', 'Mono'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setFont(id)}
                    className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium cursor-pointer border transition-colors ${
                      deck.fontFamily === id
                        ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-600 dark:text-zinc-400 cursor-pointer">
            <input
              type="checkbox"
              checked={showMargins}
              onChange={(e) => setShowMargins(e.target.checked)}
              className="accent-blue-600"
            />
            <span>Show safe-margin guides</span>
          </label>
        </div>
      )}

      {/* Live Inline Slide Render Stage */}
      <div className="p-3 space-y-2.5">
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={safeIdx === 0}
            onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
            aria-label="Previous slide"
            className="w-8 h-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex items-center justify-center text-zinc-700 dark:text-zinc-300 disabled:opacity-30 cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div
            className="w-full max-w-[300px] overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950"
            style={{ aspectRatio: `${spec.width} / ${spec.height}` }}
          >
            <img
              src={previews[safeIdx]}
              alt={activeSlide.headline}
              width={spec.width}
              height={spec.height}
              className="w-full h-full object-contain block"
            />
          </div>

          <button
            type="button"
            disabled={safeIdx >= deck.slides.length - 1}
            onClick={() => setActiveIdx((i) => Math.min(deck.slides.length - 1, i + 1))}
            aria-label="Next slide"
            className="w-8 h-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex items-center justify-center text-zinc-700 dark:text-zinc-300 disabled:opacity-30 cursor-pointer shrink-0"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Horizontal Filmstrip Selector */}
        {deck.slides.length > 1 && (
          <div className="overflow-x-auto no-scrollbar pb-0.5">
            <div className="flex items-center gap-1.5 w-fit mx-auto">
              {deck.slides.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  aria-label={`View slide ${idx + 1}: ${slide.name}`}
                  aria-current={idx === safeIdx ? 'true' : undefined}
                  className={`w-11 shrink-0 overflow-hidden rounded border-2 cursor-pointer transition-colors ${
                    idx === safeIdx
                      ? 'border-blue-600'
                      : 'border-zinc-200 dark:border-zinc-800 opacity-75 hover:opacity-100'
                  }`}
                  style={{ aspectRatio: `${spec.width} / ${spec.height}` }}
                >
                  <img
                    src={previews[idx]}
                    alt={slide.name}
                    width={spec.width}
                    height={spec.height}
                    className="w-full h-full object-cover block"
                  />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Inline Approval & Export Bar */}
      <div className="px-3 py-2 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-white/70 dark:bg-zinc-950/60 flex flex-wrap items-center justify-between gap-2">
        {!isApproved ? (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChangeDeck({ ...deck, status: 'approved', updatedAt: Date.now() })}
                className="min-h-[32px] px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Approve to export</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onAskRevision(`Revise slide ${safeIdx + 1} (${activeSlide.name}) to make the headline punchier and tighten the spacing.`)}
                className="min-h-[32px] px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
              >
                Revise slide {safeIdx + 1}
              </button>
            </div>
            <button
              type="button"
              onClick={onOpenFullStudio}
              className="text-[11px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
            >
              More options
            </button>
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5 w-full">
            {(
              [
                ['png', 'PNG'],
                ['jpg', 'JPG'],
                ['svg', 'SVG'],
                ['gif', deck.slides.length > 1 ? 'Carousel GIF' : 'GIF'],
                ...(deck.slides.length > 1 ? ([['gif-one', `Slide ${safeIdx + 1} GIF`]] as const) : []),
              ] as const
            ).map(([fmt, label]) => (
              <button
                key={fmt}
                type="button"
                disabled={Boolean(exportingFmt)}
                onClick={() => void runExport(fmt)}
                className="min-h-[32px] px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 text-[11px] font-semibold text-zinc-900 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>{exportingFmt === fmt ? 'Saving…' : label}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => onChangeDeck({ ...deck, status: 'storyboard', updatedAt: Date.now() })}
              className="ml-auto text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
            >
              Edit
            </button>
            {exportError && (
              <p role="alert" className="w-full text-[11px] text-red-600 dark:text-red-400">
                {exportError}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

interface ChatSlideBriefCardProps {
  onGenerate: (prompt: string, seedDeck: SlideDeck) => void;
  onDismiss: () => void;
  busy?: boolean;
}

export const ChatSlideBriefCard: React.FC<ChatSlideBriefCardProps> = ({
  onGenerate,
  onDismiss,
  busy = false,
}) => {
  const [format, setFormat] = useState<SlideFormatId>('4:5');
  const [lookId, setLookId] = useState<SlideLookId>('swiss-grid');
  const [density, setDensity] = useState<'visual' | 'info'>('visual');
  const [count, setCount] = useState<number>(4);
  const [topic, setTopic] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const look = STARTER_LOOKS.find((l) => l.id === lookId) || STARTER_LOOKS[0];
    const spec = SLIDE_FORMATS[format];
    const seedDeck = createStarterSlideDeck(lookId, format);
    const cleanTopic = topic.trim() || 'our main story from the project';
    const prompt = `Create a ${count}-slide ${spec.label} (${spec.width}x${spec.height}) storyboard in the "${look.name}" look (${look.fontFamily} typography), ${
      density === 'visual' ? 'visual-led with concise headlines' : 'information-led with clear details'
    }. Topic: ${cleanTopic}. Return the JSON slideDeck so it renders inline for review before export.`;
    onGenerate(prompt, seedDeck);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/70 p-3.5 space-y-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            <Layers className="w-3.5 h-3.5 text-blue-600" />
            <span>Quick slide setup</span>
          </div>
          <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
            Pick a ratio, look, and topic. Slides render right here in chat and can open on the normal timeline.
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer shrink-0"
        >
          Close
        </button>
      </div>

      {/* Format / Ratio */}
      <div className="space-y-1">
        <span className="block text-[11px] font-medium text-zinc-700 dark:text-zinc-300">Format and ratio</span>
        <div className="flex flex-wrap gap-1.5">
          {SLIDE_FORMAT_LIST.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setFormat(f.id);
                if (f.id === '16:9') setCount(1);
                else if (count === 1) setCount(4);
              }}
              className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium border cursor-pointer transition-colors ${
                format === f.id
                  ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                  : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Style / Look */}
      <div className="space-y-1">
        <span className="block text-[11px] font-medium text-zinc-700 dark:text-zinc-300">Style</span>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
          {STARTER_LOOKS.map((look) => (
            <button
              key={look.id}
              type="button"
              onClick={() => setLookId(look.id)}
              className={`p-2 rounded-lg border text-left cursor-pointer transition-colors ${
                lookId === look.id
                  ? 'border-blue-600 bg-blue-600/10'
                  : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:border-zinc-400'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-zinc-900 dark:text-zinc-100">{look.name}</span>
                <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                  <span className="w-2.5 h-2.5 rounded-sm border border-zinc-300" style={{ backgroundColor: look.swatchBg }} />
                  <span className="w-2.5 h-2.5 rounded-sm border border-zinc-300" style={{ backgroundColor: look.swatchAccent }} />
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Density & Slide Count */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="space-y-1">
          <span className="block text-[11px] font-medium text-zinc-700 dark:text-zinc-300">Style density</span>
          <div className="flex gap-1">
            {(
              [
                ['visual', 'Visual-led'],
                ['info', 'Info-led'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setDensity(id)}
                className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium border cursor-pointer ${
                  density === id
                    ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {format !== '16:9' && (
          <div className="space-y-1">
            <span className="block text-[11px] font-medium text-zinc-700 dark:text-zinc-300">Slides</span>
            <div className="flex gap-1">
              {[1, 4, 5, 7].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setCount(n)}
                  className={`min-h-[30px] w-8 rounded-lg text-[11px] font-medium border cursor-pointer tabular-nums ${
                    count === n
                      ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Topic */}
      <div className="space-y-1">
        <label htmlFor="chat-slide-topic" className="block text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
          What should the slides say?
        </label>
        <input
          id="chat-slide-topic"
          name="chat-slide-topic"
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="e.g. 4 steps to shoot cleaner talking-head videos"
          className="w-full min-h-[38px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
          Exports JPG, PNG, GIF, SVG once approved
        </span>
        <button
          type="submit"
          disabled={busy}
          className="min-h-[36px] px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer transition-colors shrink-0"
        >
          {busy ? 'Creating…' : 'Create storyboard'}
        </button>
      </div>
    </form>
  );
};
