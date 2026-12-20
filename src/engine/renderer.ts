import type {
  AnimFrame,
  AspectRatio,
  ClipAnim,
  CustomAnimDef,
  CustomFxDef,
  CustomTransDef,
  EaseMode,
  FxInstance,
  Project,
  TimelineSpan,
  Track,
} from '../types/studio';
import {
  BUILTIN_FX,
  DEFAULT_ANIM_VAULT,
  DEFAULT_TRANS_VAULT,
  DEFAULT_VAULT,
  runSandboxedFx,
} from './sandboxFx';

export const RATIOS: Record<AspectRatio, [number, number]> = {
  '9:16': [720, 1280],
  '1:1': [720, 720],
  '16:9': [1280, 720],
  '5:4': [900, 720],
};

export const ANIM_PRESETS: Record<
  string,
  { from: ClipAnim['from']; to: ClipAnim['to'] }
> = {
  zoomIn: {
    from: { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 },
    to: { scale: 1.14, x: 0, y: 0, rot: 0, opacity: 1 },
  },
  zoomOut: {
    from: { scale: 1.16, x: 0, y: 0, rot: 0, opacity: 1 },
    to: { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 },
  },
  panLeft: {
    from: { scale: 1.12, x: 24, y: 0, rot: 0, opacity: 1 },
    to: { scale: 1.12, x: -24, y: 0, rot: 0, opacity: 1 },
  },
  panRight: {
    from: { scale: 1.12, x: -24, y: 0, rot: 0, opacity: 1 },
    to: { scale: 1.12, x: 24, y: 0, rot: 0, opacity: 1 },
  },
  popIn: {
    from: { scale: 0.88, x: 0, y: 20, rot: 0, opacity: 0.2 },
    to: { scale: 1.04, x: 0, y: 0, rot: 0, opacity: 1 },
  },
  fadeIn: {
    from: { scale: 1, x: 0, y: 0, rot: 0, opacity: 0 },
    to: { scale: 1.03, x: 0, y: 0, rot: 0, opacity: 1 },
  },
  none: {
    from: { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 },
    to: { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 },
  },
};

export const defAnim = (e: EaseMode = 'easeOut', s2 = 1.12): ClipAnim => ({
  ease: e,
  from: { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 },
  to: { scale: s2, x: 0, y: 0, rot: 0, opacity: 1 },
});

export const emptyProject = (): Project => ({
  v: 1,
  meta: { title: 'Untitled Project', ratio: '9:16', fps: 30, res: '720p', bg: '#07090F', fill: true },
  audio: { voice: null, bgm: null },
  tracks: [],
  overlays: [],
  captions: {
    style: {
      preset: 'classic',
      font: '"DM Sans", -apple-system, sans-serif',
      size: 40,
      y: 0.78,
      color: '#FFFFFF',
      highlight: '#FACC15',
      bg: 'rgba(7,9,15,0.84)',
      anim: 'pop',
    },
    items: [],
  },
  customFx: {},
  notes: {},
});

export const getTrackDuration = (tr: Track): number =>
  tr.type === 'video'
    ? Math.max(0.2, (Number(tr.out) || 1) - (Number(tr.in) || 0)) / Math.max(0.25, Math.min(4, Number(tr.speed) || 1))
    : Math.max(0.2, Number(tr.duration) || 2.8);

export function computeTimeline(proj: Project | null): { spans: TimelineSpan[]; total: number } {
  let cur = 0;
  const spans: TimelineSpan[] = [];
  for (let i = 0; i < (proj?.tracks || []).length; i++) {
    const tr = proj!.tracks[i];
    const dur = getTrackDuration(tr);
    spans.push({ index: i, track: tr, start: cur, end: cur + dur, dur });
    cur += dur;
  }
  return { spans, total: cur };
}

function applyEase(name: string, p: number): number {
  const x = Math.max(0, Math.min(1, p));
  if (name === 'easeIn') return x * x * x;
  if (name === 'easeOut') return 1 - Math.pow(1 - x, 3);
  if (name === 'easeInOut') return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  if (name === 'expoOut') return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
  if (name === 'expoIn') return x <= 0 ? 0 : Math.pow(2, 10 * x - 10);
  if (name === 'spring') {
    const c4 = (2 * Math.PI) / 3;
    return x === 0 ? 0 : x === 1 ? 1 : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * c4) + 1;
  }
  if (name === 'bounce') {
    const n1 = 7.5625;
    const d1 = 2.75;
    let t = x;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
    if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
    return n1 * (t -= 2.625 / d1) * t + 0.984375;
  }
  return x;
}

const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const hashRand = (n: number) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

const wrapCache = new Map<string, string[]>();

export function clearRendererTextCaches(): void {
  wrapCache.clear();
  overlayLayoutCache.clear();
  captionLayoutCache.clear();
}

function wrapLines(ctx: CanvasRenderingContext2D, txt: string, maxW: number, maxL = 4): string[] {
  const key = `${ctx.font}|${Math.round(maxW)}|${maxL}|${txt}`;
  const hit = wrapCache.get(key);
  if (hit) return hit;

  const out: string[] = [];
  String(txt || '')
    .split('\n')
    .forEach((p) => {
      let c = '';
      p.split(/\s+/)
        .filter(Boolean)
        .forEach((w) => {
          const t = c ? c + ' ' + w : w;
          if (ctx.measureText(t).width > maxW && c) {
            out.push(c);
            c = w;
          } else {
            c = t;
          }
        });
      if (c) out.push(c);
    });
  const sliced = out.slice(0, maxL);
  if (wrapCache.size >= 180) {
    const oldest = wrapCache.keys().next().value;
    if (oldest) wrapCache.delete(oldest);
  }
  wrapCache.set(key, sliced);
  return sliced;
}

function getResponsiveMetrics(w: number, h: number) {
  const s = Math.min(w, h) / 720;
  const isLandscape = w > h * 1.15;
  const isPortrait = h > w * 1.15;
  const heightScale = Math.min(1, 0.84 + (h / 1280) * 0.16);
  const marginX = isLandscape ? Math.max(36 * s, w * 0.05) : Math.max(20 * s, w * 0.055);
  const marginY = isPortrait ? Math.max(28 * s, h * 0.065) : Math.max(18 * s, h * 0.05);
  return { s, isLandscape, isPortrait, heightScale, marginX, marginY };
}

