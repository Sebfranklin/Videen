import test from 'node:test';
import assert from 'node:assert/strict';

import { VIDEO_TEMPLATES, getTemplatePreview } from '../templates';

test('every template previews a real first card', () => {
  assert.ok(VIDEO_TEMPLATES.length > 0);

  for (const template of VIDEO_TEMPLATES) {
    const preview = getTemplatePreview(template);
    assert.equal(preview.track.type, 'card');
    assert.ok(preview.track.card);
    assert.ok(preview.track.card?.headline.trim().length > 0);
    assert.ok(preview.track.card?.bg1.startsWith('#'));
    assert.ok(preview.track.card?.bg2.startsWith('#'));
    assert.ok(preview.track.card?.accent.startsWith('#'));
    assert.ok(preview.beats.length > 0);
    assert.ok(preview.duration > 0);
  }
});
