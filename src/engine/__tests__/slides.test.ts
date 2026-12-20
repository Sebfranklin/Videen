import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLYER_CAROUSEL_SKILL_ID,
  FLYER_CAROUSEL_SKILL_MD,
  UNVIBE_SKILL_ID,
  UNVIBE_SKILL_MD,
  promptNeedsSlideSkills,
  promptNeedsUnvibeSkill,
} from '../slideSkills';
import {
  MAX_SLIDES_PER_DECK,
  STARTER_LOOKS,
  createStarterSlideDeck,
  parseAiSlideDeckPayload,
  sanitizeSlideDeck,
  wcagContrastRatio,
} from '../slideDeck';
import { encodeGif89a, renderSlideToSvg } from '../slideExport';
import {
  DEFAULT_SKILLS,
  buildSystemSkillPrompt,
  classifyAiIntent,
  parseConversationalAiReply,
} from '../aiBridge';

test('cleaned built-in slide and unvibe skills strip pasting, intro, and ToAPIs/API-key text', () => {
  const combined = `${FLYER_CAROUSEL_SKILL_MD}\n${UNVIBE_SKILL_MD}`;
  const banned = [
    'Paste this whole file',
    'How to use it',
    'toapis',
    'TOAPIS_API_KEY',
    'aff=qVwz',
    "If you can't make pictures yourself",
    'Everything below this line is written to the AI',
    'html2canvas',
    'publikphigor',
    'Koladele Olaitan',
  ];
  for (const term of banned) {
    assert.equal(
      combined.toLowerCase().includes(term.toLowerCase()),
      false,
      `Found forbidden string "${term}" in cleaned skill text`
    );
  }
  assert.ok(FLYER_CAROUSEL_SKILL_MD.startsWith('## Instructions for the AI'));
  assert.ok(UNVIBE_SKILL_MD.startsWith('## Instructions for the AI'));
});

test('intent routing keeps casual chat fast and auto-activates slide and unvibe skills only when needed', () => {
  assert.equal(promptNeedsSlideSkills('Create a 5-slide Instagram carousel'), true);
  assert.equal(promptNeedsSlideSkills('Make a YouTube thumbnail for this cut'), true);
  assert.equal(promptNeedsSlideSkills('Export the flyer as SVG and GIF'), true);
  assert.equal(promptNeedsSlideSkills('Trim clip 1 by 2 seconds'), false);

  assert.equal(promptNeedsUnvibeSkill('Audit this layout for WCAG contrast'), true);
  assert.equal(promptNeedsUnvibeSkill('Unvibe the slide headlines'), true);
  assert.equal(promptNeedsUnvibeSkill('Mute audio track'), false);

  // Fast intent classification: questions and greetings stay in chat mode
  assert.equal(classifyAiIntent('hi there'), 'chat');
  assert.equal(classifyAiIntent('How do I export a GIF from my slides?'), 'chat');
  assert.equal(classifyAiIntent('Give me 3 hook ideas for my opening clip'), 'chat');
  assert.equal(classifyAiIntent('Build a LinkedIn carousel storyboard'), 'slides');
  assert.equal(classifyAiIntent('Run an unvibe contrast audit'), 'audit');
  assert.equal(classifyAiIntent('Cut the first 2 seconds and add captions'), 'edit');
  assert.equal(classifyAiIntent('Looks good?', true), 'edit'); // pinned ref forces edit

  const disabledBuiltIns = DEFAULT_SKILLS.map((s) =>
    s.id === FLYER_CAROUSEL_SKILL_ID || s.id === UNVIBE_SKILL_ID ? { ...s, enabled: false } : s
  );

  // Chat prompt must stay tiny and never dump heavy editing specs
  const chatPrompt = buildSystemSkillPrompt(disabledBuiltIns, 'Give me 3 hook ideas');
  assert.ok(chatPrompt.length < 1500, `Expected compact chat prompt, got ${chatPrompt.length} chars`);
  assert.equal(chatPrompt.includes('FULL_SKILL'), false);
  assert.equal(chatPrompt.includes('### flyer-carousel.md'), false);

  const slidePrompt = buildSystemSkillPrompt(disabledBuiltIns, 'Build a LinkedIn carousel storyboard');
  assert.ok(slidePrompt.includes('Social Slides & Thumbnail designer'));
  assert.ok(slidePrompt.includes('### flyer-carousel.md'));
  assert.ok(slidePrompt.includes('### unvibe.md'));

  const auditPrompt = buildSystemSkillPrompt(disabledBuiltIns, 'Run an unvibe contrast audit');
  assert.ok(auditPrompt.includes('design craft reviewer'));
  assert.ok(auditPrompt.includes('The 11 house rules'));
});

test('parseConversationalAiReply handles plain text and no-op JSON without treating them as edits', () => {
  const plain = parseConversationalAiReply('Start with a bold close-up frame and cut the greeting.');
  assert.ok(plain);
  assert.equal(plain.text, 'Start with a bold close-up frame and cut the greeting.');

  const noOpJson = parseConversationalAiReply(
    JSON.stringify({
      summary: 'I can help with that. Which direction fits best?',
      ops: [],
      choices: ['Swiss Grid', 'Night Press'],
      actions: [
        { label: 'Open Social Slides', kind: 'open_slides' },
        { label: 'Unsafe', kind: 'delete_everything' },
      ],
    })
  );
  assert.ok(noOpJson);
  assert.equal(noOpJson.choices?.length, 2);
  assert.equal(noOpJson.actions?.length, 1);
  assert.equal(noOpJson.actions?.[0].kind, 'open_slides');

  // Actual mutation JSON or slideDeck JSON returns null so edit/slides handlers run.
  assert.equal(parseConversationalAiReply(JSON.stringify({ ops: [{ op: 'patch_meta', patch: {} }] })), null);
  assert.equal(parseConversationalAiReply(JSON.stringify({ slideDeck: { slides: [] } })), null);
});