function evaluateClipAnim(
  tr: Track,
  lt: number,
  dur: number,
  w: number,
  h: number,
  pausedPreview: boolean,
  project: Project,
  animVault: Record<string, CustomAnimDef>
): { scale: number; x: number; y: number; rot: number; opacity: number; eP: number } {
  const rawP = Math.max(0, Math.min(1, lt / Math.max(0.1, dur)));
  const an = tr.anim;
  const def = an?.customId
    ? project.customAnims?.[an.customId] || animVault[an.customId] || DEFAULT_ANIM_VAULT[an.customId]
    : undefined;
  const activeEase = an?.ease || def?.ease || 'easeOut';
  const eP = applyEase(activeEase, rawP);

  const kfs =
    an?.keyframes && an.keyframes.length >= 2
      ? an.keyframes
      : def?.keyframes && def.keyframes.length >= 2
      ? def.keyframes
      : null;

  let fr: AnimFrame = {
    scale: an?.from?.scale ?? def?.from?.scale ?? 1,
    x: an?.from?.x ?? def?.from?.x ?? 0,
    y: an?.from?.y ?? def?.from?.y ?? 0,
    rot: an?.from?.rot ?? def?.from?.rot ?? 0,
    opacity: an?.from?.opacity ?? def?.from?.opacity ?? 1,
  };
  let to: AnimFrame = {
    scale: an?.to?.scale ?? def?.to?.scale ?? 1,
    x: an?.to?.x ?? def?.to?.x ?? 0,
    y: an?.to?.y ?? def?.to?.y ?? 0,
    rot: an?.to?.rot ?? def?.to?.rot ?? 0,
    opacity: an?.to?.opacity ?? def?.to?.opacity ?? 1,
  };
  let segP = eP;

  if (kfs) {
    const sorted = [...kfs].sort((a, b) => a.at - b.at);
    let idx = 0;
    for (let i = 0; i < sorted.length - 1; i++) {
      if (rawP >= sorted[i].at) idx = i;
    }
    const a = sorted[idx];
    const b = sorted[Math.min(sorted.length - 1, idx + 1)];
    const span = Math.max(0.001, b.at - a.at);
    const localP = Math.max(0, Math.min(1, (rawP - a.at) / span));
    segP = applyEase(a.ease || activeEase, localP);
    fr = {
      scale: a.scale ?? fr.scale,
      x: a.x ?? fr.x,
      y: a.y ?? fr.y,
      rot: a.rot ?? fr.rot,
      opacity: a.opacity ?? fr.opacity,
    };
    to = {
      scale: b.scale ?? to.scale,
      x: b.x ?? to.x,
      y: b.y ?? to.y,
      rot: b.rot ?? to.rot,
      opacity: b.opacity ?? to.opacity,
    };
  }

  const ss = Math.min(w, h) / 720;
  const xScale = ss * (w / 720 > 1.2 ? 1.18 : 1);
  const yScale = ss * (h / 720 < 1.1 ? 0.82 : 1);

  let scale = lerp(fr.scale, to.scale, segP);
  let x = lerp(fr.x, to.x, segP) * xScale;
  let y = lerp(fr.y, to.y, segP) * yScale;
  let rot = lerp(fr.rot, to.rot, segP);
  const rawOp = Math.max(0, Math.min(1, lerp(fr.opacity, to.opacity, segP)));

  const pulse = an?.pulse || def?.pulse;
  if (pulse && (pulse.ampX || pulse.ampY || pulse.ampScale || pulse.ampRot)) {
    const phase = lt * (pulse.freq ?? 0.6) * Math.PI * 2;
    const wave = Math.sin(phase);
    const wave2 = Math.cos(phase * 0.85);
    x += wave * (pulse.ampX ?? 0) * xScale;
    y += wave2 * (pulse.ampY ?? 0) * yScale;
    scale += wave * (pulse.ampScale ?? 0);
    rot += wave2 * (pulse.ampRot ?? 0);
  }

  const opacity = pausedPreview && rawP < 0.04 && rawOp < 0.2 ? 1 : rawOp;
  return { scale: Math.max(0.35, scale), x, y, rot: (rot * Math.PI) / 180, opacity, eP };
}

const cardCache = new Map<string, HTMLCanvasElement>();

function drawProceduralCard(
  ctx: CanvasRenderingContext2D,
  tr: Track,
  w: number,
  h: number,
  lt = 0,
  dur = 3,
  pausedPreview = false
): void {
  const c = tr.card || {
    headline: 'TITLE',
    subtext: '',
    badge: '',
    bg1: '#070B19',
    bg2: '#143296',
    accent: '#2563EB',
    textColor: '#FFFFFF',
    layout: 'center',
  };
  const lay = c.layout || 'center';
  const isVisualOnly = lay === 'visual';
  const bgKey = `${w}x${h}:${lay}|${c.bg1}|${c.bg2}|${c.accent}`;
  let bgCanvas = cardCache.get(bgKey);
  if (!bgCanvas) {
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const octx = off.getContext('2d');
    if (octx) {
      const sBg = Math.min(w, h) / 720;
      const g = octx.createLinearGradient(0, 0, w * 0.25, h);
      g.addColorStop(0, c.bg1 || '#070B19');
      g.addColorStop(1, c.bg2 || '#143296');
      octx.fillStyle = g;
      octx.fillRect(0, 0, w, h);

      if (!isVisualOnly) {
        octx.strokeStyle = 'rgba(255,255,255,.06)';
        octx.lineWidth = Math.max(1, 1.5 * sBg);
        octx.beginPath();
        for (let x = 0; x < w; x += 68 * sBg) {
          octx.moveTo(x, 0);
          octx.lineTo(x, h);
        }
        for (let y = 0; y < h; y += 68 * sBg) {
          octx.moveTo(0, y);
          octx.lineTo(w, y);
        }
        octx.stroke();
      }

      if (c.accent && c.accent !== 'none' && c.accent !== 'transparent') {
        const r = octx.createRadialGradient(w * 0.5, h * 0.42, 10, w * 0.5, h * 0.42, Math.max(w, h) * 0.65);
        r.addColorStop(0, (c.accent || '#2563EB') + (isVisualOnly ? '28' : '44'));
        r.addColorStop(1, 'rgba(0,0,0,0)');
        octx.fillStyle = r;
        octx.fillRect(0, 0, w, h);
      }

      if (cardCache.size >= 12) {
        const oldest = cardCache.keys().next().value;
        if (oldest) cardCache.delete(oldest);
      }
      cardCache.set(bgKey, off);
      bgCanvas = off;
    }
  }
  if (bgCanvas) {
    ctx.drawImage(bgCanvas, 0, 0);
  }

  if (isVisualOnly) return;
  const rawHeadline = (c.headline ?? '').trim();
  const rawSub = (c.subtext ?? '').trim();
  const rawBadge = (c.badge ?? '').trim();
  if (!rawHeadline && !rawSub && !rawBadge) return;

  const { s, heightScale, marginX } = getResponsiveMetrics(w, h);
  const evalT = pausedPreview ? Math.max(lt, Math.min(dur, 0.65)) : lt;
  const rem = Math.max(0, dur - lt);
  const exitMul = !pausedPreview && dur > 0.45 && rem < 0.16 ? Math.max(0, rem / 0.16) : 1;

  const al = lay === 'editorial' ? 'left' : 'center';
  const ax = lay === 'editorial' ? Math.max(marginX + 12 * s, w * 0.1) : w * 0.5;
  const mx = w - marginX * 2;
  const cy = h * 0.46;

  ctx.save();
  ctx.textAlign = al;
  ctx.textBaseline = 'middle';

  const cardFont = c.font?.trim() || '"DM Sans", sans-serif';
  let hs = Math.round((lay === 'bold' ? 66 : 54) * s * heightScale);
  let hl: string[] = [];
  for (let pass = 0; pass < 6; pass++) {
    ctx.font = `800 ${hs}px ${cardFont}`;
    hl = rawHeadline ? wrapLines(ctx, rawHeadline, mx, 4) : [];
    const blockH = hl.length * hs * 1.14;
    if (blockH <= h * 0.52 || hs <= 28 * s) break;
    hs = Math.max(Math.round(28 * s), Math.floor(hs * 0.88));
  }
  const lh = hs * 1.14;
  const y0 = cy - (Math.max(0, hl.length - 1) * lh) / 2;

  if (rawBadge) {
    const bp = applyEase('expoOut', Math.min(1, evalT / 0.28));
    const bAlpha = Math.min(1, bp * 1.35) * exitMul;
    const bY = (1 - bp) * 18 * s;
    ctx.save();
    ctx.globalAlpha *= bAlpha;
    ctx.font = `700 ${Math.round(20 * s * heightScale)}px ${cardFont}`;
    const bw = Math.min(mx, ctx.measureText(rawBadge).width + 28 * s);
    const bh = 34 * s * heightScale;
    const badgeTop = Math.max(18 * s, y0 - hs * 0.72 - bh - 12 * s + bY);
    const bx = al === 'left' ? ax : ax - bw / 2;
    ctx.fillStyle = c.accent || '#DC2626';
    ctx.beginPath();
    ctx.roundRect(bx, badgeTop, bw, bh, 8 * s);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(rawBadge, al === 'left' ? bx + 14 * s : ax, badgeTop + bh / 2 + 1, bw - 16 * s);
    ctx.restore();
  }

  ctx.font = `800 ${hs}px ${cardFont}`;
  hl.forEach((ln, i) => {
    const delay = 0.05 + i * 0.09;
    const lp = applyEase('expoOut', Math.max(0, Math.min(1, (evalT - delay) / 0.34)));
    const dy = (1 - lp) * 28 * s;
    const lScale = 0.96 + 0.04 * lp;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, lp * 1.4) * exitMul;
    ctx.translate(ax, y0 + i * lh + dy);
    ctx.scale(lScale, lScale);
    ctx.fillStyle = c.textColor || '#FFFFFF';
    ctx.fillText(ln, 0, 0, mx);
    ctx.restore();
  });

  if (rawSub) {
    const subDelay = 0.14 + hl.length * 0.08;
    const sp = applyEase('expoOut', Math.max(0, Math.min(1, (evalT - subDelay) / 0.32)));
    const syOff = (1 - sp) * 20 * s;
    const subSz = Math.round(25 * s * heightScale);
    ctx.save();
    ctx.globalAlpha *= Math.min(1, sp * 1.4) * exitMul * 0.86;
    ctx.font = `500 ${subSz}px ${cardFont}`;
    ctx.fillStyle = c.textColor || '#E2E8F0';
    const sl = wrapLines(ctx, rawSub, mx, 3);
    const sy = Math.min(h * 0.88, hl.length ? y0 + (hl.length - 0.5) * lh + 22 * s + syOff : cy + syOff);
    sl.forEach((ln, i) => ctx.fillText(ln, ax, sy + i * (subSz * 1.24), mx));
    ctx.restore();
  }
  ctx.restore();
}

