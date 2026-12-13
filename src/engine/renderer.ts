import type {
  AspectRatio,
  ClipAnim,
  CustomFxDef,
  EaseMode,
  FxInstance,
  Project,
  TimelineSpan,
  Track,
} from '../types/studio';
import { BUILTIN_FX, DEFAULT_VAULT, runSandboxedFx } from './sandboxFx';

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
  meta: { title: 'RoyalCut Studio', ratio: '9:16', fps: 30, res: '720p', bg: '#07090F', fill: true },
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

export const STARTER_TEMPLATES: Array<{
  id: string;
  title: string;
  ratio: AspectRatio;
  desc: string;
  build: (vault: Record<string, CustomFxDef>) => Project;
}> = [
  {
    id: 'midnight',
    title: 'Midnight Builder Reel',
    ratio: '9:16',
    desc: '3 kinetic title cards, karaoke captions, and ember glow.',
    build: (vault) => {
      const p = emptyProject();
      p.customFx = structuredClone(vault);
      p.tracks = [
        {
          id: 't1',
          type: 'card',
          label: 'Hook',
          duration: 2.6,
          fit: 'cover',
          look: 'none',
          brightness: 0,
          contrast: 0,
          card: {
            headline: 'NOBODY SEES\nTHE QUIET WORK',
            subtext: 'Late nights build unfair edges.',
            badge: 'PART 01',
            bg1: '#070B19',
            bg2: '#143296',
            accent: '#2563EB',
            textColor: '#FFFFFF',
            layout: 'center',
          },
          anim: defAnim('easeOut', 1.08),
          transition: { type: 'cut', sec: 0 },
          fx: [
            { id: 'snow', params: { density: 0.45, speed: 0.9 } },
            { id: 'vignette', params: { strength: 0.4 } },
          ],
        },
        {
          id: 't2',
          type: 'card',
          label: 'Build',
          duration: 2.8,
          fit: 'cover',
          look: 'none',
          brightness: 0,
          contrast: 0,
          card: {
            headline: 'HUMAN TASTE\n+ AI SPEED',
            subtext: 'Zero paywalls. 100% yours.',
            badge: 'STUDIO',
            bg1: '#0A0F1F',
            bg2: '#1D4ED8',
            accent: '#EF4444',
            textColor: '#FFFFFF',
            layout: 'editorial',
          },
          anim: {
            ease: 'spring',
            from: { scale: 0.94, x: 0, y: 16, rot: 0, opacity: 0.4 },
            to: { scale: 1.04, x: 0, y: 0, rot: 0, opacity: 1 },
          },
          transition: { type: 'fade', sec: 0.25 },
          fx: [
            { id: 'royalPulse', params: { glow: 0.65 } },
            { id: 'progressBar', params: { height: 5 } },
          ],
        },
        {
          id: 't3',
          type: 'card',
          label: 'Ship',
          duration: 2.6,
          fit: 'cover',
          look: 'none',
          brightness: 0,
          contrast: 0,
          card: {
            headline: 'SHIP IT\nIN 60 SECONDS',
            subtext: 'Export crisp H.264 MP4.',
            badge: 'READY',
            bg1: '#07090F',
            bg2: '#1E293B',
            accent: '#DC2626',
            textColor: '#FFFFFF',
            layout: 'bold',
          },
          anim: defAnim('easeOut', 1.05),
          transition: { type: 'flash', sec: 0.2 },
          fx: [
            { id: 'goldEmbers', params: { count: 24, speed: 85 } },
            { id: 'progressBar', params: { height: 5 } },
          ],
        },
      ];
      p.overlays = [
        { id: 'o1', kind: 'pill', text: 'ROYALCUT STUDIO', x: 0.5, y: 0.08, start: 0, end: 999, size: 18, color: '#FFFFFF', bg: '#1D4ED8' },
      ];
      p.captions.style = {
        preset: 'karaoke',
        font: '"DM Sans", -apple-system, sans-serif',
        size: 38,
        y: 0.8,
        color: '#FFFFFF',
        highlight: '#FACC15',
        bg: 'rgba(7,9,15,0.84)',
        anim: 'pop',
      };
      p.captions.items = [
        { id: 'c1', text: 'Nobody sees the quiet hours.', start: 0, end: 2.55 },
        { id: 'c2', text: 'Human taste meets AI speed.', start: 2.6, end: 5.35 },
        { id: 'c3', text: 'Export crisp MP4 anywhere.', start: 5.4, end: 7.95 },
      ];
      return p;
    },
  },
  {
    id: 'breaking',
    title: 'Square News Briefing',
    ratio: '1:1',
    desc: 'Bold social square card with red breaking banner.',
    build: (vault) => {
      const p = emptyProject();
      p.meta.ratio = '1:1';
      p.customFx = structuredClone(vault);
      p.tracks = [
        {
          id: 't1',
          type: 'card',
          label: 'Briefing',
          duration: 3.5,
          fit: 'cover',
          look: 'none',
          brightness: 0,
          contrast: 0,
          card: {
            headline: 'BIGGEST SHIFT\nOF 2026',
            subtext: 'Creators own their studio locally.',
            badge: 'BRIEFING',
            bg1: '#0B1221',
            bg2: '#143296',
            accent: '#DC2626',
            textColor: '#FFFFFF',
            layout: 'bold',
          },
          anim: defAnim('easeOut', 1.07),
          transition: { type: 'cut', sec: 0 },
          fx: [{ id: 'scanlines', params: { alpha: 0.12, step: 6 } }],
        },
      ];
      p.captions.style = {
        preset: 'breaking',
        font: '"DM Sans", -apple-system, sans-serif',
        size: 34,
        y: 0.82,
        color: '#FFFFFF',
        highlight: '#FACC15',
        bg: '#DC2626',
        anim: 'slideUp',
      };
      p.captions.items = [{ id: 'c1', text: 'LOCAL-FIRST AI VIDEO IS HERE', start: 0, end: 3.45 }];
      return p;
    },
  },
  {
    id: 'wide',
    title: 'Widescreen Opener',
    ratio: '16:9',
    desc: '1280×720 HD chapter opener with ambient light leak.',
    build: (vault) => {
      const p = emptyProject();
      p.meta.ratio = '16:9';
      p.customFx = structuredClone(vault);
      p.tracks = [
        {
          id: 't1',
          type: 'card',
          label: 'Chapter 01',
          duration: 3,
          fit: 'cover',
          look: 'none',
          brightness: 0,
          contrast: 0,
          card: {
            headline: 'CHAPTER 01: THE SETUP',
            subtext: 'Drop in your own clips anytime',
            badge: '16:9 HD',
            bg1: '#07090F',
            bg2: '#1D4ED8',
            accent: '#2563EB',
            textColor: '#FFFFFF',
            layout: 'editorial',
          },
          anim: {
            ease: 'easeOut',
            from: { scale: 1, x: -16, y: 0, rot: 0, opacity: 1 },
            to: { scale: 1.06, x: 16, y: 0, rot: 0, opacity: 1 },
          },
          transition: { type: 'cut', sec: 0 },
          fx: [{ id: 'lightLeak', params: { hue: 215, intensity: 0.5 } }],
        },
      ];
      p.captions.style = {
        preset: 'minimal',
        font: '"DM Sans", -apple-system, sans-serif',
        size: 36,
        y: 0.84,
        color: '#FFFFFF',
        highlight: '#FACC15',
        bg: 'rgba(0,0,0,0.6)',
        anim: 'fade',
      };
      p.captions.items = [{ id: 'c1', text: 'Add photos or video clips to begin.', start: 0, end: 2.9 }];
      return p;
    },
  },
];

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
  return { spans, total: Math.max(0.2, cur) };
}

