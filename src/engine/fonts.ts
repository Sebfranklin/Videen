export interface TextFontOption {
  id: string;
  label: string;
  category: 'Sans' | 'Serif' | 'Display' | 'Mono' | 'Script';
  css: string;
}

export const DEFAULT_TEXT_FONT =
  '"IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

export const TEXT_FONTS: readonly TextFontOption[] = [
  {
    id: 'plex-sans',
    label: 'IBM Plex Sans',
    category: 'Sans',
    css: DEFAULT_TEXT_FONT,
  },
  {
    id: 'futura',
    label: 'Futura Geometric',
    category: 'Sans',
    css: '"Futura", "Century Gothic", "Avenir Next", "Avenir", sans-serif',
  },
  {
    id: 'trebuchet',
    label: 'Trebuchet Humanist',
    category: 'Sans',
    css: '"Trebuchet MS", "Gill Sans", "Segoe UI", sans-serif',
  },
  {
    id: 'optima',
    label: 'Optima Clean',
    category: 'Sans',
    css: '"Optima", "Candara", "Segoe UI", sans-serif',
  },
  {
    id: 'georgia',
    label: 'Georgia Serif',
    category: 'Serif',
    css: 'Georgia, "Times New Roman", serif',
  },
  {
    id: 'baskerville',
    label: 'Baskerville Editorial',
    category: 'Serif',
    css: '"Baskerville", "Book Antiqua", Georgia, serif',
  },
  {
    id: 'palatino',
    label: 'Palatino Literary',
    category: 'Serif',
    css: '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif',
  },
  {
    id: 'didot',
    label: 'Didot Classic',
    category: 'Serif',
    css: '"Didot", "Bodoni MT", "Times New Roman", serif',
  },
  {
    id: 'impact',
    label: 'Impact Condensed',
    category: 'Display',
    css: '"Impact", "Haettenschweiler", "Arial Narrow", sans-serif',
  },
  {
    id: 'arial-black',
    label: 'Heavy Display',
    category: 'Display',
    css: '"Arial Black", "Segoe UI Black", "IBM Plex Sans", sans-serif',
  },
  {
    id: 'plex-mono',
    label: 'IBM Plex Mono',
    category: 'Mono',
    css: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  {
    id: 'courier',
    label: 'Courier Typewriter',
    category: 'Mono',
    css: '"Courier New", Courier, "IBM Plex Mono", monospace',
  },
  {
    id: 'script',
    label: 'Brush Script',
    category: 'Script',
    css: '"Snell Roundhand", "Brush Script MT", "Segoe Script", cursive',
  },
] as const;

export const TEXT_FONT_GROUPS: readonly TextFontOption['category'][] = [
  'Sans',
  'Serif',
  'Display',
  'Mono',
  'Script',
];

const LEGACY_FONT_MAP: Record<string, string> = {
  '"DM Sans", sans-serif': DEFAULT_TEXT_FONT,
  'DM Sans': DEFAULT_TEXT_FONT,
};

export function resolveFontCss(value?: string | null): string {
  const trimmed = (value || '').trim();
  if (!trimmed) return DEFAULT_TEXT_FONT;
  if (LEGACY_FONT_MAP[trimmed]) return LEGACY_FONT_MAP[trimmed];
  const byId = TEXT_FONTS.find((f) => f.id === trimmed.toLowerCase());
  if (byId) return byId.css;
  const byLabel = TEXT_FONTS.find((f) => f.label.toLowerCase() === trimmed.toLowerCase());
  if (byLabel) return byLabel.css;
  return trimmed;
}

export function normalizeFontValue(value?: string | null): string {
  const trimmed = (value || '').trim();
  if (!trimmed) return DEFAULT_TEXT_FONT;
  const match = TEXT_FONTS.find((f) => f.css === trimmed);
  if (match) return match.css;
  return resolveFontCss(trimmed);
}
