import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearRendererTextCaches,
  drawSceneFrame,
  emptyProject,
} from '../renderer';
import { parseCaptionText } from '../aiBridge';
import type { Project } from '../../types/studio';

interface TextDrawRecord {
  text: string;
  alpha: number;
  clipWidth: number | null;
}

function makeMockCanvasContext() {
  const draws: TextDrawRecord[] = [];
  const stateStack: Array<{ alpha: number; clipWidth: number | null }> = [];
  let currentAlpha = 1;
  let pendingRectW: number | null = null;
  let currentClipW: number | null = null;

  const ctx = {
    font: '700 40px "DM Sans", sans-serif',
    fillStyle: '#FFFFFF',
    strokeStyle: '#FFFFFF',
    lineWidth: 1,
    lineJoin: 'miter',
    textAlign: 'center',
    textBaseline: 'middle',
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetY: 0,
    globalCompositeOperation: 'source-over',
    get globalAlpha() {
      return currentAlpha;
    },
    set globalAlpha(v: number) {
      currentAlpha = v;
    },
    save() {
      stateStack.push({ alpha: currentAlpha, clipWidth: currentClipW });
    },
    restore() {
      const prev = stateStack.pop();
      if (prev) {
        currentAlpha = prev.alpha;
        currentClipW = prev.clipWidth;
      }
    },
    translate() {},
    scale() {},
    rotate() {},
    setLineDash() {},
    beginPath() {
      pendingRectW = null;
    },
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    rect(_x: number, _y: number, w: number) {
      pendingRectW = w;
    },
    roundRect(_x: number, _y: number, w: number) {
      pendingRectW = w;
    },
    clip() {
      if (pendingRectW !== null) currentClipW = pendingRectW;
    },
    fill() {},
    stroke() {},
    fillRect() {},
    clearRect() {},
    drawImage() {},
    createLinearGradient() {
      return { addColorStop() {} };
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
    measureText(s: string) {
      return { width: String(s || '').length * 14 };
    },
    fillText(text: string) {
      draws.push({ text: String(text), alpha: currentAlpha, clipWidth: currentClipW });
    },
    strokeText(text: string) {
      draws.push({ text: String(text), alpha: currentAlpha, clipWidth: currentClipW });
    },
  };

  return { ctx: ctx as unknown as CanvasRenderingContext2D, draws };
}

function withMockDocument<T>(fn: () => Promise<T>): Promise<T> {
  const prevDoc = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = {
    createElement() {
      const { ctx } = makeMockCanvasContext();
      return {
        width: 720,
        height: 1280,
        getContext: () => ctx,
      };
    },
  };
  return fn().finally(() => {
    if (prevDoc === undefined) delete (globalThis as { document?: unknown }).document;
    else (globalThis as { document?: unknown }).document = prevDoc;
  });
}

test('paused initial frame on empty timeline draws both animated overlays and captions at full opacity', async () => {
  clearRendererTextCaches();
  const proj: Project = emptyProject();
  proj.overlays.push({
    id: 'ov_1',
    kind: 'editorial',
    text: 'KEY MOMENT',
    subtext: 'Scene highlight',
    x: 0.5,
    y: 0.16,
    start: 0,
    end: 3,
    size: 38,
    color: '#FFFFFF',
    bg: '#0F172A',
    anim: 'springLand',
  });
  proj.overlays.push({
    id: 'ov_2',
    kind: 'lower3rd',
    text: 'MASKED TITLE',
    x: 0.5,
    y: 0.34,
    start: 0,
    end: 3,
    size: 34,
    color: '#FFFFFF',
    bg: '#143296',
    anim: 'maskSlide',
  });
  proj.captions.items = [{ id: 'c1', text: 'Immediate caption', start: 0, end: 0.1 }];

  const { ctx, draws } = makeMockCanvasContext();
  await withMockDocument(() =>
    drawSceneFrame(ctx, proj, {}, 720, 1280, 0, 0, () => null, null, -1, undefined, true)
  );

  const springDraw = draws.find((d) => d.text.includes('KEY MOMENT'));
  assert.ok(springDraw, 'expected KEY MOMENT overlay to render at paused t=0');
  assert.equal(springDraw.alpha, 1);

  const maskDraw = draws.find((d) => d.text.includes('MASKED TITLE'));
  assert.ok(maskDraw, 'expected MASKED TITLE maskSlide overlay to render visibly at paused t=0');
  assert.equal(maskDraw.alpha, 1);
  assert.ok(maskDraw.clipWidth === null || maskDraw.clipWidth > 40);

  const capDraw = draws.find((d) => d.text.includes('Immediate caption'));
  assert.ok(capDraw, 'expected caption to render at paused t=0');
  assert.equal(capDraw.alpha, 1);
});

test('paused preview during clip transition renders incoming card headline and captions visibly', async () => {
  clearRendererTextCaches();
  const proj: Project = emptyProject();
  proj.tracks = [
    {
      id: 'c1',
      type: 'card',
      label: 'Hook',
      duration: 2.0,
      fit: 'cover',
      look: 'none',
      brightness: 0,
      contrast: 0,
      card: {
        headline: 'FIRST CARD',
        subtext: '',
        badge: '',
        bg1: '#070B19',
        bg2: '#143296',
        accent: '#2563EB',
        textColor: '#FFFFFF',
        layout: 'center',
      },
      anim: { ease: 'easeOut', from: { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 }, to: { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 } },
      transition: { type: 'cut', sec: 0 },
      fx: [],
    },
    {
      id: 'c2',
      type: 'card',
      label: 'Payoff',
      duration: 2.5,
      fit: 'cover',
      look: 'none',
      brightness: 0,
      contrast: 0,
      card: {
        headline: 'SECOND CARD',
        subtext: 'Still visible mid-fade',
        badge: 'NEW',
        bg1: '#07131F',
        bg2: '#0E7490',
        accent: '#22C55E',
        textColor: '#FFFFFF',
        layout: 'center',
      },
      anim: { ease: 'easeOut', from: { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 }, to: { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 } },
      transition: { type: 'fade', sec: 0.3 },
      fx: [],
    },
  ];
  proj.captions.items = [{ id: 'cap1', text: 'Caption on cut', start: 2.0, end: 4.5 }];

  const { ctx, draws } = makeMockCanvasContext();
  // TimelinePanel seeks to sp.start + 0.08 when tapping a transition or early in clip 2
  await withMockDocument(() =>
    drawSceneFrame(ctx, proj, {}, 720, 1280, 2.08, 62, () => null, null, -1, undefined, true)
  );

  const card2Draw = draws.find((d) => d.text.includes('SECOND CARD'));
  assert.ok(card2Draw, 'expected incoming card headline to render during paused transition preview');
  assert.ok(card2Draw.alpha > 0.05, `expected headline alpha > 0.05, got ${card2Draw.alpha}`);

  const subDraw = draws.find((d) => d.text.includes('Still visible mid-fade'));
  assert.ok(subDraw, 'expected delayed subtext to render during paused transition preview');
  assert.ok(subDraw.alpha > 0.05, `expected subtext alpha > 0.05, got ${subDraw.alpha}`);

  const capDraw = draws.find((d) => d.text.includes('Caption on cut'));
  assert.ok(capDraw, 'expected caption on clip 2 transition seam to render visibly');
  assert.equal(capDraw.alpha, 1);
});

test('parseCaptionText assigns full readable durations when timeline duration is 0', () => {
  const untimed = parseCaptionText('Line one\nLine two', 0);
  assert.equal(untimed.length, 2);
  assert.equal(untimed[0].start, 0);
  assert.ok(untimed[0].end >= 2.0, `expected >= 2s end, got ${untimed[0].end}`);
  assert.ok(untimed[1].start >= 2.0);
  assert.ok(untimed[1].end > untimed[1].start + 1.0);

  const timed = parseCaptionText('00:00.0 | Opening line', 0);
  assert.equal(timed.length, 1);
  assert.equal(timed[0].start, 0);
  assert.ok(timed[0].end >= 2.5);
});