function applySafariSafeLook(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  tr: Track
): void {
  const lk = tr.look || 'none';
  const br = Number(tr.brightness) || 0;
  const cn = Number(tr.contrast) || 0;
  if (lk === 'none' && Math.abs(br) < 0.01 && Math.abs(cn) < 0.01) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rh);
  ctx.clip();
  const fo = (op: GlobalCompositeOperation, cl: string) => {
    ctx.globalCompositeOperation = op;
    ctx.fillStyle = cl;
    ctx.fillRect(rx, ry, rw, rh);
  };
  if (lk === 'noir') {
    fo('saturation', 'hsl(0,0%,50%)');
    fo('soft-light', 'rgba(255,255,255,.22)');
  } else if (lk === 'cinema') {
    fo('soft-light', 'rgba(15,76,129,.35)');
    fo('multiply', 'rgba(245,235,220,.94)');
  } else if (lk === 'vivid') fo('soft-light', 'rgba(255,255,255,.28)');
  else if (lk === 'warm') fo('soft-light', 'rgba(249,115,22,.3)');
  else if (lk === 'royal') fo('soft-light', 'rgba(37,99,235,.38)');

  if (br > 0.01) fo('screen', `rgba(255,255,255,${Math.min(0.6, br)})`);
  else if (br < -0.01) {
    const v = Math.round(255 * Math.max(0.2, 1 + br));
    fo('multiply', `rgb(${v},${v},${v})`);
  }
  if (cn > 0.01) fo('soft-light', `rgba(128,128,128,${Math.min(0.8, cn * 1.6)})`);
  ctx.restore();
}

let blurCanvas: HTMLCanvasElement | null = null;
let blurCtx: CanvasRenderingContext2D | null = null;
function getBlurScratch() {
  if (!blurCanvas) {
    blurCanvas = document.createElement('canvas');
    blurCanvas.width = 48;
    blurCanvas.height = 48;
    blurCtx = blurCanvas.getContext('2d');
  }
  return { blurCanvas, blurCtx: blurCtx! };
}

export interface DrawableHandle {
  el: CanvasImageSource;
  w: number;
  h: number;
  cleanup?: () => void;
}

export type DrawableGetter = (tr: Track, lt: number) => Promise<DrawableHandle | null> | DrawableHandle | null;

