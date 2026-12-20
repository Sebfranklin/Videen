import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  FULL_SKILL,
  adaptProjectToRatio,
  analyzeProjectLayout,
  applyAiOps,
  buildCompactBrief,
  parseCaptionText,
  sanitizeProject,
} from '../engine/aiBridge';
import { planNormalize } from '../engine/loudness';
import {
  buildProjectZip,
  bundleAssetToMeta,
  isValidBundleAssetId,
  parseProjectZip,
} from '../engine/projectZip';
import { RATIOS, computeTimeline, emptyProject } from '../engine/renderer';
import { cutSilences, findSilenceGaps } from '../engine/silenceCut';
import { VIDEO_TEMPLATES, getTemplatePreview, templateById } from '../engine/templates';
import { captionsToVtt } from '../engine/vtt';
import { wordsToCaptionItems } from '../engine/whistleStt';
import type {
  AspectRatio,
  AssetMeta,
  CaptionStyle,
  CustomAnimDef,
  CustomFxDef,
  CustomTransDef,
  Project,
  TranscriptWordItem,
} from '../types/studio';

export const MCP_SERVER_NAME = 'videen';
export const MCP_SERVER_VERSION = '1.0.0';

const MAX_ZIP_ASSET_BYTES = 4 * 1024 * 1024;
const MAX_ZIP_BUNDLE_BYTES = Math.floor(4.5 * 1024 * 1024);
const MAX_ZIP_BASE64_CHARS = Math.ceil((MAX_ZIP_BUNDLE_BYTES * 4) / 3) + 64;
const MAX_OPS_STRING_CHARS = 512 * 1024;
const RESERVED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const RatioSchema = z.enum(['9:16', '4:5', '1:1', '16:9', '5:4']);
const ResSchema = z.enum(['720p', '1080p']);
const FpsSchema = z.union([z.literal(24), z.literal(30)]);
const HexColorSchema = z.string().regex(/^#[0-9a-fA-F]{3,8}$/);
const JsonObjectSchema = z.record(z.string(), z.unknown());

const AssetMetaInputSchema = z.object({
  id: z.string().min(1).max(128).refine(isValidBundleAssetId, 'Invalid asset ID'),
  type: z.enum(['image', 'video', 'audio']).default('video'),
  name: z.string().min(1).max(200).optional(),
  mime: z.string().min(1).max(120).optional(),
  width: z.number().finite().min(0).max(16384).default(0),
  height: z.number().finite().min(0).max(16384).default(0),
  duration: z.number().finite().min(0).max(86400).default(0),
  hasAudio: z.boolean().optional(),
});

const TranscriptWordSchema = z.object({
  word: z.string().min(1).max(120),
  start: z.number().finite().min(0).max(86400),
  end: z.number().finite().min(0).max(86400),
  probability: z.number().finite().min(0).max(1).default(1),
});

const CaptionItemSchema = z.object({
  id: z.string().min(1).max(64).optional(),
  text: z.string().min(1).max(400),
  start: z.number().finite().min(0).max(86400),
  end: z.number().finite().min(0).max(86400),
});

const CaptionStylePatchSchema = z.object({
  preset: z.enum(['classic', 'karaoke', 'outline', 'minimal', 'breaking']).optional(),
  font: z.string().min(1).max(160).optional(),
  size: z.number().finite().min(16).max(96).optional(),
  y: z.number().finite().min(0.05).max(0.95).optional(),
  color: HexColorSchema.optional(),
  highlight: HexColorSchema.optional(),
  bg: z.string().min(1).max(80).optional(),
  anim: z.enum(['pop', 'fade', 'slideUp', 'none']).optional(),
});

const ZipAssetInputSchema = z.object({
  id: z.string().min(1).max(128).refine(isValidBundleAssetId, 'Invalid asset ID'),
  meta: JsonObjectSchema.default({}),
  dataBase64: z.string().max(MAX_ZIP_BASE64_CHARS),
  mime: z.string().min(1).max(120).optional(),
});

function buildAssetMetaMap(
  rawAssets?: Array<z.infer<typeof AssetMetaInputSchema>>,
  project?: Project
): { assetMap: Map<string, AssetMeta>; inferredAssetIds: string[] } {
  const map = new Map<string, AssetMeta>();
  const inferredAssetIds: string[] = [];

  if (rawAssets) {
    for (const a of rawAssets) {
      if (RESERVED_KEYS.has(a.id)) continue;
      const dummyBlob = new Blob([], { type: a.mime || 'application/octet-stream' });
      map.set(a.id, {
        id: a.id,
        type: a.type,
        name: a.name || a.id,
        mime: a.mime || (a.type === 'image' ? 'image/png' : a.type === 'audio' ? 'audio/mpeg' : 'video/mp4'),
        blob: dummyBlob,
        width: a.width,
        height: a.height,
        duration: a.duration,
        thumbUrl: '',
        hasAudio: Boolean(a.hasAudio ?? a.type === 'audio'),
      });
    }
    return { assetMap: map, inferredAssetIds };
  }

  // When callers omit `assets`, preserve referenced media track & audio IDs
  // instead of letting sanitizeProject silently drop them.
  if (project && typeof project === 'object') {
    const addInferred = (id: unknown, type: AssetMeta['type']) => {
      if (typeof id !== 'string' || !id || RESERVED_KEYS.has(id) || map.has(id)) return;
      inferredAssetIds.push(id);
      map.set(id, {
        id,
        type,
        name: id,
        mime: type === 'image' ? 'image/png' : type === 'audio' ? 'audio/mpeg' : 'video/mp4',
        blob: new Blob([], { type: 'application/octet-stream' }),
        width: 0,
        height: 0,
        duration: 0,
        thumbUrl: '',
        hasAudio: type === 'audio',
      });
    };
    if (Array.isArray(project.tracks)) {
      for (const tr of project.tracks) {
        if (!tr || typeof tr !== 'object' || tr.type === 'card') continue;
        addInferred(tr.asset, tr.type === 'image' ? 'image' : 'video');
      }
    }
    if (project.audio?.voice?.asset) addInferred(project.audio.voice.asset, 'audio');
    if (project.audio?.bgm?.asset) addInferred(project.audio.bgm.asset, 'audio');
  }

  return { assetMap: map, inferredAssetIds };
}

function asProject(raw: unknown): Project {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Project must be a JSON object.');
  }
  return raw as Project;
}

