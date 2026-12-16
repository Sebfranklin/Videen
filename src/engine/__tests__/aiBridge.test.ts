import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wordsToCaptionItems } from '../whistleStt';
import { extractStreamDelta } from '../aiBridge';
import { captionsToVtt } from '../exporter';
import { buildProjectZip, parseProjectZip, unzipStore, zipStore } from '../projectZip';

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
