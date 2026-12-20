import assert from 'node:assert/strict';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createVideenMcpServer } from '../../mcp/videenMcp';
import { isValidBundleAssetId, parseProjectZip, unzipStore, zipStore } from '../projectZip';

async function withMcpClient<T>(fn: (client: Client) => Promise<T>): Promise<T> {
  const server = createVideenMcpServer();
  const client = new Client({ name: 'videen-test-client', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    return await fn(client);
  } finally {
    await client.close();
    await server.close();
  }
}

function parseJsonToolResult<T = Record<string, unknown>>(res: Awaited<ReturnType<Client['callTool']>>): T {
  assert.ok(!res.isError, `Expected tool success, got error: ${JSON.stringify(res.content)}`);
  const content = res.content as Array<{ type: string; text?: string }>;
  const textBlock = content.find((c) => c.type === 'text');
  assert.ok(textBlock?.text, 'Expected text content in MCP tool result');
  return JSON.parse(textBlock.text) as T;
}

test('Videen MCP exposes expected tools and resources', async () => {
  await withMcpClient(async (client) => {
    const tools = await client.listTools();
    const names = tools.tools.map((t) => t.name).sort();
    assert.deepEqual(names, [
      'adapt_aspect_ratio',
      'apply_edit_ops',
      'build_project_zip',
      'create_project',
      'cut_silences',
      'export_captions_vtt',
      'inspect_project',
      'list_templates',
      'parse_project_zip',
      'plan_audio_normalize',
      'set_captions',
    ]);

    const resources = await client.listResources();
    const uris = resources.resources.map((r) => r.uri).sort();
    assert.deepEqual(uris, ['videen://skill/cinetic', 'videen://templates']);

    const skillRes = await client.readResource({ uri: 'videen://skill/cinetic' });
    const first = skillRes.contents[0] as { text?: string };
    assert.ok(first.text && first.text.includes('Videen'));
  });
});

test('Videen MCP templates, create_project, apply_edit_ops, adapt_aspect_ratio, inspect_project', async () => {
  await withMcpClient(async (client) => {
    const tplRes = parseJsonToolResult<{ templates: Array<{ id: string; duration: number }> }>(
      await client.callTool({ name: 'list_templates', arguments: {} })
    );
    assert.ok(tplRes.templates.length >= 4);
    assert.ok(tplRes.templates.some((t) => t.id === 'promo'));

    const created = parseJsonToolResult<{
      project: { meta: { title: string; ratio: string }; tracks: Array<{ id: string }> };
      timeline: { totalDuration: number; width: number; height: number };
    }>(
      await client.callTool({
        name: 'create_project',
        arguments: { templateId: 'promo', title: 'MCP Demo', ratio: '9:16', res: '1080p', fps: 30 },
      })
    );
    assert.equal(created.project.meta.title, 'MCP Demo');
    assert.equal(created.project.meta.ratio, '9:16');
    assert.ok(created.timeline.totalDuration > 5);

    const edited = parseJsonToolResult<{ project: { meta: { title: string } }; summary: string }>(
      await client.callTool({
        name: 'apply_edit_ops',
        arguments: {
          project: created.project,
          ops: {
            summary: 'Retitle promo',
            ops: [{ op: 'patch_meta', patch: { title: 'Updated via MCP' } }],
          },
        },
      })
    );
    assert.equal(edited.project.meta.title, 'Updated via MCP');
    assert.equal(edited.summary, 'Retitle promo');

    const adapted = parseJsonToolResult<{
      project: { meta: { ratio: string } };
      timeline: { width: number; height: number };
    }>(
      await client.callTool({
        name: 'adapt_aspect_ratio',
        arguments: { project: edited.project, targetRatio: '16:9', smartFit: true },
      })
    );
    assert.equal(adapted.project.meta.ratio, '16:9');
    assert.equal(adapted.timeline.width, 1280);
    assert.equal(adapted.timeline.height, 720);

    const inspected = parseJsonToolResult<{
      fixed: number;
      layout: { cleanSpots: string[] };
      brief: string;
    }>(
      await client.callTool({
        name: 'inspect_project',
        arguments: { project: adapted.project, includeSkill: false },
      })
    );
    assert.ok(Array.isArray(inspected.layout.cleanSpots));
    assert.ok(inspected.brief.includes('Updated via MCP'));

    const unknownTpl = await client.callTool({
      name: 'create_project',
      arguments: { templateId: 'does-not-exist' },
    });
    assert.equal(unknownTpl.isError, true);
  });
});

test('Videen MCP captions, VTT export, silence cut, and loudness plan', async () => {
  await withMcpClient(async (client) => {
    const created = parseJsonToolResult<{ project: Record<string, unknown> }>(
      await client.callTool({ name: 'create_project', arguments: { templateId: 'captions' } })
    );

    const withCaptions = parseJsonToolResult<{
      captionCount: number;
      vtt: string;
      project: Record<string, unknown>;
    }>(
      await client.callTool({
        name: 'set_captions',
        arguments: {
          project: created.project,
          words: [
            { word: 'Hello', start: 0.0, end: 0.4 },
            { word: 'world', start: 0.45, end: 0.9 },
            { word: 'again', start: 2.2, end: 2.7 },
          ],
          maxWordsPerLine: 2,
          style: { preset: 'karaoke' },
        },
      })
    );
    assert.equal(withCaptions.captionCount, 2);
    assert.ok(withCaptions.vtt.startsWith('WEBVTT'));
    assert.ok(withCaptions.vtt.includes('Hello world'));

    const vttOut = parseJsonToolResult<{ cueCount: number; vtt: string }>(
      await client.callTool({
        name: 'export_captions_vtt',
        arguments: { project: withCaptions.project },
      })
    );
    assert.equal(vttOut.cueCount, 2);
    assert.ok(vttOut.vtt.includes('00:00:00.000 --> 00:00:00.900'));

    const cutRes = parseJsonToolResult<{ gapsRemoved: number; removedSec: number }>(
      await client.callTool({
        name: 'cut_silences',
        arguments: {
          project: withCaptions.project,
          words: [
            { word: 'Hello', start: 0.0, end: 0.4 },
            { word: 'world', start: 0.45, end: 0.9 },
            { word: 'again', start: 2.2, end: 2.7 },
          ],
          minGapSec: 0.5,
          keepPadSec: 0.1,
        },
      })
    );
    assert.equal(cutRes.gapsRemoved, 1);
    assert.ok(cutRes.removedSec >= 1.0);

    const norm = parseJsonToolResult<{ gainDb: number; ceilingLimited: boolean; predictedLufs: number }>(
      await client.callTool({
        name: 'plan_audio_normalize',
        arguments: { integratedLufs: -20, truePeakDb: -10, rmsDb: -18, targetLufs: -14 },
      })
    );
    assert.equal(norm.gainDb, 6);
    assert.equal(norm.ceilingLimited, false);
    assert.equal(norm.predictedLufs, -14);

    const limited = parseJsonToolResult<{ gainDb: number; ceilingLimited: boolean }>(
      await client.callTool({
        name: 'plan_audio_normalize',
        arguments: { integratedLufs: -20, truePeakDb: -2, rmsDb: -18, targetLufs: -14 },
      })
    );
    assert.equal(limited.gainDb, 1);
    assert.equal(limited.ceilingLimited, true);
  });
});

test('Videen MCP ZIP bundle round-trip and security checks', async () => {
  assert.equal(isValidBundleAssetId('clip_1.mp4'), true);
  assert.equal(isValidBundleAssetId('../evil.png'), false);
  assert.equal(isValidBundleAssetId('a/b.png'), false);
  assert.equal(isValidBundleAssetId('__proto__'), false);

  await assert.rejects(
    async () => {
      const badZip = zipStore([
        { name: 'project.json', data: new TextEncoder().encode('{}') },
        { name: 'assets/../escape.txt', data: new TextEncoder().encode('nope') },
      ]);
      await parseProjectZip(badZip);
    },
    /Invalid asset ID/
  );

  // Truncated ZIP body guard
  const valid = zipStore([{ name: 'project.json', data: new TextEncoder().encode('{"v":1}') }]);
  assert.throws(() => unzipStore(valid.slice(0, 30 + 'project.json'.length + 2)), /Truncated ZIP/);

  await withMcpClient(async (client) => {
    const created = parseJsonToolResult<{ project: Record<string, unknown> }>(
      await client.callTool({ name: 'create_project', arguments: { title: 'Zip Test' } })
    );
    const payloadBytes = Buffer.from('tiny-binary-fixture').toString('base64');

    const built = parseJsonToolResult<{ assetCount: number; zipBase64: string; byteLength: number }>(
      await client.callTool({
        name: 'build_project_zip',
        arguments: {
          project: created.project,
          assets: [
            {
              id: 'sample_1.bin',
              mime: 'application/octet-stream',
              meta: { name: 'sample_1.bin', type: 'image', width: 100, height: 100 },
              dataBase64: payloadBytes,
            },
          ],
        },
      })
    );
    assert.equal(built.assetCount, 1);
    assert.ok(built.byteLength > 20);

    const parsed = parseJsonToolResult<{
      project: { meta: { title: string } };
      assets: Array<{ id: string; dataBase64?: string; byteLength: number }>;
    }>(
      await client.callTool({
        name: 'parse_project_zip',
        arguments: { zipBase64: built.zipBase64, includeAssetBytes: true },
      })
    );
    assert.equal(parsed.project.meta.title, 'Zip Test');
    assert.equal(parsed.assets.length, 1);
    assert.equal(parsed.assets[0].id, 'sample_1.bin');
    assert.equal(parsed.assets[0].dataBase64, payloadBytes);

    const badAsset = await client.callTool({
      name: 'build_project_zip',
      arguments: {
        project: created.project,
        assets: [{ id: '../escape.bin', meta: {}, dataBase64: payloadBytes }],
      },
    });
    assert.equal(badAsset.isError, true);

    const dupAsset = await client.callTool({
      name: 'build_project_zip',
      arguments: {
        project: created.project,
        assets: [
          { id: 'dup.bin', meta: {}, dataBase64: payloadBytes },
          { id: 'dup.bin', meta: {}, dataBase64: payloadBytes },
        ],
      },
    });
    assert.equal(dupAsset.isError, true);
  });

  // Duplicate ZIP entry guard
  assert.throws(
    () =>
      unzipStore(
        zipStore([
          { name: 'project.json', data: new TextEncoder().encode('{}') },
          { name: 'project.json', data: new TextEncoder().encode('{}') },
        ])
      ),
    /Duplicate ZIP entry/
  );

  // Non-object project.json and .meta.json guards
  await assert.rejects(
    () => parseProjectZip(zipStore([{ name: 'project.json', data: new TextEncoder().encode('[]') }])),
    /must be an object/
  );
  await assert.rejects(
    () =>
      parseProjectZip(
        zipStore([
          { name: 'project.json', data: new TextEncoder().encode('{}') },
          { name: 'assets/clip1.meta.json', data: new TextEncoder().encode('null') },
        ])
      ),
    /Invalid asset metadata/
  );
});

test('Videen MCP regression guards: caption enums, word sorting, and media track preservation', async () => {
  await withMcpClient(async (client) => {
    const created = parseJsonToolResult<{ project: Record<string, unknown> }>(
      await client.callTool({ name: 'create_project', arguments: { templateId: 'captions' } })
    );

    // Valid Videen CaptionPreset / CaptionAnim values work, and out-of-order words are sorted.
    const styled = parseJsonToolResult<{
      vtt: string;
      project: { captions: { style: { preset: string; anim: string }; items: Array<{ text: string }> } };
    }>(
      await client.callTool({
        name: 'set_captions',
        arguments: {
          project: created.project,
          words: [
            { word: 'second', start: 1.0, end: 1.5 },
            { word: 'first', start: 0.1, end: 0.5 },
          ],
          maxWordsPerLine: 2,
          style: { preset: 'outline', anim: 'slideUp' },
        },
      })
    );
    assert.equal(styled.project.captions.style.preset, 'outline');
    assert.equal(styled.project.captions.style.anim, 'slideUp');
    assert.equal(styled.project.captions.items[0].text, 'first second');
    assert.ok(styled.vtt.includes('00:00:00.100 --> 00:00:01.500'));

    // Invalid legacy enum values must be rejected.
    const badStyle = await client.callTool({
      name: 'set_captions',
      arguments: {
        project: created.project,
        text: 'hello',
        style: { preset: 'bold', anim: 'slide' },
      },
    });
    assert.equal(badStyle.isError, true);

    // Omitting `assets` preserves video tracks (and reports inferredAssetIds).
    const projectWithVideo = {
      ...created.project,
      tracks: [
        {
          id: 'vid_1',
          type: 'video',
          asset: 'clip_abc',
          label: 'Intro Clip',
          in: 0,
          out: 4,
          speed: 1,
          vol: 1,
          fit: 'cover',
          look: 'none',
          brightness: 0,
          contrast: 0,
          anim: {
            ease: 'easeOut',
            from: { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 },
            to: { scale: 1.05, x: 0, y: 0, rot: 0, opacity: 1 },
          },
          transition: { type: 'cut', sec: 0 },
          fx: [],
        },
      ],
    };

    const inspectedKeep = parseJsonToolResult<{
      inferredAssetIds: string[];
      timeline: { trackCount: number };
    }>(await client.callTool({ name: 'inspect_project', arguments: { project: projectWithVideo } }));
    assert.equal(inspectedKeep.timeline.trackCount, 1);
    assert.deepEqual(inspectedKeep.inferredAssetIds, ['clip_abc']);

    // Explicitly passing `assets: []` strictly prunes orphaned video tracks.
    const inspectedPrune = parseJsonToolResult<{
      inferredAssetIds: string[];
      timeline: { trackCount: number };
    }>(
      await client.callTool({
        name: 'inspect_project',
        arguments: { project: projectWithVideo, assets: [] },
      })
    );
    assert.equal(inspectedPrune.timeline.trackCount, 0);
    assert.deepEqual(inspectedPrune.inferredAssetIds, []);
  });
});
