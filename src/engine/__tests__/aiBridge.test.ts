import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audioBufferToPcm16k, wordsToCaptionItems } from '../whistleStt';
import { DEFAULT_SKILLS, buildSystemSkillPrompt, extractStreamDelta } from '../aiBridge';
import { captionsToVtt } from '../exporter';
import { buildProjectZip, parseProjectZip, unzipStore, zipStore } from '../projectZip';
import { cutSilences, findSilenceGaps } from '../silenceCut';
import { measureLoudness, planNormalize } from '../loudness';
import { checkUnsafeFxCode } from '../sandboxFx';

// The stream-delta extractor lives inside aiBridge as a private helper; it is
// exercised end-to-end by the live SSE smoke test. Here we cover the pure
// word-grouping logic that decides caption boundaries.

test('wordsToCaptionItems groups 5 words per line with exact times', () => {
  const words = Array.from({ length: 12 }, (_, i) => ({
    word: ` w${i}`,
    start: i * 0.5,
    end: i * 0.5 + 0.4,
    probability: 0.9,
  }));
  const items = wordsToCaptionItems(words, 5);
  assert.equal(items.length, 3);
  assert.equal(items[0].start, 0);
  assert.equal(items[0].end, 2.4);
  assert.equal(items[0].text, 'w0 w1 w2 w3 w4');
  assert.equal(items[2].text, 'w10 w11');
});

test('wordsToCaptionItems handles empty input', () => {
  assert.deepEqual(wordsToCaptionItems([]), []);
});

test('extractStreamDelta reads OpenAI-style delta content', () => {
  assert.equal(
    extractStreamDelta({ choices: [{ delta: { content: 'Hello' } }] }),
    'Hello'
  );
});

test('extractStreamDelta joins array content parts', () => {
  assert.equal(
    extractStreamDelta({
      choices: [{ delta: { content: [{ text: 'a' }, { text: 'b' }] } }],
    }),
    'ab'
  );
});

test('extractStreamDelta ignores reasoning-only deltas', () => {
  assert.equal(
    extractStreamDelta({ choices: [{ delta: { reasoning_content: 'thinking' } }] }),
    ''
  );
});

test('extractStreamDelta returns empty for junk', () => {
  assert.equal(extractStreamDelta({}), '');
  assert.equal(extractStreamDelta({ choices: [] }), '');
});

test('captionsToVtt builds numbered cues with millisecond times', () => {
  const vtt = captionsToVtt([
    { start: 1.5, end: 3.25, text: ' Hello ' },
    { start: 0, end: 1, text: 'First' },
  ]);
  assert.ok(vtt.startsWith('WEBVTT'));
  assert.ok(vtt.includes('00:00:00.000 --> 00:00:01.000\nFirst'));
  assert.ok(vtt.includes('00:00:01.500 --> 00:00:03.250\nHello'));
});

test('captionsToVtt drops empty and reversed cues', () => {
  assert.equal(captionsToVtt([]), '');
  assert.equal(
    captionsToVtt([
      { start: 2, end: 1, text: 'backwards' },
      { start: 0, end: 1, text: '  ' },
    ]),
    ''
  );
});

test('zipStore/unzipStore round-trip preserves bytes and names', () => {
  const data = new Uint8Array([1, 2, 3, 250, 0, 99]);
  const zip = zipStore([{ name: 'assets/a_1', data }]);
  const back = unzipStore(zip);
  assert.equal(back.length, 1);
  assert.equal(back[0].name, 'assets/a_1');
  assert.deepEqual([...back[0].data], [...data]);
});

test('buildProjectZip/parseProjectZip round-trip a project + asset', async () => {
  const zip = await buildProjectZip(
    { v: 1, meta: { title: 'T' } },
    [
      {
        id: 'a_1',
        meta: { id: 'a_1', type: 'video', name: 'x.mp4', mime: 'video/mp4' },
        blob: new Blob([new Uint8Array([9, 8, 7])], { type: 'video/mp4' }),
      },
    ]
  );
  const parsed = await parseProjectZip(zip);
  assert.equal((parsed.project as { meta: { title: string } }).meta.title, 'T');
  assert.equal(parsed.assets.length, 1);
  assert.equal(parsed.assets[0].id, 'a_1');
  const bytes = new Uint8Array(await parsed.assets[0].blob.arrayBuffer());
  assert.deepEqual([...bytes], [9, 8, 7]);
});

