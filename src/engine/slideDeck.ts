export type SlideFormatId = '4:5' | '3:4' | '1:1' | '9:16' | '16:9';
export type SlideLayout = 'poster' | 'split' | 'editorial' | 'card' | 'thumbnail';
export type SlideBgKind = 'solid' | 'gradient' | 'grid' | 'dots' | 'image';
export type SlideFontFamily = 'sans' | 'serif' | 'mono' | 'editorial' | 'geometric' | 'condensed' | 'display';
export type SlideMotif = 'none' | 'orbit' | 'bars' | 'frame' | 'compass' | 'grid';
export type SlideDeckStatus = 'storyboard' | 'approved';
export type SlideLookId = 'swiss-grid' | 'night-press' | 'field-note';

export interface SlideFormatSpec {
  id: SlideFormatId;
  label: string;
  shortLabel: string;
  platformHint: string;
  width: number;
  height: number;
  safeMargin: number;
}

export const SLIDE_FORMATS: Record<SlideFormatId, SlideFormatSpec> = {
  '4:5': {
    id: '4:5',
    label: '4:5 Carousel',
    shortLabel: '4:5',
    platformHint: 'Instagram / LinkedIn',
    width: 1080,
    height: 1350,
    safeMargin: 60,
  },
  '3:4': {
    id: '3:4',
    label: '3:4 Portrait',
    shortLabel: '3:4',
    platformHint: 'Instagram / X',
    width: 1080,
    height: 1440,
    safeMargin: 60,
  },
  '1:1': {
    id: '1:1',
    label: '1:1 Square',
    shortLabel: '1:1',
    platformHint: 'LinkedIn / WhatsApp',
    width: 1080,
    height: 1080,
    safeMargin: 60,
  },
  '9:16': {
    id: '9:16',
    label: '9:16 Story',
    shortLabel: '9:16',
    platformHint: 'Reels / Stories / Status',
    width: 1080,
    height: 1920,
    safeMargin: 60,
  },
  '16:9': {
    id: '16:9',
    label: '16:9 Thumbnail',
    shortLabel: '16:9',
    platformHint: 'YouTube',
    width: 1280,
    height: 720,
    safeMargin: 48,
  },
};

export const SLIDE_FORMAT_LIST: SlideFormatSpec[] = [
  SLIDE_FORMATS['4:5'],
  SLIDE_FORMATS['3:4'],
  SLIDE_FORMATS['1:1'],
  SLIDE_FORMATS['9:16'],
  SLIDE_FORMATS['16:9'],
];

export interface SlideItem {
  id: string;
  name: string;
  layout: SlideLayout;
  bgKind: SlideBgKind;
  bg1: string;
  bg2: string;
  ink: string;
  accent: string;
  headline: string;
  body: string;
  cta: string;
  handle: string;
  motif: SlideMotif;
  showSwipeCue: boolean;
  swipeLabel: string;
  imageDataUrl?: string;
}

export interface SlideDeck {
  id: string;
  title: string;
  format: SlideFormatId;
  status: SlideDeckStatus;
  lookName: string;
  fontFamily: SlideFontFamily;
  slides: SlideItem[];
  updatedAt: number;
}

export const MAX_SLIDES_PER_DECK = 20;

const SAFE_HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const VALID_FORMATS = new Set<SlideFormatId>(['4:5', '3:4', '1:1', '9:16', '16:9']);
const VALID_LAYOUTS = new Set<SlideLayout>(['poster', 'split', 'editorial', 'card', 'thumbnail']);
const VALID_BG_KINDS = new Set<SlideBgKind>(['solid', 'gradient', 'grid', 'dots', 'image']);
const VALID_FONTS = new Set<SlideFontFamily>(['sans', 'serif', 'mono', 'editorial', 'geometric', 'condensed', 'display']);
const VALID_MOTIFS = new Set<SlideMotif>(['none', 'orbit', 'bars', 'frame', 'compass', 'grid']);