function decodeBase64Strict(raw: string, maxBytes: number, label: string): Uint8Array {
  const cleaned = raw.replace(/\s+/g, '');
  if (cleaned.length > Math.ceil((maxBytes * 4) / 3) + 16) {
    throw new Error(`${label} exceeds maximum allowed size (${maxBytes} bytes).`);
  }
  if (cleaned.length > 0 && !/^[A-Za-z0-9+/]+={0,2}$/.test(cleaned)) {
    throw new Error(`${label} is not valid base64.`);
  }
  const buf = Buffer.from(cleaned, 'base64');
  if (buf.byteLength > maxBytes) {
    throw new Error(`${label} exceeds maximum allowed size (${maxBytes} bytes).`);
  }
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

function jsonResult(payload: Record<string, unknown>) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(payload, null, 2) }],
  };
}

function errorResult(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: message }],
  };
}

function listTemplatesPayload() {
  return VIDEO_TEMPLATES.map((tpl) => {
    const preview = getTemplatePreview(tpl);
    return {
      id: tpl.id,
      name: tpl.name,
      blurb: tpl.blurb,
      category: tpl.category,
      duration: Number(preview.duration.toFixed(2)),
      beats: preview.beats,
    };
  });
}

function summarizeTimeline(project: Project) {
  const { spans, total } = computeTimeline(project);
  const [width, height] = RATIOS[project.meta.ratio] || [720, 1280];
  return {
    width,
    height,
    totalDuration: Number(total.toFixed(3)),
    trackCount: project.tracks.length,
    overlayCount: project.overlays.length,
    captionCount: project.captions.items.length,
    spans: spans.map((sp) => ({
      index: sp.index,
      id: sp.track.id,
      type: sp.track.type,
      label: sp.track.label,
      asset: sp.track.asset || null,
      start: Number(sp.start.toFixed(3)),
      end: Number(sp.end.toFixed(3)),
      duration: Number(sp.dur.toFixed(3)),
    })),
  };
}

