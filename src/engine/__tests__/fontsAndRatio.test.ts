import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_TEXT_FONT, TEXT_FONTS, resolveFontCss } from '../fonts';
import { chooseAdaptiveFit, detectClosestProjectRatio, detectClosestSlideFormat } from '../mediaRatio';
import { slideFontCss } from '../slideDeck';
import { sanitizeProject } from '../aiBridge';
import { RATIOS, emptyProject } from '../renderer';

test('shared font catalog resolves IDs, labels, legacy values, and custom stacks', () => {
  assert.ok(TEXT_FONTS.length >= 10);
  assert.equal(resolveFontCss(), DEFAULT_TEXT_FONT);
  assert.equal(resolveFontCss('"DM Sans", sans-serif'), DEFAULT_TEXT_FONT);
  assert.equal(resolveFontCss('baskerville'), '"Baskerville", "Book Antiqua", Georgia, serif');
  assert.equal(resolveFontCss('Impact Condensed'), '"Impact", "Haettenschweiler", "Arial Narrow", sans-serif');
  assert.equal(resolveFontCss('"Custom Brand Face", serif'), '"Custom Brand Face", serif');
});

test('slideFontCss maps all extended slide typography families', () => {
  const keys = ['sans', 'geometric', 'serif', 'editorial', 'condensed', 'display', 'mono'] as const;
  const cssValues = new Set(keys.map((k) => slideFontCss(k)));
  assert.equal(cssValues.size, keys.length);
});

test('detectClosestProjectRatio picks exact matching canvas ratio symmetrically', () => {
  assert.equal(detectClosestProjectRatio(1080, 1920), '9:16');
  assert.equal(detectClosestProjectRatio(1080, 1350), '4:5');
  assert.equal(detectClosestProjectRatio(1080, 1080), '1:1');
  assert.equal(detectClosestProjectRatio(1500, 1200), '5:4');
  assert.equal(detectClosestProjectRatio(1920, 1080), '16:9');
  assert.equal(detectClosestProjectRatio(0, 0, '4:5'), '4:5');
  assert.deepEqual(RATIOS['4:5'], [720, 900]);
});

test('detectClosestSlideFormat detects closest social slide format', () => {
  assert.equal(detectClosestSlideFormat(1080, 1920), '9:16');
  assert.equal(detectClosestSlideFormat(1080, 1440), '3:4');
  assert.equal(detectClosestSlideFormat(1080, 1350), '4:5');
  assert.equal(detectClosestSlideFormat(1200, 1200), '1:1');
  assert.equal(detectClosestSlideFormat(1920, 1080), '16:9');
});

test('chooseAdaptiveFit protects mismatched images from aggressive cropping', () => {
  // Matching or near-matching ratios stay cover
  assert.equal(chooseAdaptiveFit(1080, 1920, '9:16', true), 'cover');
  assert.equal(chooseAdaptiveFit(1080, 1350, '4:5', true), 'cover');
  // Wide image in vertical 9:16 frame switches to contain-blur
  assert.equal(chooseAdaptiveFit(1920, 1080, '9:16', true), 'contain-blur');
  // Tall image in wide 16:9 frame switches to contain-blur
  assert.equal(chooseAdaptiveFit(1080, 1920, '16:9', true), 'contain-blur');
  // Explicit show-whole preference respected
  assert.equal(chooseAdaptiveFit(1080, 1920, '9:16', false), 'contain');
});

test('sanitizeProject preserves overlay font and 4:5 responsive slots', () => {
  const proj = emptyProject();
  proj.meta.ratio = '4:5';
  proj.overlays.push({
    id: 'ov_font',
    kind: 'headline',
    text: 'Title test',
    x: 0.5,
    y: 0.25,
    start: 0,
    end: 3,
    size: 48,
    color: '#FFFFFF',
    bg: '#1D4ED8',
    font: 'Georgia, "Times New Roman", serif',
    responsive: {
      '4:5': { x: 0.5, y: 0.22, size: 46 },
    },
  });
  const res = sanitizeProject(proj, new Map());
  assert.equal(res.project.meta.ratio, '4:5');
  assert.equal(res.project.overlays[0]?.font, 'Georgia, "Times New Roman", serif');
  assert.deepEqual(res.project.overlays[0]?.responsive?.['4:5'], { x: 0.5, y: 0.22, size: 46 });
});
