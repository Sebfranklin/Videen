import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeProject } from '../aiBridge';
import { bundleAssetToMeta, buildProjectZip, parseProjectZip } from '../projectZip';
import { emptyProject } from '../renderer';
import type { AssetMeta, Project } from '../../types/studio';

test('portable ZIP export -> parse -> hydrate -> sanitizeProject preserves media tracks and audio', async () => {
  const project: Project = emptyProject();
  project.meta.title = 'Portable Demo';
  project.tracks = [
    {
      id: 't_vid',
      type: 'video',
      asset: 'a_vid',
      label: 'Clip 1',
      in: 0,
      out: 3.5,
      speed: 1,
      vol: 1,
      fit: 'cover',
      look: 'none',
      brightness: 0,
      contrast: 0,
      anim: { ease: 'easeOut', from: { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 }, to: { scale: 1.08, x: 0, y: 0, rot: 0, opacity: 1 } },
      transition: { type: 'cut', sec: 0 },
      fx: [],
    },
    {
      id: 't_img',
      type: 'image',
      asset: 'a_img',
      label: 'Slide 2',
      duration: 2.5,
      fit: 'contain',
      look: 'cinema',
      brightness: 0,
      contrast: 0,
      anim: { ease: 'easeOut', from: { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 }, to: { scale: 1.1, x: 0, y: 0, rot: 0, opacity: 1 } },
      transition: { type: 'fade', sec: 0.25 },
      fx: [],
    },
  ];
  project.audio.voice = {
    asset: 'a_aud',
    vol: 1,
    offset: 0,
    fade: 0.1,
    fadeIn: 0.1,
    fadeOut: 0.2,
    in: 0,
    out: 4.0,
    speed: 1,
    muted: false,
  };
  project.captions.items = [{ id: 'c1', text: 'Kept caption', start: 0, end: 2.5 }];
  project.overlays = [
    {
      id: 'o1',
      kind: 'headline',
      text: 'Kept Overlay',
      x: 0.5,
      y: 0.16,
      start: 0,
      end: 3,
      size: 48,
      color: '#FFFFFF',
      bg: '#0F172A',
      anim: 'springLand',
    },
  ];

  const sourceAssets = [
    {
      id: 'a_vid',
      meta: { id: 'a_vid', type: 'video', name: 'clip.mp4', mime: 'video/mp4', width: 720, height: 1280, duration: 5, hasAudio: true },
      blob: new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'video/mp4' }),
    },
    {
      id: 'a_img',
      meta: { id: 'a_img', type: 'image', name: 'slide.png', mime: 'image/png', width: 1080, height: 1080, duration: 2.8, hasAudio: false },
      blob: new Blob([new Uint8Array([5, 6, 7, 8])], { type: 'image/png' }),
    },
    {
      id: 'a_aud',
      meta: { id: 'a_aud', type: 'audio', name: 'voice.wav', mime: 'audio/wav', width: 0, height: 0, duration: 4.5, hasAudio: true },
      blob: new Blob([new Uint8Array([9, 10, 11])], { type: 'audio/wav' }),
    },
  ];

  const zipBytes = await buildProjectZip(project, sourceAssets);
  const bundle = await parseProjectZip(zipBytes);

  const hydratedMap = new Map<string, AssetMeta>();
  for (const entry of bundle.assets) {
    const meta = bundleAssetToMeta(entry);
    hydratedMap.set(meta.id, meta);
  }

  const sanitized = sanitizeProject(bundle.project as Project, hydratedMap);
  assert.equal(sanitized.project.meta.title, 'Portable Demo');
  assert.equal(sanitized.project.tracks.length, 2);
  assert.equal(sanitized.project.tracks[0].asset, 'a_vid');
  assert.equal(sanitized.project.tracks[1].asset, 'a_img');
  assert.equal(sanitized.project.audio.voice?.asset, 'a_aud');
  assert.equal(sanitized.project.captions.items.length, 1);
  assert.equal(sanitized.project.overlays.length, 1);
});