test('findSilenceGaps finds long pauses between words with padding', () => {
  const words = [
    { word: 'a', start: 0, end: 0.5, probability: 1 },
    { word: 'b', start: 0.6, end: 1.0, probability: 1 },
    { word: 'c', start: 2.4, end: 3.0, probability: 1 },
  ];
  const gaps = findSilenceGaps(words);
  assert.equal(gaps.length, 1);
  assert.ok(Math.abs(gaps[0].start - 1.12) < 0.01);
  assert.ok(Math.abs(gaps[0].end - 2.28) < 0.01);
  assert.ok(gaps[0].duration >= 0.6);
});

test('cutSilences drops silent video and ripples captions back', () => {
  const project = {
    v: 1 as const,
    meta: { title: 'T', ratio: '9:16' as const, fps: 30 as const, res: '720p' as const, bg: '#000', fill: true },
    audio: { voice: null, bgm: null },
    tracks: [
      {
        id: 't1', type: 'video' as const, asset: 'a1', label: 'V', duration: 10,
        in: 0, out: 10, speed: 1, vol: 1, fit: 'cover' as const, look: 'none' as const,
        brightness: 0, contrast: 0,
        anim: { ease: 'linear' as const, from: {}, to: {} },
        transition: { type: 'cut' as const, sec: 0 }, fx: [],
      },
    ],
    overlays: [],
    captions: {
      style: { preset: 'classic' as const, font: 'sans', size: 40, y: 0.78, color: '#fff', highlight: '#ff0', bg: '#000', anim: 'pop' as const },
      items: [{ id: 'c1', text: 'late line', start: 5, end: 6 }],
      transcriptWords: [
        { word: 'a', start: 0, end: 0.5, probability: 1 },
        { word: 'b', start: 5, end: 5.5, probability: 1 },
      ],
    },
    customFx: {},
    notes: {},
  };
  const gaps = findSilenceGaps(project.captions.transcriptWords);
  assert.ok(gaps.length >= 1);
  const res = cutSilences(project as never, gaps);
  assert.ok(res.removedSec > 0.5);
  // The late caption must have moved earlier by roughly the removed amount.
  assert.ok(res.project.captions.items[0].start < 5);
  // Total timeline shrank.
  const totalAfter = res.project.tracks.reduce((n, t) => n + (t.type === 'video' ? (t.out || 0) - (t.in || 0) : t.duration || 0), 0);
  assert.ok(totalAfter < 10);
});

function fakeBuffer(samples: number[], channels = 1, sampleRate = 48000): AudioBuffer {
  const chs: Float32Array[] = [];
  for (let c = 0; c < channels; c++) chs.push(Float32Array.from(samples));
  return {
    numberOfChannels: channels,
    sampleRate,
    length: samples.length,
    duration: samples.length / sampleRate,
    getChannelData: (i: number) => chs[i],
    copyFromChannel: () => {},
    copyToChannel: () => {},
  } as unknown as AudioBuffer;
}

test('measureLoudness reads a −20 dB sine near −22 LUFS with sane peak', () => {
  const sr = 48000;
  const samples = Array.from({ length: sr }, (_, i) => 0.1 * Math.sin((2 * Math.PI * 440 * i) / sr));
  const stats = measureLoudness(fakeBuffer(samples));
  assert.ok(stats.integratedLufs > -26 && stats.integratedLufs < -18, `lufs=${stats.integratedLufs}`);
  assert.ok(stats.truePeakDb > -21 && stats.truePeakDb < -17, `peak=${stats.truePeakDb}`);
});