export function normalizeHex(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!SAFE_HEX_RE.test(trimmed)) return fallback;
  if (trimmed.length === 4) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`.toLowerCase();
  }
  return trimmed.toLowerCase();
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = normalizeHex(hex, '#000000').slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function wcagContrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

export function safeImageDataUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 6_000_000) return undefined;
  return SAFE_DATA_IMAGE_RE.test(trimmed) ? trimmed : undefined;
}

export function slideFontCss(family: SlideFontFamily): string {
  switch (family) {
    case 'serif':
      return 'Georgia, "Times New Roman", serif';
    case 'editorial':
      return '"Baskerville", "Book Antiqua", Georgia, serif';
    case 'geometric':
      return '"Futura", "Century Gothic", "Avenir Next", "Avenir", sans-serif';
    case 'condensed':
      return '"Impact", "Haettenschweiler", "Arial Narrow", sans-serif';
    case 'display':
      return '"Arial Black", "Segoe UI Black", "IBM Plex Sans", sans-serif';
    case 'mono':
      return '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
    default:
      return '"IBM Plex Sans", system-ui, -apple-system, sans-serif';
  }
}

export function slugifySlideName(raw: string, fallbackIndex: number): string {
  const cleaned = (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return cleaned || `slide-${String(fallbackIndex + 1).padStart(2, '0')}`;
}

export interface StarterLookMeta {
  id: SlideLookId;
  name: string;
  summary: string;
  fontFamily: SlideFontFamily;
  swatchBg: string;
  swatchInk: string;
  swatchAccent: string;
}

export const STARTER_LOOKS: StarterLookMeta[] = [
  {
    id: 'swiss-grid',
    name: 'Swiss Grid',
    summary: 'Flat cool alabaster, architectural lines, and signal blue.',
    fontFamily: 'sans',
    swatchBg: '#f4f6f8',
    swatchInk: '#0f172a',
    swatchAccent: '#1d4ed8',
  },
  {
    id: 'night-press',
    name: 'Night Press',
    summary: 'Deep slate editorial paper, crisp serif type, and teal ink.',
    fontFamily: 'serif',
    swatchBg: '#0f1419',
    swatchInk: '#f8fafc',
    swatchAccent: '#14b8a6',
  },
  {
    id: 'field-note',
    name: 'Field Note',
    summary: 'Cool sage index cards, dot matrix texture, and monospace captions.',
    fontFamily: 'mono',
    swatchBg: '#e6eeea',
    swatchInk: '#10201a',
    swatchAccent: '#166534',
  },
];

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createStarterSlideDeck(lookId: SlideLookId = 'swiss-grid', format: SlideFormatId = '4:5'): SlideDeck {
  const isThumb = format === '16:9';
  const now = Date.now();

  if (lookId === 'night-press') {
    const slides: SlideItem[] = isThumb
      ? [
          {
            id: makeId('sl'),
            name: 'thumbnail-main',
            layout: 'thumbnail',
            bgKind: 'solid',
            bg1: '#0f1419',
            bg2: '#18222d',
            ink: '#f8fafc',
            accent: '#14b8a6',
            headline: 'Cut your edit time in half',
            body: '',
            cta: '',
            handle: '',
            motif: 'bars',
            showSwipeCue: false,
            swipeLabel: '',
          },
        ]
      : [
          {
            id: makeId('sl'),
            name: '01-hook',
            layout: 'poster',
            bgKind: 'solid',
            bg1: '#0f1419',
            bg2: '#16202a',
            ink: '#f8fafc',
            accent: '#14b8a6',
            headline: 'Most edits die in the first two seconds',
            body: 'Open on motion, state the promise plainly, and trim the throat-clearing.',
            cta: '',
            handle: '@videenstudio',
            motif: 'orbit',
            showSwipeCue: true,
            swipeLabel: 'Swipe',
          },
          {
            id: makeId('sl'),
            name: '02-structure',
            layout: 'split',
            bgKind: 'solid',
            bg1: '#141c24',
            bg2: '#0f1419',
            ink: '#f8fafc',
            accent: '#2dd4bf',
            headline: 'One visual idea per cut keeps retention steady',
            body: 'When every shot earns its seat on the timeline, viewers stop reaching for the skip button.',
            cta: '',
            handle: '@videenstudio',
            motif: 'bars',
            showSwipeCue: false,
            swipeLabel: 'Swipe',
          },
          {
            id: makeId('sl'),
            name: '03-typography',
            layout: 'editorial',
            bgKind: 'solid',
            bg1: '#0f1419',
            bg2: '#1b2632',
            ink: '#f8fafc',
            accent: '#14b8a6',
            headline: 'Calm headlines beat giant loud boxes',
            body: 'Give captions breathing room and check contrast before exporting.',
            cta: '',
            handle: '@videenstudio',
            motif: 'frame',
            showSwipeCue: false,
            swipeLabel: 'Swipe',
          },
          {
            id: makeId('sl'),
            name: '04-export',
            layout: 'card',
            bgKind: 'solid',
            bg1: '#18222d',
            bg2: '#0f1419',
            ink: '#f8fafc',
            accent: '#2dd4bf',
            headline: 'Ship the cut with matching slides',
            body: 'Approve the storyboard, then save PNG, JPG, GIF, or SVG in one place.',
            cta: 'Save this guide',
            handle: '@videenstudio',
            motif: 'compass',
            showSwipeCue: false,
            swipeLabel: 'Swipe',
          },
        ];

    return {
      id: makeId('deck'),
      title: isThumb ? 'Night Press Thumbnail' : 'Pacing Notes for Short Video',
      format,
      status: 'storyboard',
      lookName: 'Night Press',
      fontFamily: 'serif',
      slides,
      updatedAt: now,
    };
  }

  if (lookId === 'field-note') {
    const slides: SlideItem[] = isThumb
      ? [
          {
            id: makeId('sl'),
            name: 'thumbnail-main',
            layout: 'thumbnail',
            bgKind: 'dots',
            bg1: '#e6eeea',
            bg2: '#d5e2db',
            ink: '#10201a',
            accent: '#166534',
            headline: 'Three cuts that fix pacing',
            body: '',
            cta: '',
            handle: '',
            motif: 'grid',
            showSwipeCue: false,
            swipeLabel: '',
          },
        ]
      : [
          {
            id: makeId('sl'),
            name: '01-hook',
            layout: 'editorial',
            bgKind: 'dots',
            bg1: '#e6eeea',
            bg2: '#d5e2db',
            ink: '#10201a',
            accent: '#166534',
            headline: 'Build a repeatable carousel system',
            body: 'Write the storyboard first, lock spacing and contrast, then export every frame once.',
            cta: '',
            handle: '@fieldnotes',
            motif: 'grid',
            showSwipeCue: true,
            swipeLabel: 'Swipe',
          },
          {
            id: makeId('sl'),
            name: '02-margins',
            layout: 'card',
            bgKind: 'solid',
            bg1: '#eff4f1',
            bg2: '#dce6e0',
            ink: '#10201a',
            accent: '#166534',
            headline: 'Keep every word inside 60 px margins',
            body: 'Platform crops shift by device. Generous edge space protects every line of type.',
            cta: '',
            handle: '@fieldnotes',
            motif: 'frame',
            showSwipeCue: false,
            swipeLabel: 'Swipe',
          },
          {
            id: makeId('sl'),
            name: '03-contrast',
            layout: 'split',
            bgKind: 'dots',
            bg1: '#e6eeea',
            bg2: '#d5e2db',
            ink: '#10201a',
            accent: '#166534',
            headline: 'Test contrast with math, not guesses',
            body: 'Aim for 4.5:1 on body copy and 3:1 or higher on display headlines.',
            cta: '',
            handle: '@fieldnotes',
            motif: 'bars',
            showSwipeCue: false,
            swipeLabel: 'Swipe',
          },
          {
            id: makeId('sl'),
            name: '04-cta',
            layout: 'poster',
            bgKind: 'solid',
            bg1: '#10201a',
            bg2: '#163026',
            ink: '#eef5f1',
            accent: '#4ade80',
            headline: 'Export PNG, JPG, GIF, and SVG offline',
            body: 'Zero third-party uploads. Every file renders straight in your browser.',
            cta: 'Follow @fieldnotes',
            handle: '@fieldnotes',
            motif: 'compass',
            showSwipeCue: false,
            swipeLabel: 'Swipe',
          },
        ];

    return {
      id: makeId('deck'),
      title: isThumb ? 'Field Note Thumbnail' : 'Carousel System Checklist',
      format,
      status: 'storyboard',
      lookName: 'Field Note',
      fontFamily: 'mono',
      slides,
      updatedAt: now,
    };
  }

  // Default: Swiss Grid
  const slides: SlideItem[] = isThumb
    ? [
        {
          id: makeId('sl'),
          name: 'thumbnail-main',
          layout: 'thumbnail',
          bgKind: 'grid',
          bg1: '#f4f6f8',
          bg2: '#e2e8f0',
          ink: '#0f172a',
          accent: '#1d4ed8',
          headline: 'Stop guessing your thumbnails',
          body: '',
          cta: '',
          handle: '',
          motif: 'frame',
          showSwipeCue: false,
          swipeLabel: '',
        },
      ]
    : [
        {
          id: makeId('sl'),
          name: '01-hook',
          layout: 'poster',
          bgKind: 'grid',
          bg1: '#f4f6f8',
          bg2: '#e2e8f0',
          ink: '#0f172a',
          accent: '#1d4ed8',
          headline: 'Turn one video into five sharp slides',
          body: 'Lead with a clear visual, keep each frame focused on one thought, and export once.',
          cta: '',
          handle: '@videenstudio',
          motif: 'frame',
          showSwipeCue: true,
          swipeLabel: 'Swipe',
        },
        {
          id: makeId('sl'),
          name: '02-storyboard',
          layout: 'split',
          bgKind: 'solid',
          bg1: '#ffffff',
          bg2: '#e2e8f0',
          ink: '#0f172a',
          accent: '#1d4ed8',
          headline: 'Approve the storyboard before exporting',
          body: 'Check hierarchy, spelling, and safe margins while every slide sits side by side.',
          cta: '',
          handle: '@videenstudio',
          motif: 'bars',
          showSwipeCue: false,
          swipeLabel: 'Swipe',
        },
        {
          id: makeId('sl'),
          name: '03-formats',
          layout: 'card',
          bgKind: 'grid',
          bg1: '#eef2f6',
          bg2: '#dbe4ee',
          ink: '#0f172a',
          accent: '#1d4ed8',
          headline: 'One deck, four export formats',
          body: 'Save crisp SVG vectors, sharp PNGs, compact JPGs, or a looping carousel GIF.',
          cta: '',
          handle: '@videenstudio',
          motif: 'orbit',
          showSwipeCue: false,
          swipeLabel: 'Swipe',
        },
        {
          id: makeId('sl'),
          name: '04-cta',
          layout: 'editorial',
          bgKind: 'solid',
          bg1: '#0f172a',
          bg2: '#1e293b',
          ink: '#f8fafc',
          accent: '#60a5fa',
          headline: 'Drop the slides onto your timeline',
          body: 'Reuse the approved frames as title cards, bumpers, or social posts.',
          cta: 'Try it in Videen',
          handle: '@videenstudio',
          motif: 'compass',
          showSwipeCue: false,
          swipeLabel: 'Swipe',
        },
      ];

  return {
    id: makeId('deck'),
    title: isThumb ? 'Swiss Grid Thumbnail' : 'Video to Carousel Deck',
    format,
    status: 'storyboard',
    lookName: 'Swiss Grid',
    fontFamily: 'sans',
    slides,
    updatedAt: now,
  };
}

export function createBlankSlide(deck: SlideDeck, index: number): SlideItem {
  const ref = deck.slides[Math.min(Math.max(0, index - 1), deck.slides.length - 1)];
  return {
    id: makeId('sl'),
    name: `slide-${String(index + 1).padStart(2, '0')}`,
    layout: deck.format === '16:9' ? 'thumbnail' : 'editorial',
    bgKind: ref?.bgKind === 'image' ? 'solid' : ref?.bgKind || 'solid',
    bg1: ref?.bg1 || '#f4f6f8',
    bg2: ref?.bg2 || '#e2e8f0',
    ink: ref?.ink || '#0f172a',
    accent: ref?.accent || '#1d4ed8',
    headline: 'Add a concise headline',
    body: 'Supporting sentence that adds one concrete fact or step.',
    cta: '',
    handle: ref?.handle || '',
    motif: 'frame',
    showSwipeCue: false,
    swipeLabel: 'Swipe',
  };
}

export function duplicateSlide(slide: SlideItem, nextIndex: number): SlideItem {
  return {
    ...slide,
    id: makeId('sl'),
    name: slugifySlideName(`${slide.name}-copy`, nextIndex),
    showSwipeCue: false,
  };
}

function asPlainObject(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function cleanText(v: unknown, maxLen: number, fallback = ''): string {
  if (typeof v !== 'string') return fallback;
  return v.replace(/\u0000/g, '').trim().slice(0, maxLen);
}

export function sanitizeSlideItem(raw: unknown, idx: number, format: SlideFormatId): SlideItem | null {
  const obj = asPlainObject(raw);
  if (!obj) return null;
  const layoutRaw = typeof obj.layout === 'string' ? obj.layout.trim() : '';
  const layout: SlideLayout = VALID_LAYOUTS.has(layoutRaw as SlideLayout)
    ? (layoutRaw as SlideLayout)
    : format === '16:9'
      ? 'thumbnail'
      : 'poster';

  const bgKindRaw = typeof obj.bgKind === 'string' ? obj.bgKind.trim() : '';
  let bgKind: SlideBgKind = VALID_BG_KINDS.has(bgKindRaw as SlideBgKind)
    ? (bgKindRaw as SlideBgKind)
    : 'solid';

  const imageDataUrl = safeImageDataUrl(obj.imageDataUrl);
  if (bgKind === 'image' && !imageDataUrl) {
    bgKind = 'solid';
  }

  const motifRaw = typeof obj.motif === 'string' ? obj.motif.trim() : '';
  const motif: SlideMotif = VALID_MOTIFS.has(motifRaw as SlideMotif)
    ? (motifRaw as SlideMotif)
    : 'none';

  const bg1 = normalizeHex(obj.bg1, '#f4f6f8');
  const bg2 = normalizeHex(obj.bg2, '#e2e8f0');
  const ink = normalizeHex(obj.ink, '#0f172a');
  const accent = normalizeHex(obj.accent, '#1d4ed8');
  const headline = cleanText(obj.headline, 180, 'Untitled slide');
  const body = cleanText(obj.body, 420, '');
  const cta = cleanText(obj.cta, 80, '');
  const handle = cleanText(obj.handle, 64, '');
  const name = slugifySlideName(cleanText(obj.name, 48, ''), idx);
  const swipeLabel = cleanText(obj.swipeLabel, 24, 'Swipe') || 'Swipe';
  const showSwipeCue =
    format === '16:9'
      ? false
      : typeof obj.showSwipeCue === 'boolean'
        ? obj.showSwipeCue
        : idx === 0;

  return {
    id: cleanText(obj.id, 64, '') || makeId('sl'),
    name,
    layout,
    bgKind,
    bg1,
    bg2,
    ink,
    accent,
    headline,
    body,
    cta,
    handle,
    motif,
    showSwipeCue,
    swipeLabel,
    ...(imageDataUrl ? { imageDataUrl } : {}),
  };
}

export function sanitizeSlideDeck(raw: unknown): SlideDeck | null {
  const obj = asPlainObject(raw);
  if (!obj) return null;
  if (!Array.isArray(obj.slides) || obj.slides.length === 0) return null;

  const formatRaw = typeof obj.format === 'string' ? obj.format.trim() : '';
  const format: SlideFormatId = VALID_FORMATS.has(formatRaw as SlideFormatId)
    ? (formatRaw as SlideFormatId)
    : '4:5';

  const fontRaw = typeof obj.fontFamily === 'string' ? obj.fontFamily.trim() : '';
  const fontFamily: SlideFontFamily = VALID_FONTS.has(fontRaw as SlideFontFamily)
    ? (fontRaw as SlideFontFamily)
    : 'sans';

  const status: SlideDeckStatus = obj.status === 'approved' ? 'approved' : 'storyboard';
  const slides: SlideItem[] = [];
  for (let i = 0; i < Math.min(obj.slides.length, MAX_SLIDES_PER_DECK); i++) {
    const clean = sanitizeSlideItem(obj.slides[i], i, format);
    if (clean) slides.push(clean);
  }
  if (!slides.length) return null;

  return {
    id: cleanText(obj.id, 64, '') || makeId('deck'),
    title: cleanText(obj.title, 100, 'Untitled Carousel'),
    format,
    status,
    lookName: cleanText(obj.lookName, 60, 'Custom Look'),
    fontFamily,
    slides,
    updatedAt: typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : Date.now(),
  };
}

function stripJsonFences(raw: string): string {
  const trimmed = (raw || '').trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) return fence[1].trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) return trimmed.slice(start, end + 1);
  return trimmed;
}

export function parseAiSlideDeckPayload(raw: string): { summary: string; slideDeck: SlideDeck } | null {
  try {
    const parsed = JSON.parse(stripJsonFences(raw));
    const obj = asPlainObject(parsed);
    if (!obj) return null;
    const candidate = obj.slideDeck ? obj.slideDeck : Array.isArray(obj.slides) ? obj : null;
    if (!candidate) return null;
    const deck = sanitizeSlideDeck(candidate);
    if (!deck) return null;
    // Always land AI-generated decks in storyboard gate unless explicitly approved later in UI
    deck.status = 'storyboard';
    const summary =
      typeof obj.summary === 'string' && obj.summary.trim()
        ? obj.summary.trim()
        : `Created ${deck.slides.length}-slide ${SLIDE_FORMATS[deck.format].label} storyboard (${deck.lookName}).`;
    return { summary, slideDeck: deck };
  } catch {
    return null;
  }
}