function drawMediaFitted(
  ctx: CanvasRenderingContext2D,
  project: Project,
  dr: CanvasImageSource,
  dw: number,
  dh: number,
  w: number,
  h: number,
  tr: Track,
  pose: { scale: number; x: number; y: number; rot: number; opacity: number },
  sh: { x: number; y: number }
): void {
  const tx = pose.x + sh.x;
  const ty = pose.y + sh.y;
  const fit = tr.fit || (project.meta.fill === false ? 'contain' : 'cover');

  if (fit === 'contain-blur' && dr) {
    const { blurCanvas: bc, blurCtx: bx } = getBlurScratch();
    ctx.save();
    ctx.globalAlpha *= pose.opacity;
    bx.clearRect(0, 0, 48, 48);
    bx.drawImage(dr, 0, 0, 48, 48);
    const bsc = Math.max(w / dw, h / dh) * 1.06;
    const bw = dw * bsc;
    const bh = dh * bsc;
    ctx.drawImage(bc, (w - bw) / 2, (h - bh) / 2, bw, bh);
    ctx.fillStyle = 'rgba(7,9,15,.45)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  const bs = fit === 'contain' || fit === 'contain-blur' ? Math.min(w / dw, h / dh) : Math.max(w / dw, h / dh);
  const dW = dw * bs;
  const dH = dh * bs;
  ctx.save();
  ctx.globalAlpha *= pose.opacity;
  ctx.translate(w / 2 + tx, h / 2 + ty);
  if (pose.rot) ctx.rotate(pose.rot);
  ctx.scale(pose.scale, pose.scale);
  ctx.drawImage(dr, -dW / 2, -dH / 2, dW, dH);
  applySafariSafeLook(ctx, -dW / 2, -dH / 2, dW, dH, tr);
  ctx.restore();
}

function drawBuiltinFx(
  ctx: CanvasRenderingContext2D,
  fx: FxInstance,
  st: { width: number; height: number; t: number; totalDur: number }
): void {
  const { width: w, height: h, t, totalDur } = st;
  const s = Math.min(w, h) / 720;
  const p = fx.params || {};
  if (fx.id === 'snow') {
    for (let i = 0; i < Math.round(65 * (p.density ?? 0.55)); i++) {
      const x = ((hashRand(i + 1) * w + Math.sin(t * 1.4 + i) * 18 * s + w) % w);
      const y = (hashRand(i + 77) * h + t * (60 + hashRand(i + 33) * 80) * (p.speed ?? 1) * s) % h;
      ctx.fillStyle = `rgba(255,255,255,${0.32 + hashRand(i + 9) * 0.55})`;
      ctx.beginPath();
      ctx.arc(x, y, (1.6 + hashRand(i + 19) * 2.4) * s, 0, 6.283);
      ctx.fill();
    }
  } else if (fx.id === 'embers') {
    for (let i = 0; i < Math.round(55 * (p.density ?? 0.5)); i++) {
      const x = ((hashRand(i + 5) * w + Math.cos(t * 2 + i) * 16 * s + w) % w);
      const y = (((hashRand(i + 51) * h - t * (70 + hashRand(i + 11) * 75) * (p.speed ?? 1) * s) % h) + h) % h;
      ctx.fillStyle = `rgba(255,180,75,${0.35 + hashRand(i + 3) * 0.55})`;
      ctx.beginPath();
      ctx.arc(x, y, (1.8 + hashRand(i + 23) * 2.4) * s, 0, 6.283);
      ctx.fill();
    }
  } else if (fx.id === 'vignette') {
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.72);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${0.78 * Math.max(0, Math.min(1, p.strength ?? 0.45))})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (fx.id === 'filmGrain') {
    const fs = Math.floor(t * 24);
    const sz = Math.round(13 * s) * 0.35;
    for (let i = 0; i < Math.round(140 * (p.intensity ?? 0.35)); i++) {
      ctx.fillStyle = hashRand(i + fs) > 0.5 ? 'rgba(255,255,255,.13)' : 'rgba(0,0,0,.16)';
      ctx.fillRect(hashRand(fs * 97 + i * 3) * w, hashRand(fs * 131 + i * 7) * h, sz, sz);
    }
  } else if (fx.id === 'lightLeak') {
    const lx = w * (0.2 + 0.6 * (0.5 + 0.5 * Math.sin(t * 0.9)));
    const g = ctx.createRadialGradient(lx, h * 0.25, 10, lx, h * 0.25, Math.max(w, h) * 0.6);
    g.addColorStop(0, `hsla(${p.hue ?? 220},95%,62%,${0.42 * (p.intensity ?? 0.45)})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (fx.id === 'letterbox') {
    const bh = Math.round(h * Math.max(0.03, Math.min(0.2, p.size ?? 0.1)));
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, bh);
    ctx.fillRect(0, h - bh, w, bh);
  } else if (fx.id === 'glitch') {
    const fs = Math.floor(t * 18);
    const it = p.intensity ?? 0.45;
    if (hashRand(fs * 7) > 0.45) {
      for (let i = 0; i < Math.round(6 * it) + 2; i++) {
        const o = (hashRand(fs + i * 43) - 0.5) * 32 * s * it;
        ctx.fillStyle = i % 2 ? 'rgba(239,68,68,.22)' : 'rgba(37,99,235,.22)';
        ctx.fillRect(Math.max(0, o), hashRand(fs + i * 19) * h, w - Math.abs(o), (6 + hashRand(fs + i * 29) * 28) * s);
      }
    }
  } else if (fx.id === 'confetti') {
    const cs = ['#2563EB', '#EF4444', '#FACC15', '#FFFFFF', '#10B981'];
    for (let i = 0; i < Math.round(p.count ?? 36); i++) {
      ctx.save();
      ctx.translate(
        (hashRand(i * 11) * w + Math.sin(t * 2.5 + i) * 24 * s + w) % w,
        (hashRand(i * 17) * h + t * (95 + hashRand(i * 5) * 110) * s) % h
      );
      ctx.rotate(t * (2 + hashRand(i) * 4) + i);
      ctx.fillStyle = cs[i % 5];
      ctx.fillRect(-5 * s, -3 * s, 10 * s, 6 * s);
      ctx.restore();
    }
  } else if (fx.id === 'progressBar') {
    const bh = (p.height ?? 5) * s;
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    ctx.fillRect(0, 0, w, bh);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(0, 0, w * Math.min(1, t / Math.max(0.1, totalDur)), bh);
  }
}

const overlayLayoutCache = new Map<
  string,
  {
    sz: number;
    lines: string[];
    subSz: number;
    subLines: string[];
    bw: number;
    bh: number;
    padX: number;
    padY: number;
    lh: number;
    subLh: number;
    maxTextW: number;
  }
>();

function drawOverlays(
  ctx: CanvasRenderingContext2D,
  project: Project,
  w: number,
  h: number,
  t: number,
  pausedPreview = false
): void {
  const { s, heightScale, marginX, marginY } = getResponsiveMetrics(w, h);

  const usedRects: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  const activeCap = (project.captions?.items || []).find((c) => t >= c.start && t <= c.end && c.text);
  if (activeCap) {
    const capY = h * Math.max(0.08, Math.min(0.92, project.captions.style?.y ?? 0.78));
    const capBandHalf = Math.max(38 * s, (project.captions.style?.size || 40) * s * heightScale * 1.45);
    usedRects.push({
      x1: w * 0.04,
      y1: capY - capBandHalf,
      x2: w * 0.96,
      y2: capY + capBandHalf,
    });
  }

  const hitsRect = (x1: number, y1: number, x2: number, y2: number) =>
    usedRects.some((r) => !(x2 < r.x1 || x1 > r.x2 || y2 < r.y1 || y1 > r.y2));

  for (const ov of project.overlays || []) {
    const ovStart = ov.start ?? 0;
    const ovEnd = ov.end ?? 9999;
    if (!ov.text || t < ovStart || t > ovEnd) continue;

    const rSlot = ov.responsive?.[project.meta.ratio];
    const kind = rSlot?.kind || ov.kind || 'editorial';
    const isWatermark = kind === 'watermark';
    const rawOvSize = rSlot?.size ?? ov.size;
    const rawOvX = rSlot?.x ?? ov.x ?? 0.5;
    const rawOvY = rSlot?.y ?? ov.y ?? 0.14;
    const subText = !isWatermark && ov.subtext ? ov.subtext.trim() : '';

    ctx.save();
    const cacheKey = `${w}x${h}|${kind}|${rawOvSize}|${ov.text}|${subText}`;
    let layout = overlayLayoutCache.get(cacheKey);
    if (!layout) {
      const baseDefault =
        kind === 'headline' ? 56 : kind === 'editorial' ? 40 : kind === 'lower3rd' ? 34 : isWatermark ? 22 : 32;
      let sz = isWatermark
        ? Math.round(Math.max(16, Math.min(44, rawOvSize || baseDefault)) * s * heightScale)
        : Math.round(Math.max(26, Math.min(84, rawOvSize || baseDefault)) * s * heightScale);

      const maxTextW = Math.max(120 * s, w - marginX * 2 - (kind === 'headline' ? 16 : 44) * s);
      ctx.font = `${kind === 'headline' ? 800 : 700} ${sz}px "DM Sans", sans-serif`;
      let lines = isWatermark ? [ov.text] : wrapLines(ctx, ov.text, maxTextW, 3);
      let maxLineW = Math.max(1, ...lines.map((l) => ctx.measureText(l).width));
      if (maxLineW > maxTextW) {
        const shrink = Math.max(0.75, maxTextW / maxLineW);
        sz = Math.max(Math.round((isWatermark ? 15 : 22) * s), Math.floor(sz * shrink));
        ctx.font = `${kind === 'headline' ? 800 : 700} ${sz}px "DM Sans", sans-serif`;
        lines = isWatermark ? [ov.text] : wrapLines(ctx, ov.text, maxTextW, 3);
        maxLineW = Math.min(maxTextW, Math.max(1, ...lines.map((l) => ctx.measureText(l).width)));
      }

      const subSz = Math.round(Math.max(16 * s, sz * 0.56));
      let subLines: string[] = [];
      let subMaxW = 0;
      if (subText) {
        ctx.font = `500 ${subSz}px "DM Sans", sans-serif`;
        subLines = wrapLines(ctx, subText, maxTextW, 2);
        subMaxW = Math.max(0, ...subLines.map((l) => ctx.measureText(l).width));
      }

      const lh = sz * 1.16;
      const subLh = subSz * 1.25;
      const contentW = Math.max(maxLineW, subMaxW);
      const padX = isWatermark ? 8 * s : kind === 'headline' ? 18 * s : kind === 'editorial' ? 24 * s : 22 * s;
      const padY = isWatermark ? 6 * s : kind === 'headline' ? 14 * s : 16 * s;

      const bw = Math.min(w - marginX * 2, contentW + padX * 2 + (kind === 'lower3rd' || kind === 'editorial' ? 10 * s : 0));
      const bh =
        lines.length * lh +
        (subLines.length ? 8 * s + subLines.length * subLh : 0) +
        padY * 2;

      layout = { sz, lines, subSz, subLines, bw, bh, padX, padY, lh, subLh, maxTextW };
      if (overlayLayoutCache.size >= 80) {
        const oldest = overlayLayoutCache.keys().next().value;
        if (oldest) overlayLayoutCache.delete(oldest);
      }
      overlayLayoutCache.set(cacheKey, layout);
    }

    const { sz, lines, subSz, subLines, bw, bh, padX, padY, lh, subLh, maxTextW } = layout;

    const minX = marginX + bw / 2;
    const maxX = Math.max(minX, w - marginX - bw / 2);
    const minY = marginY + bh / 2;
    const maxY = Math.max(minY, h - marginY - bh / 2);

    const x = Math.max(minX, Math.min(maxX, w * rawOvX));
    let y = Math.max(minY, Math.min(maxY, h * rawOvY));

    if (hitsRect(x - bw / 2, y - bh / 2, x + bw / 2, y + bh / 2)) {
      const candidates = [y, minY + 4 * s, h * 0.16, h * 0.28, h * 0.5, maxY - 4 * s];
      for (const cy of candidates) {
        const clamped = Math.max(minY, Math.min(maxY, cy));
        if (!hitsRect(x - bw / 2, clamped - bh / 2, x + bw / 2, clamped + bh / 2)) {
          y = clamped;
          break;
        }
      }
    }

    usedRects.push({
      x1: x - bw / 2 - 6 * s,
      y1: y - bh / 2 - 6 * s,
      x2: x + bw / 2 + 6 * s,
      y2: y + bh / 2 + 6 * s,
    });

    // Arrive slow (expoOut / spring), leave clean (easeIn fade/slide out)
    const anim = ov.anim || 'springLand';
    const rawEl = Math.max(0, t - ovStart);
    const el = pausedPreview ? Math.max(rawEl, 0.35) : rawEl;
    const rem = Math.max(0, ovEnd - t);
    const enterDur = anim === 'none' ? 0.001 : 0.32;
    const exitDur = anim === 'none' || ovEnd >= 900 ? 0 : 0.2;
    const inP = Math.min(1, el / enterDur);
    const outP = !pausedPreview && exitDur > 0 && rem < exitDur ? Math.max(0, rem / exitDur) : 1;

    let animAlpha = 1;
    let dx = 0;
    let dy = 0;
    let sc = 1;
    let clipReveal = 1;

    if (anim === 'springLand') {
      const e = applyEase('expoOut', inP);
      const ex = outP < 1 ? applyEase('easeIn', 1 - outP) : 0;
      dy = (1 - e) * 26 * s - ex * 16 * s;
      animAlpha = Math.min(1, e * 1.35) * outP;
      sc = 0.96 + 0.04 * e;
    } else if (anim === 'maskSlide') {
      const e = applyEase('expoOut', inP);
      clipReveal = e;
      dx = (1 - e) * -28 * s;
      animAlpha = outP;
    } else if (anim === 'kineticPop') {
      const e = applyEase('spring', inP);
      sc = 0.84 + 0.16 * e;
      animAlpha = Math.min(1, inP * 2.2) * outP;
    } else if (anim === 'glide') {
      const e = applyEase('expoOut', inP);
      const ex = outP < 1 ? applyEase('easeIn', 1 - outP) : 0;
      dx = (1 - e) * 44 * s - ex * 28 * s;
      animAlpha = Math.min(1, e * 1.4) * outP;
    } else if (anim === 'fade') {
      animAlpha = Math.min(1, inP) * outP;
    }

    ctx.translate(x + dx, y + dy);
    if (sc !== 1) ctx.scale(sc, sc);
    ctx.globalAlpha *= animAlpha;

    if (clipReveal < 0.999) {
      ctx.beginPath();
      ctx.rect(-bw / 2 - 4 * s, -bh / 2 - 4 * s, (bw + 8 * s) * clipReveal, bh + 8 * s);
      ctx.clip();
    }

    const textTopY = -bh / 2 + padY + lh / 2;

    if (isWatermark) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha *= 0.78;
      ctx.shadowColor = 'rgba(0,0,0,.65)';
      ctx.shadowBlur = 8 * s;
      ctx.font = `700 ${sz}px "DM Sans", sans-serif`;
      ctx.fillStyle = ov.color || '#FFFFFF';
      ctx.fillText(lines[0], 0, 0, maxTextW);
    } else if (kind === 'headline') {
      // Measured radial scrim for readability without a boxy container
      const rg = ctx.createRadialGradient(0, 0, Math.min(bw, bh) * 0.1, 0, 0, Math.max(bw, bh) * 0.72);
      const isDarkInk = (ov.color || '').toUpperCase() === '#0F172A';
      rg.addColorStop(0, isDarkInk ? 'rgba(255,255,255,0.68)' : 'rgba(7,9,15,0.58)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(-bw * 0.65, -bh * 0.75, bw * 1.3, bh * 1.5);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = isDarkInk ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 12 * s;
      ctx.shadowOffsetY = 2 * s;
      ctx.font = `800 ${sz}px "DM Sans", sans-serif`;
      ctx.fillStyle = ov.color || '#FFFFFF';
      lines.forEach((ln, idx) => ctx.fillText(ln, 0, textTopY + idx * lh, maxTextW));

      if (subLines.length) {
        const ruleY = textTopY + (lines.length - 0.5) * lh + 4 * s;
        ctx.shadowBlur = 0;
        ctx.fillStyle = ov.bg || '#2563EB';
        ctx.fillRect(-26 * s, ruleY, 52 * s, 3 * s);
        ctx.font = `500 ${subSz}px "DM Sans", sans-serif`;
        ctx.fillStyle = ov.color || '#FFFFFF';
        subLines.forEach((ln, idx) =>
          ctx.fillText(ln, 0, ruleY + 10 * s + subLh / 2 + idx * subLh, maxTextW)
        );
      }
    } else if (kind === 'editorial') {
      const cardBg = ov.bg || 'rgba(15, 23, 42, 0.84)';
      ctx.fillStyle = cardBg;
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 10 * s);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = Math.max(1, 1.5 * s);
      ctx.stroke();

      // Clean animated accent bar on the left edge
      const barH = bh * Math.min(1, applyEase('expoOut', inP));
      ctx.fillStyle = '#3B82F6';
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -barH / 2, 5 * s, barH, 3 * s);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const txLeft = -bw / 2 + padX + 4 * s;
      ctx.font = `700 ${sz}px "DM Sans", sans-serif`;
      ctx.fillStyle = ov.color || '#FFFFFF';
      lines.forEach((ln, idx) => ctx.fillText(ln, txLeft, textTopY + idx * lh, maxTextW));

      if (subLines.length) {
        const subY0 = textTopY + (lines.length - 0.5) * lh + 8 * s + subLh / 2;
        ctx.globalAlpha *= 0.86;
        ctx.font = `500 ${subSz}px "DM Sans", sans-serif`;
        subLines.forEach((ln, idx) => ctx.fillText(ln, txLeft, subY0 + idx * subLh, maxTextW));
      }
    } else {
      ctx.fillStyle = ov.bg || (kind === 'lower3rd' ? '#143296' : '#1D4ED8');
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -bh / 2, bw, bh, (kind === 'lower3rd' ? 8 : 10) * s);
      ctx.fill();
      if (kind === 'lower3rd') {
        const barH = bh * Math.min(1, applyEase('expoOut', inP));
        ctx.fillStyle = '#EF4444';
        ctx.fillRect(-bw / 2, -barH / 2, 6 * s, barH);
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${sz}px "DM Sans", sans-serif`;
      ctx.fillStyle = ov.color || '#FFFFFF';
      const xShift = kind === 'lower3rd' ? 3 * s : 0;
      lines.forEach((ln, idx) => ctx.fillText(ln, xShift, textTopY + idx * lh, maxTextW));
      if (subLines.length) {
        const subY0 = textTopY + (lines.length - 0.5) * lh + 6 * s + subLh / 2;
        ctx.globalAlpha *= 0.88;
        ctx.font = `500 ${subSz}px "DM Sans", sans-serif`;
        subLines.forEach((ln, idx) => ctx.fillText(ln, xShift, subY0 + idx * subLh, maxTextW));
      }
    }
    ctx.restore();
  }
}