test('WCAG contrast calculation is exact and all starter looks pass AA', () => {
  const bw = wcagContrastRatio('#000000', '#ffffff');
  assert.ok(Math.abs(bw - 21) < 0.01);
  assert.equal(wcagContrastRatio('#123456', '#123456'), 1);

  for (const look of STARTER_LOOKS) {
    const deck = createStarterSlideDeck(look.id, '4:5');
    for (const slide of deck.slides) {
      const ratio = wcagContrastRatio(slide.ink, slide.bg1);
      assert.ok(ratio >= 4.5, `${look.name} slide ${slide.name} contrast ${ratio.toFixed(2)} < 4.5`);
    }
  }
});

test('sanitizeSlideDeck and parseAiSlideDeckPayload validate strictly and enforce storyboard gate', () => {
  const fenced = '```json\n' +
    JSON.stringify({
      summary: 'Drafted 2 slides.',
      ops: [],
      slideDeck: {
        title: 'Launch Deck',
        format: '4:5',
        status: 'approved',
        lookName: 'Swiss Grid',
        fontFamily: 'sans',
        slides: [
          {
            name: '01 Hook',
            layout: 'poster',
            bgKind: 'image',
            bg1: '#f4f6f8',
            bg2: '#e2e8f0',
            ink: '#0f172a',
            accent: '#1d4ed8',
            headline: 'Launch day',
            body: 'Ship sharp visuals.',
            imageDataUrl: 'javascript:alert(1)',
          },
          {
            name: '02 End',
            layout: 'card',
            bgKind: 'solid',
            bg1: '#0f172a',
            bg2: '#1e293b',
            ink: '#f8fafc',
            accent: '#60a5fa',
            headline: 'Try it now',
            body: 'Export PNG, JPG, GIF, SVG.',
            cta: 'Save deck',
          },
        ],
      },
    }) +
    '\n```';

  const parsed = parseAiSlideDeckPayload(fenced);
  assert.ok(parsed);
  assert.equal(parsed.slideDeck.status, 'storyboard');
  assert.equal(parsed.slideDeck.slides.length, 2);
  // Unsafe javascript: imageDataUrl must be stripped and bgKind downgraded to solid
  assert.equal(parsed.slideDeck.slides[0].imageDataUrl, undefined);
  assert.equal(parsed.slideDeck.slides[0].bgKind, 'solid');
  assert.equal(parsed.slideDeck.slides[0].name, '01-hook');

  const huge = sanitizeSlideDeck({
    title: 'Big',
    format: '1:1',
    slides: Array.from({ length: 30 }, (_, i) => ({ headline: `Slide ${i}` })),
  });
  assert.ok(huge);
  assert.equal(huge.slides.length, MAX_SLIDES_PER_DECK);
});

test('renderSlideToSvg escapes XML, respects dimensions, and gates swipe cue and safe margins', () => {
  const deck = createStarterSlideDeck('swiss-grid', '4:5');
  deck.slides[0].headline = 'A < B & "C"';
  const svg = renderSlideToSvg(deck.slides[0], deck, { showSafeMargins: false });
  assert.ok(svg.includes('width="1080" height="1350"'));
  assert.ok(svg.includes('A &lt; B &amp; &quot;C&quot;'));
  assert.ok(svg.includes('Swipe'));
  assert.equal(svg.includes('stroke-dasharray="10 8"'), false);

  const slide2Svg = renderSlideToSvg(deck.slides[1], deck, { showSafeMargins: true });
  assert.equal(slide2Svg.includes('>Swipe<'), false);
  assert.ok(slide2Svg.includes('stroke-dasharray="10 8"'));

  const thumbDeck = createStarterSlideDeck('night-press', '16:9');
  const thumbSvg = renderSlideToSvg(thumbDeck.slides[0], thumbDeck, { showSafeMargins: true });
  assert.ok(thumbSvg.includes('width="1280" height="720"'));
  assert.ok(thumbSvg.includes('YT Time'));
  assert.equal(thumbSvg.includes('>Swipe<'), false);
});

test('encodeGif89a outputs valid animated GIF89a bytes with Netscape loop and trailer', () => {
  const w = 4;
  const h = 4;
  const frameA = new Uint8ClampedArray(w * h * 4);
  const frameB = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    frameA[i * 4] = 20;
    frameA[i * 4 + 1] = 80;
    frameA[i * 4 + 2] = 220;
    frameA[i * 4 + 3] = 255;
    frameB[i * 4] = 240;
    frameB[i * 4 + 1] = 244;
    frameB[i * 4 + 2] = 248;
    frameB[i * 4 + 3] = 255;
  }

  const gif = encodeGif89a([frameA, frameB], w, h, 120);
  const header = Buffer.from(gif.slice(0, 6)).toString('ascii');
  assert.equal(header, 'GIF89a');
  assert.ok(Buffer.from(gif).includes(Buffer.from('NETSCAPE2.0', 'ascii')));
  assert.equal(gif[gif.length - 1], 0x3b);
  assert.ok(gif.length > 800);
});