export function createVideenMcpServer(): McpServer {
  const server = new McpServer(
    {
      name: MCP_SERVER_NAME,
      version: MCP_SERVER_VERSION,
    },
    {
      maxToolInputElements: 50000,
    }
  );

  // Read-only resources for MCP clients to inspect templates and the Videen op guide.
  server.registerResource(
    'templates',
    'videen://templates',
    {
      title: 'Videen Starter Templates',
      description: 'Available starter project templates with beat summaries and durations.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(listTemplatesPayload(), null, 2),
        },
      ],
    })
  );

  server.registerResource(
    'cinetic-skill',
    'videen://skill/cinetic',
    {
      title: 'Videen Editing Op Guide',
      description: 'Creative direction and JSON op schema for modifying Videen projects via apply_edit_ops.',
      mimeType: 'text/markdown',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'text/markdown',
          text: FULL_SKILL,
        },
      ],
    })
  );

  server.registerTool(
    'list_templates',
    {
      title: 'List Videen Templates',
      description: 'List starter Videen project templates with beat previews and total durations.',
      annotations: { readOnlyHint: true },
    },
    async () => jsonResult({ templates: listTemplatesPayload() })
  );

  server.registerTool(
    'create_project',
    {
      title: 'Create Project',
      description: 'Create a blank Videen project JSON or start from a template ID, with optional metadata overrides.',
      inputSchema: {
        templateId: z.string().min(1).max(64).optional(),
        title: z.string().min(1).max(160).optional(),
        ratio: RatioSchema.optional(),
        res: ResSchema.optional(),
        fps: FpsSchema.optional(),
        bg: HexColorSchema.optional(),
        fill: z.boolean().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        let project: Project;
        if (args.templateId) {
          const tpl = templateById(args.templateId);
          if (!tpl) {
            throw new Error(
              `Unknown templateId "${args.templateId}". Available: ${VIDEO_TEMPLATES.map((t) => t.id).join(', ')}`
            );
          }
          project = tpl.build();
        } else {
          project = emptyProject();
        }
        if (args.title !== undefined) project.meta.title = args.title.trim();
        if (args.ratio !== undefined) project.meta.ratio = args.ratio as AspectRatio;
        if (args.res !== undefined) project.meta.res = args.res;
        if (args.fps !== undefined) project.meta.fps = args.fps;
        if (args.bg !== undefined) project.meta.bg = args.bg;
        if (args.fill !== undefined) project.meta.fill = args.fill;

        const { project: clean, fixed } = sanitizeProject(project, new Map());
        return jsonResult({
          project: clean,
          fixed,
          timeline: summarizeTimeline(clean),
        });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    'inspect_project',
    {
      title: 'Inspect Project',
      description:
        'Sanitize a Videen project JSON, compute timeline spans and duration, run layout/overlap checks, and build a compact AI brief.',
      inputSchema: {
        project: JsonObjectSchema,
        assets: z.array(AssetMetaInputSchema).max(200).optional(),
        includeSkill: z.boolean().default(false),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        const proj = asProject(args.project);
        const { assetMap, inferredAssetIds } = buildAssetMetaMap(args.assets, proj);
        const { project: clean, fixed } = sanitizeProject(proj, assetMap);
        const layout = analyzeProjectLayout(clean);
        const brief = buildCompactBrief(clean, assetMap, { includeSkill: args.includeSkill });
        return jsonResult({
          fixed,
          inferredAssetIds,
          timeline: summarizeTimeline(clean),
          layout,
          brief,
          sanitizedProject: clean,
        });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    'apply_edit_ops',
    {
      title: 'Apply Edit Ops',
      description:
        'Validate and apply Videen structured edit ops (patch_meta, add_track, update_track, add_overlay, set_captions, etc.) to a project JSON.',
      inputSchema: {
        project: JsonObjectSchema,
        ops: z.union([z.string().min(2).max(MAX_OPS_STRING_CHARS), JsonObjectSchema]),
        assets: z.array(AssetMetaInputSchema).max(200).optional(),
        fxVault: JsonObjectSchema.optional(),
        animVault: JsonObjectSchema.optional(),
        transVault: JsonObjectSchema.optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        const rawOps = typeof args.ops === 'string' ? args.ops : JSON.stringify(args.ops);
        if (rawOps.length > MAX_OPS_STRING_CHARS) {
          throw new Error(`ops payload exceeds ${MAX_OPS_STRING_CHARS} characters.`);
        }
        const proj = asProject(args.project);
        const { assetMap, inferredAssetIds } = buildAssetMetaMap(args.assets, proj);
        const result = applyAiOps(
          rawOps,
          proj,
          assetMap,
          (args.fxVault || {}) as Record<string, CustomFxDef>,
          (args.animVault || {}) as Record<string, CustomAnimDef>,
          (args.transVault || {}) as Record<string, CustomTransDef>
        );
        return jsonResult({
          summary: result.summary,
          tags: result.tags,
          fixed: result.fixed,
          inferredAssetIds,
          focusSpan: result.focusSpan,
          timeline: summarizeTimeline(result.project),
          project: result.project,
          nextVault: result.nextVault,
          nextAnimVault: result.nextAnimVault,
          nextTransVault: result.nextTransVault,
        });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    'adapt_aspect_ratio',
    {
      title: 'Adapt Aspect Ratio',
      description:
        'Reflow a Videen project (motion offsets, overlays, captions, and optional smartFit) to 9:16, 1:1, 16:9, or 5:4.',
      inputSchema: {
        project: JsonObjectSchema,
        targetRatio: RatioSchema,
        smartFit: z.boolean().default(true),
        assets: z.array(AssetMetaInputSchema).max(200).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        const current = asProject(args.project);
        const { assetMap } = buildAssetMetaMap(args.assets, current);
        const adapted = adaptProjectToRatio(current, args.targetRatio as AspectRatio, assetMap, {
          fromRatio: current.meta?.ratio,
          smartFit: args.smartFit,
        });
        return jsonResult({
          timeline: summarizeTimeline(adapted),
          project: adapted,
        });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    'set_captions',
    {
      title: 'Set Captions',
      description:
        'Parse plain script text, timestamped lines (MM:SS | text), SRT/VTT, or timed word tokens into project captions and return WebVTT output.',
      inputSchema: {
        project: JsonObjectSchema,
        text: z.string().max(120000).optional(),
        words: z.array(TranscriptWordSchema).max(10000).optional(),
        maxWordsPerLine: z.number().int().min(1).max(16).default(5),
        style: CaptionStylePatchSchema.optional(),
        totalDuration: z.number().finite().min(0).max(86400).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        if (!args.text && !args.words?.length) {
          throw new Error('Provide either "text" or a non-empty "words" array.');
        }
        const next = structuredClone(asProject(args.project));
        if (!next.captions) {
          next.captions = emptyProject().captions;
        }
        const inferredDuration = args.totalDuration ?? computeTimeline(next).total;
        if (args.words?.length) {
          const validWords: TranscriptWordItem[] = args.words
            .filter((w) => w.end > w.start)
            .sort((a, b) => a.start - b.start || a.end - b.end);
          if (!validWords.length) {
            throw new Error('No valid timed words (each word must have end > start).');
          }
          next.captions.transcriptWords = validWords;
          next.captions.items = wordsToCaptionItems(validWords, args.maxWordsPerLine);
        } else if (args.text !== undefined) {
          next.captions.items = parseCaptionText(args.text, inferredDuration);
        }
        if (args.style) {
          next.captions.style = {
            ...next.captions.style,
            ...(args.style as Partial<CaptionStyle>),
          };
        }
        const vtt = captionsToVtt(next.captions.items);
        return jsonResult({
          captionCount: next.captions.items.length,
          vtt,
          project: next,
        });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    'export_captions_vtt',
    {
      title: 'Export Captions VTT',
      description: 'Generate a WebVTT subtitle file string from a project or caption item array.',
      inputSchema: {
        project: JsonObjectSchema.optional(),
        items: z.array(CaptionItemSchema).max(5000).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        const items = args.items ?? asProject(args.project).captions?.items ?? [];
        const vtt = captionsToVtt(items);
        return jsonResult({
          cueCount: items.filter((c) => c && c.text?.trim() && c.end > c.start).length,
          vtt,
        });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    'cut_silences',
    {
      title: 'Cut Silences',
      description:
        'Detect silent gaps from word-level transcript timings, split/remove silent media segments, and ripple captions/overlays back.',
      inputSchema: {
        project: JsonObjectSchema,
        words: z.array(TranscriptWordSchema).max(10000),
        minGapSec: z.number().finite().min(0.1).max(30).default(0.6),
        keepPadSec: z.number().finite().min(0).max(5).default(0.12),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        const gaps = findSilenceGaps(args.words, {
          minGapSec: args.minGapSec,
          keepPadSec: args.keepPadSec,
        });
        const result = cutSilences(asProject(args.project), gaps);
        return jsonResult({
          gaps,
          gapsRemoved: result.gapsRemoved,
          removedSec: result.removedSec,
          timeline: summarizeTimeline(result.project),
          project: result.project,
        });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    'plan_audio_normalize',
    {
      title: 'Plan Audio Normalize',
      description:
        'Calculate gain (dB and linear multiplier) to normalize measured audio loudness to a target LUFS while capping true peak at -1 dBTP.',
      inputSchema: {
        integratedLufs: z.number().finite().min(-120).max(24),
        truePeakDb: z.number().finite().min(-120).max(24),
        rmsDb: z.number().finite().min(-120).max(24).default(-20),
        targetLufs: z.number().finite().min(-36).max(-6).default(-14),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        const plan = planNormalize(
          {
            integratedLufs: args.integratedLufs,
            truePeakDb: args.truePeakDb,
            rmsDb: args.rmsDb,
          },
          args.targetLufs
        );
        return jsonResult({
          targetLufs: args.targetLufs,
          ...plan,
        });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    'build_project_zip',
    {
      title: 'Build Project ZIP',
      description:
        'Package a Videen project JSON and optional base64 assets into a portable STORE-method .zip bundle encoded as base64.',
      inputSchema: {
        project: JsonObjectSchema,
        assets: z.array(ZipAssetInputSchema).max(64).default([]),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        let totalAssetBytes = 0;
        const seenIds = new Set<string>();
        const bundleAssets = args.assets.map((a) => {
          if (seenIds.has(a.id)) {
            throw new Error(`Duplicate asset ID "${a.id}".`);
          }
          seenIds.add(a.id);
          const bytes = decodeBase64Strict(a.dataBase64, MAX_ZIP_ASSET_BYTES, `Asset "${a.id}"`);
          totalAssetBytes += bytes.byteLength;
          if (totalAssetBytes > MAX_ZIP_ASSET_BYTES) {
            throw new Error(`Combined asset payload exceeds ${MAX_ZIP_ASSET_BYTES} bytes.`);
          }
          const mime = a.mime || (typeof a.meta.mime === 'string' ? a.meta.mime : 'application/octet-stream');
          const ab = new Uint8Array(bytes).buffer as ArrayBuffer;
          return {
            id: a.id,
            meta: { ...a.meta, mime },
            blob: new Blob([ab], { type: mime }),
          };
        });
        const zipBytes = await buildProjectZip(asProject(args.project), bundleAssets);
        if (zipBytes.byteLength > MAX_ZIP_BUNDLE_BYTES) {
          throw new Error(`Assembled ZIP bundle exceeds ${MAX_ZIP_BUNDLE_BYTES} bytes.`);
        }
        return jsonResult({
          byteLength: zipBytes.byteLength,
          assetCount: bundleAssets.length,
          zipBase64: Buffer.from(zipBytes).toString('base64'),
        });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    'parse_project_zip',
    {
      title: 'Parse Project ZIP',
      description:
        'Parse and validate a base64-encoded Videen .zip bundle, returning its sanitized project JSON and asset metadata.',
      inputSchema: {
        zipBase64: z.string().min(1).max(MAX_ZIP_BASE64_CHARS),
        includeAssetBytes: z.boolean().default(false),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        const zipBytes = decodeBase64Strict(args.zipBase64, MAX_ZIP_BUNDLE_BYTES, 'ZIP bundle');
        const bundle = await parseProjectZip(zipBytes);
        const assetMap = new Map<string, AssetMeta>();
        const assetsOut: Array<Record<string, unknown>> = [];
        for (const entry of bundle.assets) {
          const meta = bundleAssetToMeta(entry);
          assetMap.set(meta.id, meta);
          const item: Record<string, unknown> = {
            id: meta.id,
            type: meta.type,
            name: meta.name,
            mime: meta.mime,
            width: meta.width,
            height: meta.height,
            duration: meta.duration,
            hasAudio: meta.hasAudio,
            byteLength: entry.blob.size,
          };
          if (args.includeAssetBytes) {
            const bytes = new Uint8Array(await entry.blob.arrayBuffer());
            item.dataBase64 = Buffer.from(bytes).toString('base64');
          }
          assetsOut.push(item);
        }
        const { project: clean, fixed } = sanitizeProject(asProject(bundle.project), assetMap);
        return jsonResult({
          fixed,
          timeline: summarizeTimeline(clean),
          assets: assetsOut,
          project: clean,
        });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  return server;
}