const captionLayoutCache = new Map<
  string,
  { fs: number; lns: string[]; lh: number; bW: number; bH: number }
>();

function drawCaptions(
  ctx: CanvasRenderingContext2D,
  project: Project,
  w: number,
  h: number,
  t: number,
  pausedPreview = false
): void {
  const st = project.captions.style;
  const items = project.captions.items || [];
  let act = items.find((c) => t >= c.start && t <= c.end);
  if (!act && items.length && !pausedPreview) {
    // Playback parity: a frame landing in the gap between two captions must
    // hold the previous caption instead of blanking for a frame.
    const prev = [...items].reverse().find((c) => c.end < t && t - c.end < 0.35);
    if (prev) act = prev;
  }
  if (!act?.text) return;
  const { s, heightScale, marginY } = getResponsiveMetrics(w, h);
  const rawEl = Math.max(0, t - act.start);
  // Keep captions visible when paused anywhere in their entrance window
  const el = pausedPreview ? Math.max(rawEl, 0.25) : rawEl;
  const pr = Math.max(0, Math.min(1, rawEl / Math.max(0.1, act.end - act.start)));
  let sc = 1;
  let al = 1;
  let dy = 0;
  if (st.anim === 'pop') sc = 0.86 + 0.14 * applyEase('spring', Math.min(1, el / 0.16));
  else if (st.anim === 'fade') al = Math.min(1, el / 0.2);
  else if (st.anim === 'slideUp') {
    const e = applyEase('easeOut', Math.min(1, el / 0.22));
    dy = (1 - e) * 26 * s;
    al = e;
  }
  const rem = Math.max(0, act.end - t);
  if (!pausedPreview) {
    al *= Math.min(1, rem / 0.12);
  }
  const fam = st.font || '"DM Sans", sans-serif';
  const pad = 18 * s;
  const mx = w * 0.88 - pad * 2;
  const baseFs = Math.round((st.size || 40) * s * heightScale);
  const capKey = `${w}x${h}|${baseFs}|${fam}|${act.text}`;
  let capLayout = captionLayoutCache.get(capKey);
  if (!capLayout) {
    let fs = baseFs;
    let lns: string[] = [];
    for (let k = 0; k < 10; k++) {
      ctx.font = `800 ${fs}px ${fam}`;
      lns = wrapLines(ctx, act.text, mx, 3);
      const maxW = Math.max(0, ...lns.map((l) => ctx.measureText(l).width));
      const boxH = lns.length * fs * 1.24 + 18 * s;
      if ((lns.length <= 3 && maxW <= mx && boxH <= h * 0.28) || fs <= 14) break;
      fs = Math.max(13, Math.round(fs * 0.88));
    }
    const lh = fs * 1.24;
    ctx.font = `800 ${fs}px ${fam}`;
    const bW = Math.min(w * 0.94, Math.max(40, ...lns.map((l) => ctx.measureText(l).width)) + pad * 2);
    const bH = lns.length * lh + 18 * s;
    capLayout = { fs, lns, lh, bW, bH };
    if (captionLayoutCache.size >= 80) {
      const oldest = captionLayoutCache.keys().next().value;
      if (oldest) captionLayoutCache.delete(oldest);
    }
    captionLayoutCache.set(capKey, capLayout);
  }

  const { fs, lns, lh, bW, bH } = capLayout;
  const cy = Math.min(h - marginY - bH / 2, Math.max(marginY + bH / 2, h * (st.y ?? 0.78) + dy));
  const pre = st.preset || 'classic';

  ctx.save();
  ctx.globalAlpha = al;
  ctx.translate(w / 2, cy);
  ctx.scale(sc, sc);
  ctx.font = `800 ${fs}px ${fam}`;
  ctx.textBaseline = 'middle';
  if (pre === 'classic' || pre === 'breaking') {
    ctx.fillStyle = pre === 'breaking' ? '#DC2626' : st.bg || 'rgba(7,9,15,.84)';
    ctx.strokeStyle = pre === 'breaking' ? '#FFFFFF' : '#1D4ED8';
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.roundRect(-bW / 2, -bH / 2, bW, bH, (pre === 'breaking' ? 8 : 14) * s);
    ctx.fill();
    ctx.stroke();
  } else if (pre === 'karaoke') {
    ctx.fillStyle = 'rgba(7,9,15,.72)';
    ctx.beginPath();
    ctx.roundRect(-bW / 2, -bH / 2, bW, bH, 12 * s);
    ctx.fill();
  }
  const y0 = -((lns.length - 1) * lh) / 2;
  if (pre === 'karaoke') {
    const tw = lns.reduce((a, ln) => a + ln.split(/\s+/).filter(Boolean).length, 0);
    const ai = Math.min(tw - 1, Math.floor(pr * tw));
    let gi = 0;
    ctx.textAlign = 'left';
    lns.forEach((ln, li) => {
      const wds = ln.split(/\s+/).filter(Boolean);
      let wx = -ctx.measureText(ln).width / 2;
      wds.forEach((wd) => {
        ctx.fillStyle = gi === ai ? st.highlight || '#FACC15' : gi < ai ? '#FFFFFF' : 'rgba(255,255,255,.58)';
        ctx.fillText(wd, wx, y0 + li * lh);
        wx += ctx.measureText(wd + ' ').width;
        gi++;
      });
    });
  } else {
    ctx.textAlign = 'center';
    lns.forEach((ln, i) => {
      const ly = y0 + i * lh;
      if (pre === 'outline') {
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#07090F';
        ctx.lineWidth = 6 * s;
        ctx.strokeText(ln, 0, ly);
      } else if (pre === 'minimal') {
        ctx.shadowColor = 'rgba(0,0,0,.85)';
        ctx.shadowBlur = 10 * s;
        ctx.shadowOffsetY = 2 * s;
      }
      ctx.fillStyle = st.color || '#FFFFFF';
      ctx.fillText(ln, 0, ly);
    });
  }
  ctx.restore();
}

