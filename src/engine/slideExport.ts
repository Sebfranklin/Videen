import {
  SLIDE_FORMATS,
  SlideDeck,
  SlideItem,
  hexToRgb,
  slideFontCss,
  slugifySlideName,
} from './slideDeck';

export interface RenderSlideOptions {
  showSafeMargins?: boolean;
  includeFontImport?: boolean;
}

function escapeXml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapTextLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const clean = (text || '').trim();
  if (!clean) return [];
  const paragraphs = clean.split(/\n+/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length <= maxCharsPerLine) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        if (word.length > maxCharsPerLine) {
          let rest = word;
          while (rest.length > maxCharsPerLine && lines.length < maxLines) {
            lines.push(rest.slice(0, maxCharsPerLine));
            rest = rest.slice(maxCharsPerLine);
          }
          current = rest;
        } else {
          current = word;
        }
      }
      if (lines.length >= maxLines) break;
    }
    if (current && lines.length < maxLines) {
      lines.push(current);
    }
    if (lines.length >= maxLines) break;
  }

  return lines.slice(0, maxLines);
}

interface SlideLayoutMetrics {
  w: number;
  h: number;
  margin: number;
  headlineSize: number;
  headlineLineHeight: number;
  headlineX: number;
  headlineY: number;
  headlineChars: number;
  bodySize: number;
  bodyLineHeight: number;
  bodyChars: number;
  bodyGap: number;
  motifX: number;
  motifY: number;
  motifSize: number;
  textMaxWidth: number;
}

function computeSlideLayoutMetrics(slide: SlideItem, deck: SlideDeck): SlideLayoutMetrics {
  const spec = SLIDE_FORMATS[deck.format];
  const w = spec.width;
  const h = spec.height;
  const margin = spec.safeMargin;
  const isThumb = deck.format === '16:9' || slide.layout === 'thumbnail';
  const headlineLen = (slide.headline || '').length;

  if (isThumb) {
    const headlineSize = headlineLen > 34 ? 86 : headlineLen > 24 ? 98 : 112;
    return {
      w,
      h,
      margin,
      headlineSize,
      headlineLineHeight: Math.round(headlineSize * 1.02),
      headlineX: margin,
      headlineY: Math.round(h * 0.27),
      headlineChars: headlineLen > 34 ? 19 : 15,
      bodySize: 34,
      bodyLineHeight: 46,
      bodyChars: 34,
      bodyGap: 32,
      motifX: Math.round(w * 0.68),
      motifY: Math.round(h * 0.14),
      motifSize: Math.round(Math.min(w, h) * 0.42),
      textMaxWidth: Math.round(w * 0.62),
    };
  }

  const baseHead = headlineLen > 60 ? 64 : headlineLen > 38 ? 78 : 92;
  const bodySize = deck.format === '1:1' ? 32 : 36;
  const bodyLineHeight = Math.round(bodySize * 1.38);
  const textMaxWidth = w - margin * 2;
  const headlineChars = Math.max(12, Math.floor((textMaxWidth / (baseHead * 0.56))));
  const bodyChars = Math.max(22, Math.floor(textMaxWidth / (bodySize * 0.53)));

  if (slide.layout === 'split') {
    return {
      w,
      h,
      margin,
      headlineSize: Math.round(baseHead * 0.9),
      headlineLineHeight: Math.round(baseHead * 0.9 * 1.08),
      headlineX: margin,
      headlineY: Math.round(h * 0.5),
      headlineChars: Math.max(12, Math.floor(textMaxWidth / (baseHead * 0.51))),
      bodySize,
      bodyLineHeight,
      bodyChars,
      bodyGap: 28,
      motifX: Math.round(w * 0.5 - Math.min(w, h) * 0.22),
      motifY: Math.round(h * 0.1),
      motifSize: Math.round(Math.min(w, h) * 0.44),
      textMaxWidth,
    };
  }

  if (slide.layout === 'card') {
    return {
      w,
      h,
      margin: margin + 32,
      headlineSize: Math.round(baseHead * 0.88),
      headlineLineHeight: Math.round(baseHead * 0.88 * 1.08),
      headlineX: margin + 32,
      headlineY: Math.round(h * 0.31),
      headlineChars: Math.max(12, Math.floor((textMaxWidth - 64) / (baseHead * 0.5))),
      bodySize: bodySize - 2,
      bodyLineHeight: Math.round((bodySize - 2) * 1.4),
      bodyChars: Math.max(20, Math.floor((textMaxWidth - 64) / ((bodySize - 2) * 0.53))),
      bodyGap: 28,
      motifX: w - margin - 260,
      motifY: h - margin - 310,
      motifSize: 210,
      textMaxWidth: textMaxWidth - 64,
    };
  }

  if (slide.layout === 'editorial') {
    return {
      w,
      h,
      margin,
      headlineSize: Math.round(baseHead * 0.94),
      headlineLineHeight: Math.round(baseHead * 0.94 * 1.06),
      headlineX: margin,
      headlineY: Math.round(h * 0.22),
      headlineChars,
      bodySize,
      bodyLineHeight,
      bodyChars,
      bodyGap: 32,
      motifX: w - margin - Math.round(w * 0.34),
      motifY: Math.round(h * 0.58),
      motifSize: Math.round(w * 0.32),
      textMaxWidth,
    };
  }

  // poster (default)
  return {
    w,
    h,
    margin,
    headlineSize: baseHead,
    headlineLineHeight: Math.round(baseHead * 1.04),
    headlineX: margin,
    headlineY: Math.round(h * 0.48),
    headlineChars,
    bodySize,
    bodyLineHeight,
    bodyChars,
    bodyGap: 28,
    motifX: w - margin - Math.round(w * 0.38),
    motifY: Math.round(margin + h * 0.04),
    motifSize: Math.round(w * 0.36),
    textMaxWidth,
  };
}