function applyEase(name: string, p: number): number {
  const x = Math.max(0, Math.min(1, p));
  if (name === 'easeIn') return x * x * x;
  if (name === 'easeOut') return 1 - Math.pow(1 - x, 3);
  if (name === 'easeInOut') return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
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

function wrapLines(ctx: CanvasRenderingContext2D, txt: string, maxW: number, maxL = 4): string[] {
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
  return out.slice(0, maxL);
}

const cardCache = new Map<string, HTMLCanvasElement>();

function drawProceduralCard(ctx: CanvasRenderingContext2D, tr: Track, w: number, h: number): void {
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
  const key = `${w}x${h}:${c.bg1}|${c.bg2}|${c.accent}|${c.textColor}|${c.layout}|${c.badge}|${c.headline}|${c.subtext}`;
  const cached = cardCache.get(key);
  if (cached) {
    ctx.drawImage(cached, 0, 0);
    return;
  }

  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = off.getContext('2d');
  const tctx = octx || ctx;

  const s = Math.min(w, h) / 720;
  const g = tctx.createLinearGradient(0, 0, w * 0.25, h);
  g.addColorStop(0, c.bg1 || '#070B19');
  g.addColorStop(1, c.bg2 || '#143296');
  tctx.fillStyle = g;
  tctx.fillRect(0, 0, w, h);

  tctx.strokeStyle = 'rgba(255,255,255,.06)';
  tctx.lineWidth = Math.max(1, 1.5 * s);
  tctx.beginPath();
  for (let x = 0; x < w; x += 68 * s) {
    tctx.moveTo(x, 0);
    tctx.lineTo(x, h);
  }
  for (let y = 0; y < h; y += 68 * s) {
    tctx.moveTo(0, y);
    tctx.lineTo(w, y);
  }
  tctx.stroke();

  const r = tctx.createRadialGradient(w * 0.5, h * 0.42, 10, w * 0.5, h * 0.42, Math.max(w, h) * 0.65);
  r.addColorStop(0, (c.accent || '#2563EB') + '44');
  r.addColorStop(1, 'rgba(0,0,0,0)');
  tctx.fillStyle = r;
  tctx.fillRect(0, 0, w, h);

  const lay = c.layout || 'center';
  const al = lay === 'editorial' ? 'left' : 'center';
  const ax = lay === 'editorial' ? w * 0.1 : w * 0.5;
  const mx = w * 0.82;
  const cy = h * 0.42;

  tctx.save();
  tctx.textAlign = al;
  tctx.textBaseline = 'middle';
  if (c.badge) {
    tctx.font = `700 ${Math.round(18 * s)}px "DM Sans", sans-serif`;
    const bw = tctx.measureText(c.badge).width + 26 * s;
    const bh = 32 * s;
    const bx = al === 'left' ? ax : ax - bw / 2;
    tctx.fillStyle = c.accent || '#DC2626';
    tctx.beginPath();
    tctx.roundRect(bx, cy - 95 * s, bw, bh, 8 * s);
    tctx.fill();
    tctx.fillStyle = '#FFFFFF';
    tctx.fillText(c.badge, al === 'left' ? bx + 13 * s : ax, cy - 95 * s + bh / 2 + 1);
  }
  const hs = (lay === 'bold' ? 62 : 52) * s;
  tctx.font = `800 ${Math.round(hs)}px "DM Sans", sans-serif`;
  const hl = wrapLines(tctx, c.headline || 'TITLE', mx, 4);
  const lh = hs * 1.14;
  const y0 = cy - ((hl.length - 1) * lh) / 2;
  tctx.fillStyle = c.textColor || '#FFFFFF';
  hl.forEach((ln, i) => tctx.fillText(ln, ax, y0 + i * lh));

  if (c.subtext) {
    tctx.font = `500 ${Math.round(23 * s)}px "DM Sans", sans-serif`;
    tctx.fillStyle = 'rgba(226,232,240,.9)';
    const sl = wrapLines(tctx, c.subtext, mx, 2);
    const sy = y0 + hl.length * lh + 14 * s;
    sl.forEach((ln, i) => tctx.fillText(ln, ax, sy + i * 28 * s));
  }
  tctx.restore();

  if (octx) {
    if (cardCache.size >= 12) {
      const oldest = cardCache.keys().next().value;
      if (oldest) cardCache.delete(oldest);
    }
    cardCache.set(key, off);
    ctx.drawImage(off, 0, 0);
  }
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
  eP: number,
  sh: { x: number; y: number },
  pausedPreview = false
): void {
  const an = tr.anim;
  const fr = {
    scale: an?.from?.scale ?? 1,
    x: an?.from?.x ?? 0,
    y: an?.from?.y ?? 0,
    rot: an?.from?.rot ?? 0,
    opacity: an?.from?.opacity ?? 1,
  };
  const to = {
    scale: an?.to?.scale ?? 1,
    x: an?.to?.x ?? 0,
    y: an?.to?.y ?? 0,
    rot: an?.to?.rot ?? 0,
    opacity: an?.to?.opacity ?? 1,
  };
  const ss = Math.min(w, h) / 720;
  const sc = lerp(fr.scale, to.scale, eP);
  const tx = lerp(fr.x, to.x, eP) * ss + sh.x;
  const ty = lerp(fr.y, to.y, eP) * ss + sh.y;
  const rt = (lerp(fr.rot, to.rot, eP) * Math.PI) / 180;
  const rawOp = Math.max(0, Math.min(1, lerp(fr.opacity, to.opacity, eP)));
  const op = pausedPreview && eP < 0.04 && rawOp < 0.2 ? 1 : rawOp;
  const fit = tr.fit || (project.meta.fill === false ? 'contain' : 'cover');

  if (fit === 'contain-blur' && dr) {
    const { blurCanvas: bc, blurCtx: bx } = getBlurScratch();
    ctx.save();
    ctx.globalAlpha *= op;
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
  ctx.globalAlpha *= op;
  ctx.translate(w / 2 + tx, h / 2 + ty);
  if (rt) ctx.rotate(rt);
  ctx.scale(sc, sc);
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

function drawOverlays(ctx: CanvasRenderingContext2D, project: Project, w: number, h: number, t: number): void {
  const s = Math.min(w, h) / 720;
  const marginX = Math.max(14 * s, w * 0.04);
  const marginY = Math.max(14 * s, h * 0.04);

  const usedRects: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  const activeCap = (project.captions?.items || []).find((c) => t >= c.start && t <= c.end && c.text);
  if (activeCap) {
    const capY = h * Math.max(0.08, Math.min(0.92, project.captions.style?.y ?? 0.78));
    const capBandHalf = Math.max(38 * s, (project.captions.style?.size || 40) * s * 1.45);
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
    if (!ov.text || t < (ov.start ?? 0) || t > (ov.end ?? 9999)) continue;
    let sz = Math.round(Math.max(12, Math.min(42, ov.size || 22)) * s);
    ctx.save();
    ctx.font = `700 ${sz}px "DM Sans", sans-serif`;
    const maxTextW = Math.max(60, w - marginX * 2 - 40 * s);
    let tw = ctx.measureText(ov.text).width;
    if (tw > maxTextW) {
      sz = Math.max(Math.round(11 * s), Math.floor((sz * maxTextW) / Math.max(1, tw)));
      ctx.font = `700 ${sz}px "DM Sans", sans-serif`;
      tw = Math.min(maxTextW, ctx.measureText(ov.text).width);
    }

    const bw = ov.kind === 'watermark' ? Math.min(w - marginX * 2, tw + 12 * s) : Math.min(w - marginX * 2, tw + (ov.kind === 'lower3rd' ? 36 : 28) * s);
    const bh = ov.kind === 'watermark' ? sz * 1.35 : sz * (ov.kind === 'lower3rd' ? 1.85 : 1.75);

    const minX = marginX + bw / 2;
    const maxX = Math.max(minX, w - marginX - bw / 2);
    const minY = marginY + bh / 2;
    const maxY = Math.max(minY, h - marginY - bh / 2);

    const x = Math.max(minX, Math.min(maxX, w * (ov.x ?? 0.5)));
    let y = Math.max(minY, Math.min(maxY, h * (ov.y ?? 0.08)));

    if (hitsRect(x - bw / 2, y - bh / 2, x + bw / 2, y + bh / 2)) {
      const candidates = [
        y,
        minY + 4 * s,
        h * 0.14,
        h * 0.24,
        maxY - 4 * s,
        h * 0.5,
      ];
      for (const cy of candidates) {
        const clamped = Math.max(minY, Math.min(maxY, cy));
        if (!hitsRect(x - bw / 2, clamped - bh / 2, x + bw / 2, clamped + bh / 2)) {
          y = clamped;
          break;
        }
      }
    }

    usedRects.push({
      x1: x - bw / 2 - 4 * s,
      y1: y - bh / 2 - 4 * s,
      x2: x + bw / 2 + 4 * s,
      y2: y + bh / 2 + 4 * s,
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (ov.kind === 'watermark') {
      ctx.globalAlpha = 0.72;
      ctx.shadowColor = 'rgba(0,0,0,.6)';
      ctx.shadowBlur = 6 * s;
      ctx.fillStyle = ov.color || '#FFFFFF';
      ctx.fillText(ov.text, x, y, maxTextW);
    } else {
      ctx.fillStyle = ov.bg || (ov.kind === 'lower3rd' ? '#143296' : '#1D4ED8');
      ctx.beginPath();
      ctx.roundRect(x - bw / 2, y - bh / 2, bw, bh, (ov.kind === 'lower3rd' ? 8 : 10) * s);
      ctx.fill();
      if (ov.kind === 'lower3rd') {
        ctx.fillStyle = '#EF4444';
        ctx.fillRect(x - bw / 2, y - bh / 2, 6 * s, bh);
      }
      ctx.fillStyle = ov.color || '#FFFFFF';
      ctx.fillText(ov.text, x + (ov.kind === 'lower3rd' ? 3 * s : 0), y + 1, maxTextW);
    }
    ctx.restore();
  }
}

function drawCaptions(
  ctx: CanvasRenderingContext2D,
  project: Project,
  w: number,
  h: number,
  t: number,
  pausedPreview = false
): void {
  const st = project.captions.style;
  const act = (project.captions.items || []).find((c) => t >= c.start && t <= c.end);
  if (!act?.text) return;
  const s = Math.min(w, h) / 720;
  const rawEl = Math.max(0, t - act.start);
  // Keep captions visible when paused right on a caption boundary (e.g. t = 0)
  const el = pausedPreview && rawEl < 0.08 ? 0.25 : rawEl;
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
  if (!pausedPreview || rem >= 0.05) {
    al *= Math.min(1, rem / 0.12);
  }
  const fam = st.font || '"DM Sans", sans-serif';
  const pad = 18 * s;
  const mx = w * 0.88 - pad * 2;
  let fs = Math.round((st.size || 40) * s);
  let lns: string[] = [];
  for (let k = 0; k < 10; k++) {
    ctx.font = `800 ${fs}px ${fam}`;
    lns = wrapLines(ctx, act.text, mx, 3);
    if (lns.length <= 3 && Math.max(0, ...lns.map((l) => ctx.measureText(l).width)) <= mx) break;
    fs = Math.max(13, Math.round(fs * 0.88));
  }
  const lh = fs * 1.24;
  const bW = Math.min(w * 0.94, Math.max(40, ...lns.map((l) => ctx.measureText(l).width)) + pad * 2);
  const bH = lns.length * lh + 18 * s;
  const cy = Math.min(h * 0.95 - bH / 2, Math.max(h * 0.05 + bH / 2, h * (st.y ?? 0.78) + dy));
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
  pausedPreview = false
): Promise<void> {
  const tr = sp.track;
  const eP = applyEase(tr.anim?.ease || 'easeOut', Math.max(0, Math.min(1, lt / sp.dur)));
  const sh = { x: xs, y: ys };
  const sf = (tr.fx || []).find((f) => f.id === 'shake');
  if (sf) {
    const a = (sf.params?.amp ?? 6) * (Math.min(w, h) / 720);
    const f = sf.params?.freq ?? 14;
    sh.x += Math.sin(lt * f * 2.1) * a;
    sh.y += Math.cos(lt * f * 2.7) * a;
  }
  if (tr.type === 'card') {
    const fr = {
      scale: tr.anim?.from?.scale ?? 1,
      x: tr.anim?.from?.x ?? 0,
      y: tr.anim?.from?.y ?? 0,
      rot: tr.anim?.from?.rot ?? 0,
      opacity: tr.anim?.from?.opacity ?? 1,
    };
    const to = {
      scale: tr.anim?.to?.scale ?? 1,
      x: tr.anim?.to?.x ?? 0,
      y: tr.anim?.to?.y ?? 0,
      rot: tr.anim?.to?.rot ?? 0,
      opacity: tr.anim?.to?.opacity ?? 1,
    };
    const ss = Math.min(w, h) / 720;
    const rawOp = Math.max(0, Math.min(1, lerp(fr.opacity, to.opacity, eP)));
    const cardOp = pausedPreview && eP < 0.04 && rawOp < 0.2 ? 1 : rawOp;
    ctx.save();
    ctx.globalAlpha = alpha * cardOp;
    if (exSc !== 1) {
      ctx.translate(w / 2, h / 2);
      ctx.scale(exSc, exSc);
      ctx.translate(-w / 2, -h / 2);
    }
    ctx.translate(w / 2 + lerp(fr.x, to.x, eP) * ss + sh.x, h / 2 + lerp(fr.y, to.y, eP) * ss + sh.y);
    const rt = (lerp(fr.rot, to.rot, eP) * Math.PI) / 180;
    if (rt) ctx.rotate(rt);
    const sc = lerp(fr.scale, to.scale, eP);
    ctx.scale(sc, sc);
    ctx.translate(-w / 2, -h / 2);
    drawProceduralCard(ctx, tr, w, h);
    ctx.restore();
    return;
  }
  const d = await getD(tr, lt);
  if (d) {
    ctx.save();
    ctx.globalAlpha = alpha;
    if (exSc !== 1) {
      ctx.translate(w / 2, h / 2);
      ctx.scale(exSc, exSc);
      ctx.translate(-w / 2, -h / 2);
    }
    drawMediaFitted(ctx, project, d.el, d.w, d.h, w, h, tr, eP, sh, pausedPreview);
    ctx.restore();
    d.cleanup?.();
  }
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
  pausedPreview = false
): Promise<{ curIndex: number }> {
  const { spans, total } = computeTimeline(project);
  ctx.fillStyle = project.meta.bg || '#07090F';
  ctx.fillRect(0, 0, w, h);
  if (!spans.length) {
    ctx.fillStyle = '#94A3B8';
    ctx.font = `600 ${Math.round((22 * Math.min(w, h)) / 720)}px "DM Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('Add photos, video, or load a starter template', w / 2, h / 2);
    drawOverlays(ctx, project, w, h, Math.max(0, t));
    drawCaptions(ctx, project, w, h, Math.max(0, t), pausedPreview);
    return { curIndex: -1 };
  }
  const ct = Math.max(0, Math.min(total - 0.001, t));
  const sp = spans.find((s) => ct >= s.start && ct < s.end) || spans[spans.length - 1];
  const lt = ct - sp.start;
  const tr = sp.track.transition || { type: 'cut', sec: 0 };
  const tSec = sp.index > 0 ? Math.min(tr.sec || 0, sp.dur * 0.45, spans[sp.index - 1].dur * 0.45) : 0;

  if (tSec > 0 && lt < tSec && tr.type !== 'cut') {
    const prev = spans[sp.index - 1];
    const tp = lt / tSec;
    const dP = async (al: number, xs: number, ys: number, sc: number) => {
      if (tailCan && tailIdx === prev.index) {
        ctx.save();
        ctx.globalAlpha = al;
        if (sc !== 1) {
          ctx.translate(w / 2, h / 2);
          ctx.scale(sc, sc);
          ctx.translate(-w / 2, -h / 2);
        }
        ctx.drawImage(tailCan, xs, ys);
        ctx.restore();
      } else {
        await renderTrackVisual(ctx, project, prev, prev.dur, w, h, getD, al, xs, ys, sc);
      }
    };
    if (tr.type === 'fade') {
      await dP(1 - tp, 0, 0, 1);
      await renderTrackVisual(ctx, project, sp, lt, w, h, getD, tp, 0, 0, 1);
    } else if (tr.type === 'slideLeft') {
      await dP(1, -w * tp, 0, 1);
      await renderTrackVisual(ctx, project, sp, lt, w, h, getD, 1, w * (1 - tp), 0, 1);
    } else if (tr.type === 'wipeUp') {
      await dP(1, 0, -h * tp, 1);
      await renderTrackVisual(ctx, project, sp, lt, w, h, getD, 1, 0, h * (1 - tp), 1);
    } else if (tr.type === 'zoom') {
      await dP(1 - tp, 0, 0, 1 + tp * 0.25);
      await renderTrackVisual(ctx, project, sp, lt, w, h, getD, tp, 0, 0, 0.85 + 0.15 * tp);
    } else if (tr.type === 'flash') {
      await renderTrackVisual(ctx, project, sp, lt, w, h, getD, 1, 0, 0, 1);
      ctx.fillStyle = `rgba(255,255,255,${1 - tp})`;
      ctx.fillRect(0, 0, w, h);
    }
  } else {
    await renderTrackVisual(ctx, project, sp, lt, w, h, getD, 1, 0, 0, 1, pausedPreview);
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

  drawOverlays(ctx, project, w, h, ct);
  drawCaptions(ctx, project, w, h, ct, pausedPreview);
  return { curIndex: sp.index };
}