async function renderTrackVisual(
  ctx: CanvasRenderingContext2D,
  project: Project,
  sp: TimelineSpan,
  lt: number,
  w: number,
  h: number,
  getD: DrawableGetter,
  alpha = 1,
  xs = 0,
  ys = 0,
  exSc = 1,
  pausedPreview = false,
  animVault: Record<string, CustomAnimDef> = {},
  exRotDeg = 0
): Promise<void> {
  const tr = sp.track;
  const pose = evaluateClipAnim(tr, lt, sp.dur, w, h, pausedPreview, project, animVault);
  const sh = { x: xs, y: ys };
  const sf = (tr.fx || []).find((f) => f.id === 'shake');
  if (sf) {
    const a = (sf.params?.amp ?? 6) * (Math.min(w, h) / 720);
    const f = sf.params?.freq ?? 14;
    sh.x += Math.sin(lt * f * 2.1) * a;
    sh.y += Math.cos(lt * f * 2.7) * a;
  }

  const applyExtraTransform = () => {
    if (exSc !== 1 || exRotDeg !== 0) {
      ctx.translate(w / 2, h / 2);
      if (exRotDeg) ctx.rotate((exRotDeg * Math.PI) / 180);
      if (exSc !== 1) ctx.scale(exSc, exSc);
      ctx.translate(-w / 2, -h / 2);
    }
  };

  if (tr.type === 'card') {
    ctx.save();
    ctx.globalAlpha = alpha * pose.opacity;
    applyExtraTransform();
    ctx.translate(w / 2 + pose.x + sh.x, h / 2 + pose.y + sh.y);
    if (pose.rot) ctx.rotate(pose.rot);
    ctx.scale(pose.scale, pose.scale);
    ctx.translate(-w / 2, -h / 2);
    drawProceduralCard(ctx, tr, w, h, lt, sp.dur, pausedPreview);
    ctx.restore();
    return;
  }
  const d = await getD(tr, lt);
  if (d) {
    ctx.save();
    ctx.globalAlpha = alpha;
    applyExtraTransform();
    drawMediaFitted(ctx, project, d.el, d.w, d.h, w, h, tr, pose, sh);
    ctx.restore();
    d.cleanup?.();
  }
}