function renderMotifSvg(slide: SlideItem, m: SlideLayoutMetrics): string {
  if (slide.motif === 'none') return '';
  const { motifX: x, motifY: y, motifSize: s } = m;
  const accent = slide.accent;
  const ink = slide.ink;

  switch (slide.motif) {
    case 'orbit': {
      const cx = x + s * 0.5;
      const cy = y + s * 0.5;
      return `<g opacity="0.9">
        <circle cx="${cx}" cy="${cy}" r="${s * 0.42}" fill="none" stroke="${ink}" stroke-opacity="0.2" stroke-width="3"/>
        <circle cx="${cx}" cy="${cy}" r="${s * 0.26}" fill="none" stroke="${accent}" stroke-width="5"/>
        <circle cx="${cx + s * 0.26}" cy="${cy}" r="${s * 0.055}" fill="${accent}"/>
        <circle cx="${cx - s * 0.29}" cy="${cy + s * 0.29}" r="${s * 0.045}" fill="${ink}" fill-opacity="0.55"/>
      </g>`;
    }
    case 'bars': {
      const bw = s * 0.14;
      const gap = s * 0.06;
      const heights = [0.42, 0.72, 0.92, 0.58, 0.8];
      return `<g>
        ${heights
          .map((frac, idx) => {
            const bh = s * frac;
            const bx = x + idx * (bw + gap);
            const by = y + s - bh;
            const fill = idx === 2 ? accent : ink;
            const op = idx === 2 ? '0.92' : '0.16';
            return `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="6" fill="${fill}" fill-opacity="${op}"/>`;
          })
          .join('')}
      </g>`;
    }
    case 'frame': {
      const pad = s * 0.12;
      return `<g>
        <rect x="${x}" y="${y}" width="${s}" height="${s}" rx="12" fill="none" stroke="${ink}" stroke-opacity="0.22" stroke-width="3"/>
        <rect x="${x + pad}" y="${y + pad}" width="${s - pad * 2}" height="${s * 0.42}" rx="8" fill="${accent}" fill-opacity="0.92"/>
        <rect x="${x + pad}" y="${y + pad + s * 0.5}" width="${s * 0.48}" height="${s * 0.07}" rx="4" fill="${ink}" fill-opacity="0.28"/>
        <rect x="${x + pad}" y="${y + pad + s * 0.62}" width="${s * 0.34}" height="${s * 0.055}" rx="4" fill="${ink}" fill-opacity="0.18"/>
      </g>`;
    }
    case 'compass': {
      const cx = x + s * 0.5;
      const cy = y + s * 0.5;
      const r = s * 0.42;
      return `<g>
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${ink}" stroke-opacity="0.22" stroke-width="3"/>
        <line x1="${cx}" y1="${cy - r}" x2="${cx}" y2="${cy + r}" stroke="${ink}" stroke-opacity="0.18" stroke-width="2"/>
        <line x1="${cx - r}" y1="${cy}" x2="${cx + r}" y2="${cy}" stroke="${ink}" stroke-opacity="0.18" stroke-width="2"/>
        <polygon points="${cx},${cy - r * 0.72} ${cx + r * 0.18},${cy} ${cx},${cy + r * 0.72} ${cx - r * 0.18},${cy}" fill="${accent}" fill-opacity="0.9"/>
      </g>`;
    }
    case 'grid': {
      const cells = 3;
      const gap = s * 0.08;
      const cell = (s - gap * (cells - 1)) / cells;
      const parts: string[] = [];
      for (let r = 0; r < cells; r++) {
        for (let c = 0; c < cells; c++) {
          const isAccent = (r === 0 && c === 2) || (r === 1 && c === 1);
          parts.push(
            `<rect x="${x + c * (cell + gap)}" y="${y + r * (cell + gap)}" width="${cell}" height="${cell}" rx="6" fill="${
              isAccent ? accent : ink
            }" fill-opacity="${isAccent ? '0.9' : '0.14'}"/>`
          );
        }
      }
      return `<g>${parts.join('')}</g>`;
    }
    default:
      return '';
  }
}

