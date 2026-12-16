import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wordsToCaptionItems } from '../whistleStt';
import { extractStreamDelta } from '../aiBridge';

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