function applyCustomClipMask(
  ctx: CanvasRenderingContext2D,
  shape: CustomTransDef['clipShape'] | undefined,
  w: number,
  h: number,
  tp: number
): void {
  if (!shape || shape === 'none') return;
  ctx.beginPath();
  if (shape === 'wipeLeft') {
    ctx.rect(w * (1 - tp), 0, w * tp, h);
  } else if (shape === 'wipeRight') {
    ctx.rect(0, 0, w * tp, h);
  } else if (shape === 'wipeUp') {
    ctx.rect(0, h * (1 - tp), w, h * tp);
  } else if (shape === 'wipeDown') {
    ctx.rect(0, 0, w, h * tp);
  } else if (shape === 'circleIris') {
    const maxR = Math.hypot(w / 2, h / 2) * 1.05;
    ctx.arc(w / 2, h / 2, Math.max(1, maxR * tp), 0, Math.PI * 2);
  } else if (shape === 'splitH') {
    const rw = w * tp;
    ctx.rect((w - rw) / 2, 0, rw, h);
  } else if (shape === 'splitV') {
    const rh = h * tp;
    ctx.rect(0, (h - rh) / 2, w, rh);
  } else if (shape === 'diagonal') {
    const p = tp * 1.35;
    ctx.moveTo(0, 0);
    ctx.lineTo(w * Math.min(1.5, p), 0);
    ctx.lineTo(w * Math.max(0, p - 0.35), h);
    ctx.lineTo(0, h);
    ctx.closePath();
  }
  ctx.clip();
}