export function renderSlideToSvg(slide: SlideItem, deck: SlideDeck, opts?: RenderSlideOptions): string {
  const m = computeSlideLayoutMetrics(slide, deck);
  const { w, h, margin } = m;
  const fontCss = slideFontCss(deck.fontFamily);
  const safeId = slugifySlideName(slide.id || 's', 0).replace(/[^a-z0-9]/g, '') || 's';

  const defs: string[] = [];
  let bgMarkup = `<rect x="0" y="0" width="${w}" height="${h}" fill="${escapeXml(slide.bg1)}"/>`;

  if (slide.bgKind === 'gradient') {
    defs.push(
      `<linearGradient id="bg_${safeId}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${escapeXml(slide.bg1)}"/>
        <stop offset="100%" stop-color="${escapeXml(slide.bg2)}"/>
      </linearGradient>`
    );
    bgMarkup = `<rect x="0" y="0" width="${w}" height="${h}" fill="url(#bg_${safeId})"/>`;
  } else if (slide.bgKind === 'grid') {
    defs.push(
      `<pattern id="pat_${safeId}" width="54" height="54" patternUnits="userSpaceOnUse">
        <path d="M 54 0 L 0 0 0 54" fill="none" stroke="${escapeXml(slide.ink)}" stroke-opacity="0.08" stroke-width="1.5"/>
      </pattern>`
    );
    bgMarkup += `<rect x="0" y="0" width="${w}" height="${h}" fill="url(#pat_${safeId})"/>`;
  } else if (slide.bgKind === 'dots') {
    defs.push(
      `<pattern id="pat_${safeId}" width="40" height="40" patternUnits="userSpaceOnUse">
        <circle cx="8" cy="8" r="2.2" fill="${escapeXml(slide.ink)}" fill-opacity="0.14"/>
      </pattern>`
    );
    bgMarkup += `<rect x="0" y="0" width="${w}" height="${h}" fill="url(#pat_${safeId})"/>`;
  } else if (slide.bgKind === 'image' && slide.imageDataUrl) {
    bgMarkup += `<image href="${escapeXml(slide.imageDataUrl)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/>`;
    // Flat scrim to preserve text legibility
    bgMarkup += `<rect x="0" y="0" width="${w}" height="${h}" fill="${escapeXml(slide.bg1)}" fill-opacity="0.58"/>`;
  }

  let layoutChrome = '';
  if (slide.layout === 'split' && deck.format !== '16:9') {
    layoutChrome = `<rect x="0" y="0" width="${w}" height="${Math.round(h * 0.42)}" fill="${escapeXml(
      slide.bg2
    )}" fill-opacity="0.62"/>`;
  } else if (slide.layout === 'card' && deck.format !== '16:9') {
    layoutChrome = `<rect x="${margin - 36}" y="${Math.round(h * 0.16)}" width="${
      w - (margin - 36) * 2
    }" height="${Math.round(h * 0.68)}" rx="24" fill="${escapeXml(slide.bg1)}" stroke="${escapeXml(
      slide.ink
    )}" stroke-opacity="0.14" stroke-width="2"/>`;
  }

  const headlineLines = wrapTextLines(slide.headline, m.headlineChars, 4);
  const bodyLines = deck.format === '16:9' ? [] : wrapTextLines(slide.body, m.bodyChars, 5);

  const headlineSvg = headlineLines
    .map(
      (line, idx) =>
        `<text x="${m.headlineX}" y="${m.headlineY + idx * m.headlineLineHeight}" fill="${escapeXml(
          slide.ink
        )}" font-family="${escapeXml(fontCss)}" font-size="${
          m.headlineSize
        }" font-weight="700" letter-spacing="-0.025em">${escapeXml(line)}</text>`
    )
    .join('\n');

  const bodyStartY = m.headlineY + headlineLines.length * m.headlineLineHeight + m.bodyGap;
  const bodySvg = bodyLines
    .map(
      (line, idx) =>
        `<text x="${m.headlineX}" y="${bodyStartY + idx * m.bodyLineHeight}" fill="${escapeXml(
          slide.ink
        )}" fill-opacity="0.86" font-family="${escapeXml(fontCss)}" font-size="${
          m.bodySize
        }" font-weight="400">${escapeXml(line)}</text>`
    )
    .join('\n');

  let ctaSvg = '';
  if (slide.cta && deck.format !== '16:9') {
    const ctaFontSize = 30;
    const ctaPadX = 34;
    const ctaW = Math.min(w - margin * 2, Math.max(240, slide.cta.length * 19 + ctaPadX * 2));
    const ctaH = 74;
    const ctaX = m.headlineX;
    const ctaY = Math.min(h - margin - 130, bodyStartY + bodyLines.length * m.bodyLineHeight + 48);
    // Pick contrasting ink for the accent CTA button
    const [ar, ag, ab] = hexToRgb(slide.accent);
    const luma = 0.2126 * ar + 0.7152 * ag + 0.0722 * ab;
    const ctaTextColor = luma > 155 ? '#0f172a' : '#f8fafc';
    ctaSvg = `<g>
      <rect x="${ctaX}" y="${ctaY}" width="${ctaW}" height="${ctaH}" rx="12" fill="${escapeXml(slide.accent)}"/>
      <text x="${ctaX + ctaPadX}" y="${ctaY + 47}" fill="${ctaTextColor}" font-family="${escapeXml(
        fontCss
      )}" font-size="${ctaFontSize}" font-weight="600">${escapeXml(slide.cta)}</text>
    </g>`;
  }

  const footerY = h - margin;
  const handleSvg =
    slide.handle && deck.format !== '16:9'
      ? `<text x="${margin}" y="${footerY}" fill="${escapeXml(
          slide.ink
        )}" fill-opacity="0.72" font-family="${escapeXml(fontCss)}" font-size="26" font-weight="500">${escapeXml(
          slide.handle
        )}</text>`
      : '';

  const swipeSvg =
    slide.showSwipeCue && deck.format !== '16:9'
      ? `<g>
          <text x="${w - margin - 52}" y="${footerY}" text-anchor="end" fill="${escapeXml(
            slide.ink
          )}" fill-opacity="0.82" font-family="${escapeXml(fontCss)}" font-size="26" font-weight="500">${escapeXml(
            slide.swipeLabel || 'Swipe'
          )}</text>
          <path d="M ${w - margin - 40} ${footerY - 9} L ${w - margin - 6} ${footerY - 9} M ${
            w - margin - 17
          } ${footerY - 20} L ${w - margin - 6} ${footerY - 9} L ${w - margin - 17} ${
            footerY + 2
          }" fill="none" stroke="${escapeXml(slide.accent)}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
        </g>`
      : '';

  let safeGuideSvg = '';
  if (opts?.showSafeMargins) {
    safeGuideSvg = `<g pointer-events="none">
      <rect x="${margin}" y="${margin}" width="${w - margin * 2}" height="${
        h - margin * 2
      }" fill="none" stroke="${escapeXml(slide.accent)}" stroke-opacity="0.55" stroke-width="2" stroke-dasharray="10 8"/>
      ${
        deck.format === '16:9'
          ? `<rect x="${w - 200}" y="${h - 90}" width="200" height="90" fill="#000000" fill-opacity="0.45" stroke="#ef4444" stroke-width="2" stroke-dasharray="6 4"/>
             <text x="${w - 100}" y="${h - 38}" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="20" font-weight="600">YT Time</text>`
          : ''
      }
    </g>`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${escapeXml(
    slide.headline
  )}">
  ${defs.length ? `<defs>${defs.join('\n')}</defs>` : ''}
  ${bgMarkup}
  ${layoutChrome}
  ${renderMotifSvg(slide, m)}
  ${headlineSvg}
  ${bodySvg}
  ${ctaSvg}
  ${handleSvg}
  ${swipeSvg}
  ${safeGuideSvg}
</svg>`;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load slide image'));
    img.src = src;
  });
}

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawMotifCanvas(ctx: CanvasRenderingContext2D, slide: SlideItem, m: SlideLayoutMetrics): void {
  if (slide.motif === 'none') return;
  const { motifX: x, motifY: y, motifSize: s } = m;
  ctx.save();
  switch (slide.motif) {
    case 'orbit': {
      const cx = x + s * 0.5;
      const cy = y + s * 0.5;
      ctx.strokeStyle = slide.ink;
      ctx.globalAlpha = 0.2;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.42, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = slide.accent;
      ctx.globalAlpha = 0.92;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.26, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = slide.accent;
      ctx.beginPath();
      ctx.arc(cx + s * 0.26, cy, s * 0.055, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = slide.ink;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(cx - s * 0.29, cy + s * 0.29, s * 0.045, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'bars': {
      const bw = s * 0.14;
      const gap = s * 0.06;
      const heights = [0.42, 0.72, 0.92, 0.58, 0.8];
      heights.forEach((frac, idx) => {
        const bh = s * frac;
        const bx = x + idx * (bw + gap);
        const by = y + s - bh;
        ctx.fillStyle = idx === 2 ? slide.accent : slide.ink;
        ctx.globalAlpha = idx === 2 ? 0.92 : 0.16;
        fillRoundRect(ctx, bx, by, bw, bh, 6);
        ctx.fill();
      });
      break;
    }
    case 'frame': {
      const pad = s * 0.12;
      ctx.strokeStyle = slide.ink;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 3;
      fillRoundRect(ctx, x, y, s, s, 12);
      ctx.stroke();

      ctx.fillStyle = slide.accent;
      ctx.globalAlpha = 0.92;
      fillRoundRect(ctx, x + pad, y + pad, s - pad * 2, s * 0.42, 8);
      ctx.fill();

      ctx.fillStyle = slide.ink;
      ctx.globalAlpha = 0.28;
      fillRoundRect(ctx, x + pad, y + pad + s * 0.5, s * 0.48, s * 0.07, 4);
      ctx.fill();

      ctx.globalAlpha = 0.18;
      fillRoundRect(ctx, x + pad, y + pad + s * 0.62, s * 0.34, s * 0.055, 4);
      ctx.fill();
      break;
    }
    case 'compass': {
      const cx = x + s * 0.5;
      const cy = y + s * 0.5;
      const r = s * 0.42;
      ctx.strokeStyle = slide.ink;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = 0.18;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx, cy + r);
      ctx.moveTo(cx - r, cy);
      ctx.lineTo(cx + r, cy);
      ctx.stroke();

      ctx.fillStyle = slide.accent;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.72);
      ctx.lineTo(cx + r * 0.18, cy);
      ctx.lineTo(cx, cy + r * 0.72);
      ctx.lineTo(cx - r * 0.18, cy);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'grid': {
      const cells = 3;
      const gap = s * 0.08;
      const cell = (s - gap * (cells - 1)) / cells;
      for (let r = 0; r < cells; r++) {
        for (let c = 0; c < cells; c++) {
          const isAccent = (r === 0 && c === 2) || (r === 1 && c === 1);
          ctx.fillStyle = isAccent ? slide.accent : slide.ink;
          ctx.globalAlpha = isAccent ? 0.9 : 0.14;
          fillRoundRect(ctx, x + c * (cell + gap), y + r * (cell + gap), cell, cell, 6);
          ctx.fill();
        }
      }
      break;
    }
    default:
      break;
  }
  ctx.restore();
}

export async function renderSlideToCanvas(
  slide: SlideItem,
  deck: SlideDeck,
  scale = 1,
  opts?: { targetWidth?: number; opaqueBg?: boolean }
): Promise<HTMLCanvasElement> {
  const m = computeSlideLayoutMetrics(slide, deck);
  const effectiveScale = opts?.targetWidth ? opts.targetWidth / m.w : scale;
  const cw = Math.max(1, Math.round(m.w * effectiveScale));
  const ch = Math.max(1, Math.round(m.h * effectiveScale));

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.save();
  ctx.scale(effectiveScale, effectiveScale);

  // Base background
  ctx.fillStyle = slide.bg1;
  ctx.fillRect(0, 0, m.w, m.h);

  if (slide.bgKind === 'gradient') {
    const grad = ctx.createLinearGradient(0, 0, m.w, m.h);
    grad.addColorStop(0, slide.bg1);
    grad.addColorStop(1, slide.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, m.w, m.h);
  } else if (slide.bgKind === 'grid') {
    ctx.save();
    ctx.strokeStyle = slide.ink;
    ctx.globalAlpha = 0.08;
    ctx.lineWidth = 1.5;
    for (let x = 0; x <= m.w; x += 54) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, m.h);
      ctx.stroke();
    }
    for (let y = 0; y <= m.h; y += 54) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(m.w, y);
      ctx.stroke();
    }
    ctx.restore();
  } else if (slide.bgKind === 'dots') {
    ctx.save();
    ctx.fillStyle = slide.ink;
    ctx.globalAlpha = 0.14;
    for (let y = 8; y < m.h; y += 40) {
      for (let x = 8; x < m.w; x += 40) {
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  } else if (slide.bgKind === 'image' && slide.imageDataUrl) {
    try {
      const img = await loadHtmlImage(slide.imageDataUrl);
      const ir = img.width / Math.max(1, img.height);
      const cr = m.w / Math.max(1, m.h);
      let dw = m.w;
      let dh = m.h;
      let dx = 0;
      let dy = 0;
      if (ir > cr) {
        dw = m.h * ir;
        dx = -(dw - m.w) / 2;
      } else {
        dh = m.w / ir;
        dy = -(dh - m.h) / 2;
      }
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.save();
      ctx.fillStyle = slide.bg1;
      ctx.globalAlpha = 0.58;
      ctx.fillRect(0, 0, m.w, m.h);
      ctx.restore();
    } catch {
      // Keep solid bg1 fallback if image fails to decode
    }
  }

  // Layout chrome
  if (slide.layout === 'split' && deck.format !== '16:9') {
    ctx.save();
    ctx.fillStyle = slide.bg2;
    ctx.globalAlpha = 0.62;
    ctx.fillRect(0, 0, m.w, Math.round(m.h * 0.42));
    ctx.restore();
  } else if (slide.layout === 'card' && deck.format !== '16:9') {
    ctx.save();
    ctx.fillStyle = slide.bg1;
    fillRoundRect(ctx, m.margin - 36, Math.round(m.h * 0.16), m.w - (m.margin - 36) * 2, Math.round(m.h * 0.68), 24);
    ctx.fill();
    ctx.strokeStyle = slide.ink;
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  drawMotifCanvas(ctx, slide, m);

  const fontCss = slideFontCss(deck.fontFamily);
  ctx.textBaseline = 'alphabetic';

  const headlineLines = wrapTextLines(slide.headline, m.headlineChars, 4);
  ctx.font = `700 ${m.headlineSize}px ${fontCss}`;
  ctx.fillStyle = slide.ink;
  headlineLines.forEach((line, idx) => {
    ctx.fillText(line, m.headlineX, m.headlineY + idx * m.headlineLineHeight);
  });

  const bodyLines = deck.format === '16:9' ? [] : wrapTextLines(slide.body, m.bodyChars, 5);
  const bodyStartY = m.headlineY + headlineLines.length * m.headlineLineHeight + m.bodyGap;
  ctx.save();
  ctx.font = `400 ${m.bodySize}px ${fontCss}`;
  ctx.fillStyle = slide.ink;
  ctx.globalAlpha = 0.86;
  bodyLines.forEach((line, idx) => {
    ctx.fillText(line, m.headlineX, bodyStartY + idx * m.bodyLineHeight);
  });
  ctx.restore();

  if (slide.cta && deck.format !== '16:9') {
    const ctaW = Math.min(m.w - m.margin * 2, Math.max(240, slide.cta.length * 19 + 68));
    const ctaH = 74;
    const ctaX = m.headlineX;
    const ctaY = Math.min(m.h - m.margin - 130, bodyStartY + bodyLines.length * m.bodyLineHeight + 48);
    ctx.fillStyle = slide.accent;
    fillRoundRect(ctx, ctaX, ctaY, ctaW, ctaH, 12);
    ctx.fill();

    const [ar, ag, ab] = hexToRgb(slide.accent);
    const luma = 0.2126 * ar + 0.7152 * ag + 0.0722 * ab;
    ctx.fillStyle = luma > 155 ? '#0f172a' : '#f8fafc';
    ctx.font = `600 30px ${fontCss}`;
    ctx.fillText(slide.cta, ctaX + 34, ctaY + 47);
  }

  const footerY = m.h - m.margin;
  if (slide.handle && deck.format !== '16:9') {
    ctx.save();
    ctx.fillStyle = slide.ink;
    ctx.globalAlpha = 0.72;
    ctx.font = `500 26px ${fontCss}`;
    ctx.fillText(slide.handle, m.margin, footerY);
    ctx.restore();
  }

  if (slide.showSwipeCue && deck.format !== '16:9') {
    ctx.save();
    ctx.fillStyle = slide.ink;
    ctx.globalAlpha = 0.82;
    ctx.font = `500 26px ${fontCss}`;
    ctx.textAlign = 'right';
    ctx.fillText(slide.swipeLabel || 'Swipe', m.w - m.margin - 52, footerY);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = slide.accent;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(m.w - m.margin - 40, footerY - 9);
    ctx.lineTo(m.w - m.margin - 6, footerY - 9);
    ctx.moveTo(m.w - m.margin - 17, footerY - 20);
    ctx.lineTo(m.w - m.margin - 6, footerY - 9);
    ctx.lineTo(m.w - m.margin - 17, footerY + 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
  return canvas;
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error(`Failed to encode ${mime}`));
      },
      mime,
      quality
    );
  });
}

export function exportSlideAsSvgBlob(slide: SlideItem, deck: SlideDeck): Blob {
  const svg = renderSlideToSvg(slide, deck, { showSafeMargins: false });
  return new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
}

export async function exportSlideAsPngBlob(slide: SlideItem, deck: SlideDeck, scale = 2): Promise<Blob> {
  const canvas = await renderSlideToCanvas(slide, deck, scale);
  return canvasToBlob(canvas, 'image/png');
}

export async function exportSlideAsJpgBlob(
  slide: SlideItem,
  deck: SlideDeck,
  scale = 2,
  quality = 0.92
): Promise<Blob> {
  const canvas = await renderSlideToCanvas(slide, deck, scale, { opaqueBg: true });
  return canvasToBlob(canvas, 'image/jpeg', Math.max(0.4, Math.min(1, quality)));
}

// ============================================================================
// Pure-TypeScript Animated GIF89a Encoder (Zero External Dependencies)
// ============================================================================

// Fixed 256-color palette: 6x6x6 RGB cube (216 colors) + 40-step neutral grayscale ramp.
// Fast, deterministic, crisp for both editorial flat designs and photographs.
function buildGifPalette(): { rgb: Uint8Array; lookup: Uint8Array } {
  const rgb = new Uint8Array(256 * 3);
  const steps = [0, 51, 102, 153, 204, 255];
  let idx = 0;
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        rgb[idx * 3] = steps[r];
        rgb[idx * 3 + 1] = steps[g];
        rgb[idx * 3 + 2] = steps[b];
        idx++;
      }
    }
  }
  for (let i = 0; i < 40; i++) {
    const v = Math.round((i / 39) * 255);
    rgb[idx * 3] = v;
    rgb[idx * 3 + 1] = v;
    rgb[idx * 3 + 2] = v;
    idx++;
  }
  return { rgb, lookup: new Uint8Array(0) };
}

const GIF_PALETTE = buildGifPalette().rgb;

function quantizeRgbaToPalette(rgba: Uint8ClampedArray, pixelCount: number): Uint8Array {
  const out = new Uint8Array(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    const off = i * 4;
    const r = rgba[off];
    const g = rgba[off + 1];
    const b = rgba[off + 2];
    // Nearest in 6x6x6 cube
    const ri = Math.round(r / 51);
    const gi = Math.round(g / 51);
    const bi = Math.round(b / 51);
    const cubeIdx = ri * 36 + gi * 6 + bi;
    const drC = r - ri * 51;
    const dgC = g - gi * 51;
    const dbC = b - bi * 51;
    const cubeErr = drC * drC + dgC * dgC + dbC * dbC;

    // Nearest in 40-step grayscale ramp (keeps neutral UI/text razor crisp)
    const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    const grayStep = Math.round((lum / 255) * 39);
    const gv = Math.round((grayStep / 39) * 255);
    const drG = r - gv;
    const dgG = g - gv;
    const dbG = b - gv;
    const grayErr = drG * drG + dgG * dgG + dbG * dbG;

    out[i] = grayErr < cubeErr ? 216 + grayStep : cubeIdx;
  }
  return out;
}

function lzwEncodeGif(indices: Uint8Array, minCodeSize = 8): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const outBytes: number[] = [];

  let curBits = 0;
  let curBitCount = 0;
  const emitBits = (code: number, size: number) => {
    curBits |= code << curBitCount;
    curBitCount += size;
    while (curBitCount >= 8) {
      outBytes.push(curBits & 0xff);
      curBits >>>= 8;
      curBitCount -= 8;
    }
  };

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  let dict = new Map<number, number>();

  const resetDict = () => {
    dict = new Map<number, number>();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  emitBits(clearCode, codeSize);
  if (indices.length > 0) {
    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
      const k = indices[i];
      const key = (prefix << 8) | k;
      const found = dict.get(key);
      if (found !== undefined) {
        prefix = found;
      } else {
        emitBits(prefix, codeSize);
        if (nextCode < 4096) {
          dict.set(key, nextCode++);
          if (nextCode > 1 << codeSize && codeSize < 12) {
            codeSize++;
          }
        } else {
          emitBits(clearCode, codeSize);
          resetDict();
        }
        prefix = k;
      }
    }
    emitBits(prefix, codeSize);
  }
  emitBits(eoiCode, codeSize);
  if (curBitCount > 0) {
    outBytes.push(curBits & 0xff);
  }

  // Pack into GIF sub-blocks (max 255 bytes each)
  const subBlocks: number[] = [minCodeSize];
  for (let i = 0; i < outBytes.length; i += 255) {
    const chunkLen = Math.min(255, outBytes.length - i);
    subBlocks.push(chunkLen);
    for (let j = 0; j < chunkLen; j++) {
      subBlocks.push(outBytes[i + j]);
    }
  }
  subBlocks.push(0); // block terminator
  return new Uint8Array(subBlocks);
}

function writeUint16LE(arr: number[], value: number): void {
  arr.push(value & 0xff, (value >>> 8) & 0xff);
}

export function encodeGif89a(
  frames: Uint8ClampedArray[],
  width: number,
  height: number,
  delayCs = 180
): Uint8Array {
  const bytes: number[] = [];
  const pushStr = (s: string) => {
    for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i));
  };

  // Header
  pushStr('GIF89a');
  // Logical Screen Descriptor
  writeUint16LE(bytes, width);
  writeUint16LE(bytes, height);
  // Global color table flag (1) + color res (7) + sort (0) + size (7 => 256 colors) = 0xF7
  bytes.push(0xf7, 0x00, 0x00);
  // Global Color Table (256 * 3 = 768 bytes)
  for (let i = 0; i < GIF_PALETTE.length; i++) {
    bytes.push(GIF_PALETTE[i]);
  }

  // Netscape 2.0 Application Extension for infinite looping
  if (frames.length > 1) {
    bytes.push(0x21, 0xff, 0x0b);
    pushStr('NETSCAPE2.0');
    bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);
  }

  const pixelCount = width * height;
  const safeDelay = Math.max(10, Math.min(6000, Math.round(delayCs)));

  for (const frameRgba of frames) {
    // Graphic Control Extension
    bytes.push(0x21, 0xf9, 0x04, 0x04); // dispose: do not dispose
    writeUint16LE(bytes, safeDelay);
    bytes.push(0x00, 0x00); // transparent color idx, terminator

    // Image Descriptor
    bytes.push(0x2c);
    writeUint16LE(bytes, 0);
    writeUint16LE(bytes, 0);
    writeUint16LE(bytes, width);
    writeUint16LE(bytes, height);
    bytes.push(0x00); // use global color table

    // LZW image data
    const indexed = quantizeRgbaToPalette(frameRgba, pixelCount);
    const lzw = lzwEncodeGif(indexed, 8);
    for (let i = 0; i < lzw.length; i++) bytes.push(lzw[i]);
  }

  // GIF Trailer
  bytes.push(0x3b);
  return new Uint8Array(bytes);
}

export async function exportSlideAsGifBlob(
  slide: SlideItem,
  deck: SlideDeck,
  maxWidth = 720
): Promise<Blob> {
  const spec = SLIDE_FORMATS[deck.format];
  const targetWidth = Math.min(spec.width, Math.max(240, maxWidth));
  const canvas = await renderSlideToCanvas(slide, deck, 1, { targetWidth, opaqueBg: true });
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const gif = encodeGif89a([data], canvas.width, canvas.height, 100);
  return new Blob([gif.buffer as ArrayBuffer], { type: 'image/gif' });
}

export async function exportCarouselAsGifBlob(
  deck: SlideDeck,
  opts?: { maxWidth?: number; frameDelayMs?: number }
): Promise<Blob> {
  const spec = SLIDE_FORMATS[deck.format];
  const targetWidth = Math.min(spec.width, Math.max(240, opts?.maxWidth ?? 640));
  const delayCs = Math.max(20, Math.round((opts?.frameDelayMs ?? 1800) / 10));
  const frames: Uint8ClampedArray[] = [];
  let outW = targetWidth;
  let outH = Math.round((spec.height / spec.width) * targetWidth);

  for (const slide of deck.slides) {
    const canvas = await renderSlideToCanvas(slide, deck, 1, { targetWidth, opaqueBg: true });
    outW = canvas.width;
    outH = canvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    frames.push(ctx.getImageData(0, 0, outW, outH).data);
  }

  const gif = encodeGif89a(frames, outW, outH, delayCs);
  return new Blob([gif.buffer as ArrayBuffer], { type: 'image/gif' });
}

export function exportStoryboardHtml(deck: SlideDeck): Blob {
  const spec = SLIDE_FORMATS[deck.format];
  const cards = deck.slides
    .map((slide, i) => {
      const svg = renderSlideToSvg(slide, deck, { showSafeMargins: false });
      return `<figure class="card">
        <div class="frame">${svg}</div>
        <figcaption>${i + 1}. ${escapeXml(slide.name)} — ${escapeXml(slide.headline)}</figcaption>
      </figure>`;
    })
    .join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeXml(deck.title)} — Storyboard</title>
<style>
  body { margin: 0; padding: 32px; background: #f4f6f8; color: #0f172a; font-family: system-ui, -apple-system, sans-serif; }
  h1 { margin: 0 0 6px; font-size: 24px; }
  p { margin: 0 0 24px; color: #475569; font-size: 14px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 20px; }
  .card { margin: 0; background: #fff; padding: 12px; border: 1px solid #cbd5e1; border-radius: 10px; }
  .frame { aspect-ratio: ${spec.width} / ${spec.height}; width: 100%; overflow: hidden; border-radius: 6px; }
  .frame svg { width: 100%; height: 100%; display: block; }
  figcaption { margin-top: 10px; font-size: 13px; color: #334155; }
  @media print { body { padding: 0; background: #fff; } .grid { display: block; } .card { page-break-after: always; border: 0; margin: 0; } }
</style>
</head>
<body>
  <h1>${escapeXml(deck.title)}</h1>
  <p>${escapeXml(deck.lookName)} — ${spec.width}×${spec.height} (${deck.format}) — ${deck.slides.length} slides</p>
  <main class="grid">${cards}</main>
</body>
</html>`;

  return new Blob([html], { type: 'text/html;charset=utf-8' });
}