test('planNormalize boosts quiet audio to −14 LUFS', () => {
  const plan = planNormalize({ integratedLufs: -30, truePeakDb: -20, rmsDb: -28 });
  assert.ok(Math.abs(plan.predictedLufs - -14) < 0.15);
  assert.ok(plan.gainDb > 15);
});

test('planNormalize respects the −1 dBTP ceiling', () => {
  const plan = planNormalize({ integratedLufs: -30, truePeakDb: -2, rmsDb: -28 });
  assert.equal(plan.ceilingLimited, true);
  assert.ok(plan.predictedLufs < -14);
});

test('checkUnsafeFxCode blocks global escapes (self/globalThis/constructor)', () => {
  assert.equal(checkUnsafeFxCode("const g=ctx.createLinearGradient(0,0,width,height);ctx.fillStyle=g;"), null);
  assert.equal(checkUnsafeFxCode("self['fe'+'tch']('https://x')"), 'self');
  assert.equal(checkUnsafeFxCode("globalThis.eval('1')"), 'globalThis');
  assert.equal(checkUnsafeFxCode("(function(){}).constructor('return 1')()"), 'constructor');
  assert.equal(checkUnsafeFxCode("ctx['__proto__'].x=1"), '__proto__');
  assert.equal(checkUnsafeFxCode("ctx['fetch']('x')"), 'computed global access');
});

test('wordsToCaptionItems trims surrounding whitespace', () => {
  const items = wordsToCaptionItems(
    [
      { word: '  hello ', start: 1.005, end: 1.4, probability: 1 },
      { word: ' world', start: 1.5, end: 2.001, probability: 1 },
    ],
    5
  );
  assert.equal(items[0].text, 'hello world');
  assert.equal(items[0].start, 1);
  assert.equal(items[0].end, 2);
});

test('extractStreamDelta parses Gemini candidates parts while skipping thoughts', () => {
  assert.equal(
    extractStreamDelta({
      candidates: [
        {
          content: {
            parts: [
              { text: 'internal reasoning', thought: true },
              { text: 'Hello ' },
              { text: 'world' },
            ],
          },
        },
      ],
    }),
    'Hello world'
  );
});

test('DEFAULT_SKILLS and buildSystemSkillPrompt install full Cinetic director skill and references', () => {
  const cinetic = DEFAULT_SKILLS.find((s) => s.id === 'skill_cinetic');
  const cineticRefs = DEFAULT_SKILLS.find((s) => s.id === 'skill_cinetic_refs');
  assert.ok(cinetic);
  assert.ok(cineticRefs);
  assert.equal(cinetic.name, 'cinetic.md');
  assert.equal(cineticRefs.name, 'cinetic-references.md');
  assert.equal(cinetic.enabled, true);
  assert.equal(cineticRefs.enabled, true);
  assert.ok(cinetic.content.length > 20000);
  assert.ok(cineticRefs.content.length > 150000);
  const prompt = buildSystemSkillPrompt(DEFAULT_SKILLS);
  assert.ok(prompt.includes('What great looks like'));
  assert.ok(prompt.includes('The contact-sheet rubric (20 points)'));
  assert.ok(prompt.includes('Worlds: the graphic languages a film can live in'));
  assert.ok(prompt.includes('Film grammar: how a film is built'));
  assert.ok(prompt.includes('Sound design: placing sound on picture'));
  assert.ok(prompt.includes('cinetic.md'));
  assert.ok(prompt.includes('cinetic-references.md'));
});

test('audioBufferToPcm16k downsamples stereo 48kHz buffers to mono 16kHz', () => {
  const sr = 48000;
  const samples = Array.from({ length: sr / 10 }, () => 0.5);
  const pcm = audioBufferToPcm16k(fakeBuffer(samples, 2, sr));
  assert.equal(pcm.length, 1600);
  assert.ok(Math.abs(pcm[0] - 0.5) < 1e-5);
  assert.ok(Math.abs(pcm[pcm.length - 1] - 0.5) < 1e-5);
});