export async function drawSceneFrame(
  ctx: CanvasRenderingContext2D,
  project: Project,
  fxVault: Record<string, CustomFxDef>,
  w: number,
  h: number,
  t: number,
  fIdx: number,
  getD: DrawableGetter,
  tailCan: HTMLCanvasElement | null = null,
  tailIdx = -1,
  onNotify?: (msg: string, isErr?: boolean) => void,
  pausedPreview = false,
  animVault: Record<string, CustomAnimDef> = {},
  transVault: Record<string, CustomTransDef> = {}
): Promise<{ curIndex: number }> {
  const { spans, total } = computeTimeline(project);
  ctx.fillStyle = project.meta.bg || '#07090F';
  ctx.fillRect(0, 0, w, h);
  if (!spans.length) {
    ctx.fillStyle = '#94A3B8';
    ctx.font = `600 ${Math.round((22 * Math.min(w, h)) / 720)}px "DM Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('Add photos, video, or load a starter template', w / 2, h / 2);
    drawOverlays(ctx, project, w, h, Math.max(0, t), pausedPreview);
    drawCaptions(ctx, project, w, h, Math.max(0, t), pausedPreview);
    return { curIndex: -1 };
  }
  const ct = Math.max(0, Math.min(total - 0.001, t));
  const sp = spans.find((s) => ct >= s.start && ct < s.end) || spans[spans.length - 1];
  const lt = ct - sp.start;
  const tr = sp.track.transition || { type: 'cut', sec: 0 };
  const customTDef =
    tr.type === 'custom' && tr.customId
      ? project.customTransitions?.[tr.customId] || transVault[tr.customId] || DEFAULT_TRANS_VAULT[tr.customId]
      : undefined;
  const rawSec = tr.sec || customTDef?.sec || 0;
  const tSec = sp.index > 0 ? Math.min(rawSec, sp.dur * 0.45, spans[sp.index - 1].dur * 0.45) : 0;

  if (tSec > 0 && lt < tSec && tr.type !== 'cut') {
    const prev = spans[sp.index - 1];
    const tp = applyEase(customTDef?.ease || 'easeInOut', lt / tSec);
    const dP = async (al: number, xs: number, ys: number, sc: number, rotDeg = 0) => {
      if (tailCan && tailIdx === prev.index) {
        ctx.save();
        ctx.globalAlpha = al;
        if (sc !== 1 || rotDeg !== 0) {
          ctx.translate(w / 2, h / 2);
          if (rotDeg) ctx.rotate((rotDeg * Math.PI) / 180);
          if (sc !== 1) ctx.scale(sc, sc);
          ctx.translate(-w / 2, -h / 2);
        }
        ctx.drawImage(tailCan, xs, ys);
        ctx.restore();
      } else {
        await renderTrackVisual(ctx, project, prev, prev.dur, w, h, getD, al, xs, ys, sc, pausedPreview, animVault, rotDeg);
      }
    };
    if (tr.type === 'custom' && customTDef) {
      const ss = Math.min(w, h) / 720;
      const pX = lerp(0, (customTDef.prev?.x ?? 0) * ss, tp);
      const pY = lerp(0, (customTDef.prev?.y ?? 0) * ss, tp);
      const pSc = lerp(1, customTDef.prev?.scale ?? 1, tp);
      const pRot = lerp(0, customTDef.prev?.rot ?? 0, tp);
      const pAl = lerp(1, customTDef.prev?.opacity ?? (customTDef.clipShape && customTDef.clipShape !== 'none' ? 1 : 0), tp);
      await dP(pAl, pX, pY, pSc, pRot);

      const nX = lerp((customTDef.next?.x ?? 0) * ss, 0, tp);
      const nY = lerp((customTDef.next?.y ?? 0) * ss, 0, tp);
      const nSc = lerp(customTDef.next?.scale ?? 1, 1, tp);
      const nRot = lerp(customTDef.next?.rot ?? 0, 0, tp);
      const nAl = lerp(customTDef.next?.opacity ?? (customTDef.clipShape && customTDef.clipShape !== 'none' ? 1 : 0), 1, tp);

      ctx.save();
      applyCustomClipMask(ctx, customTDef.clipShape, w, h, tp);
      await renderTrackVisual(ctx, project, sp, lt, w, h, getD, nAl, nX, nY, nSc, pausedPreview, animVault, nRot);
      ctx.restore();

      if (customTDef.flashPeak && customTDef.flashPeak > 0.01) {
        const flashAlpha = Math.sin(Math.min(1, lt / tSec) * Math.PI) * Math.min(1, customTDef.flashPeak);
        if (flashAlpha > 0.01) {
          ctx.save();
          ctx.globalAlpha = flashAlpha;
          ctx.fillStyle = customTDef.flashColor || '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        }
      }
    } else if (tr.type === 'fade') {
      await dP(1 - tp, 0, 0, 1);
      await renderTrackVisual(ctx, project, sp, lt, w, h, getD, tp, 0, 0, 1, pausedPreview, animVault);
    } else if (tr.type === 'slideLeft') {
      await dP(1, -w * tp, 0, 1);
      await renderTrackVisual(ctx, project, sp, lt, w, h, getD, 1, w * (1 - tp), 0, 1, pausedPreview, animVault);
    } else if (tr.type === 'wipeUp') {
      await dP(1, 0, -h * tp, 1);
      await renderTrackVisual(ctx, project, sp, lt, w, h, getD, 1, 0, h * (1 - tp), 1, pausedPreview, animVault);
    } else if (tr.type === 'zoom') {
      await dP(1 - tp, 0, 0, 1 + tp * 0.25);
      await renderTrackVisual(ctx, project, sp, lt, w, h, getD, tp, 0, 0, 0.85 + 0.15 * tp, pausedPreview, animVault);
    } else if (tr.type === 'flash') {
      await renderTrackVisual(ctx, project, sp, lt, w, h, getD, 1, 0, 0, 1, pausedPreview, animVault);
      ctx.fillStyle = `rgba(255,255,255,${1 - tp})`;
      ctx.fillRect(0, 0, w, h);
    } else {
      await renderTrackVisual(ctx, project, sp, lt, w, h, getD, 1, 0, 0, 1, pausedPreview, animVault);
    }
  } else {
    await renderTrackVisual(ctx, project, sp, lt, w, h, getD, 1, 0, 0, 1, pausedPreview, animVault);
  }

  const fxS = {
    width: w,
    height: h,
    t: ct,
    localT: lt,
    progress: lt / sp.dur,
    frame: fIdx,
    totalDur: total,
    seed: (sp.index + 1) * 1013 + fIdx,
  };

  for (const fx of sp.track.fx || []) {
    if (BUILTIN_FX.some((b) => b.id === fx.id)) {
      drawBuiltinFx(ctx, fx, fxS);
    } else {
      const def = project.customFx?.[fx.id] || fxVault[fx.id] || DEFAULT_VAULT[fx.id];
      if (def?.code) {
        const bmp = await runSandboxedFx(
          fx.id,
          def.code,
          {
            width: w,
            height: h,
            t: ct,
            localT: lt,
            progress: fxS.progress,
            frame: fIdx,
            seed: (sp.index + 1) * 997,
            params: { ...(def.params || {}), ...(fx.params || {}) },
          },
          onNotify
        );
        if (bmp) {
          ctx.drawImage(bmp, 0, 0, w, h);
          bmp.close();
        }
      }
    }
  }

  drawOverlays(ctx, project, w, h, ct, pausedPreview);
  drawCaptions(ctx, project, w, h, ct, pausedPreview);
  return { curIndex: sp.index };
}
