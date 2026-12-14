import type {
  AiReference,
  AssetMeta,
  ByokConfig,
  CaptionItem,
  CustomFxDef,
  FocusSpan,
  LookMode,
  OverlayItem,
  Project,
  SceneNote,
  SkillDoc,
  SpatialAvoidRect,
  Track,
  TransitionType,
} from '../types/studio';
import { ANIM_PRESETS, RATIOS, computeTimeline, emptyProject } from './renderer';
import { checkUnsafeFxCode, disabledCustomFx } from './sandboxFx';

export const FULL_SKILL = `# Videen AI Skill
You edit a mobile video project by returning JSON. You cannot see the video directly, only the scanned spatial layout, white-space map, and project data. Never claim you watched or viewed it.

## Strict Spatial & Responsive Rules
- NEVER place overlays or captions over detected subject/busy zones or outside safe responsive bounds (x: 0.12..0.88, y: 0.08..0.90).
- NEVER place overlays overlapping active captions (keep overlay y >= 0.14 away from captions.style.y).
- Prefer detected white-space / clean zones for text overlays and captions, and match ink contrast (dark ink on bright/white space, white ink on dark space).
- Keep anim transforms safely inside frame (scale 0.5..2.2, x/y within -240..240, rot -35..35).
- Respect pinned @References in the brief when the user targets specific clips, images, or transitions.

## How to reply
Return exactly ONE fenced json block, then at most one short sentence:
{"summary":"one plain sentence of what you changed","ops":[ ... ]}
Use only the ops below. Keep every change small and reversible.

## Ops
patch_meta     {"op":"patch_meta","patch":{"title":"","ratio":"9:16|1:1|16:9|5:4","fps":24|30,"res":"720p|1080p","bg":"#07090F","fill":true}}
add_track      {"op":"add_track","index":0,"track":{...}}
update_track   {"op":"update_track","id":"t1","patch":{...}}
reorder_tracks {"op":"reorder_tracks","order":["t2","t1"]}
delete_track   {"op":"delete_track","id":"t1"}
set_captions   {"op":"set_captions","style":{...},"items":[{"id":"c1","text":"Line","start":0,"end":2.5}]}
set_overlays   {"op":"set_overlays","items":[{"id":"o1","kind":"pill","text":"@handle","x":0.5,"y":0.10,"start":0,"end":999,"size":18,"color":"#FFF","bg":"#1D4ED8"}]}
upsert_custom_fx {"op":"upsert_custom_fx","id":"snowGlow","def":{"params":{"count":40},"code":"...JS body..."}}

## Tracks (clips play one after another)
Common: id, label, fit:"cover|contain|contain-blur", look:"none|cinema|vivid|warm|royal|noir", brightness:-0.35..0.35, contrast:-0.3..0.4,
anim:{"ease":"linear|easeIn|easeOut|easeInOut|spring|bounce","from":{"scale":1,"x":0,"y":0,"rot":0,"opacity":1},"to":{...same keys}},
transition:{"type":"cut|fade|flash|slideLeft|zoom|wipeUp","sec":0.25},
fx:[{"id":"snow","params":{"density":0.5}}]
Video: type:"video", asset:"<id>", in, out (sec), speed 0.25..4, vol 0..1
Image: type:"image", asset:"<id>", duration
Card: type:"card", duration, card:{"headline":"A\\nB","subtext":"","badge":"","bg1":"#070B19","bg2":"#143296","accent":"#2563EB","textColor":"#FFF","layout":"center|editorial|bold"}

## Captions
style:{"preset":"classic|karaoke|outline|minimal|breaking","size":38,"y":0.78,"color":"#FFFFFF","highlight":"#FACC15","anim":"pop|fade|slideUp"}.

## Built-in effects
snow{density,speed} embers{density,speed} vignette{strength} filmGrain{intensity} lightLeak{hue,intensity} shake{amp,freq} letterbox{size} glitch{intensity} confetti{count} progressBar{height}

## Writing a custom JS effect (upsert_custom_fx)
Canvas2D body using ctx, width, height, t, localT, progress, frame, seed, params, rand(), clamp(v,a,b), lerp(a,b,k). Deterministic only; no DOM/network globals.`;

export const DEFAULT_SKILLS: SkillDoc[] = [
  {
    id: 'skill_core',
    name: 'skills.md',
    enabled: true,
    builtIn: true,
    content: `# Core Studio Editing Skill
- Always honor user pinned references (@Clip, @Image, @Cut) first before touching unreferenced clips.
- Keep edits crisp, reversible, and confined inside the frame across 9:16, 1:1, 16:9, and 5:4 ratios.
- When updating a transition, use duration 0.2s–0.45s so cuts feel rhythmic without dragging.`,
  },
  {
    id: 'skill_whitespace',
    name: 'white-space-safe.md',
    enabled: true,
    builtIn: true,
    content: `# White-Space & Auto-Text Protection
- Read every asset's whiteSpace & subjectZones scan before moving captions or overlays.
- Never drop text over busy/subject zones or existing caption bands.
- On bright/white-space areas, switch overlay text to dark slate (#0F172A) or give a subtle high-contrast pill.`,
  },
];

export function buildSystemSkillPrompt(skills: SkillDoc[] = []): string {
  const active = skills.filter((s) => s.enabled && s.content.trim());
  const customBlock = active.length
    ? `\n\n## Active User Skills (.md)\n` +
      active.map((s) => `### ${s.name}\n${s.content.trim()}`).join('\n\n')
    : '';
  return `${FULL_SKILL}${customBlock}`;
}

export const TOKENHARBOR_BASE_URL = 'https://tokenharbor.ai/v1';

// Model slugs the account's key can actually call today. The `:free` routes are
// listed by TokenHarbor but the account's free allowance is spent until
// 2026-12-20, so the app ships the base slugs that answer now.
export const AI_MODELS: Array<{ id: string; label: string; vision?: boolean }> = [
  { id: 'deepseek-v4.1-flash-1017', label: 'DeepSeek V4.1 Flash 1017', vision: true },
  { id: 'deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash', vision: true },
  { id: 'deepseek-v4-flash', label: 'DeepSeek V4 Flash' },
  { id: 'glm-5.3-flash', label: 'GLM 5.3 Flash', vision: true },
  { id: 'gpt-6-luna', label: 'GPT-6 Luna', vision: true },
  { id: 'gpt-6-luna-fast', label: 'GPT-6 Luna Fast', vision: true },
  { id: 'qwen3.8-flash', label: 'Qwen 3.8 Flash' },
  { id: 'mimo-v2.6-flash', label: 'MiMo v2.6 Flash', vision: true },
  { id: 'mimo-v2.5', label: 'MiMo v2.5', vision: true },
  { id: 'minimax-m3.1-flash', label: 'MiniMax M3.1 Flash', vision: true },
  { id: 'claude-haiku-5.5', label: 'Claude Haiku 5.5', vision: true },
  { id: 'muse-ember', label: 'Muse Ember', vision: true },
];
export const AI_MODEL_IDS: string[] = AI_MODELS.map((m) => m.id);
export const aiModelSupportsVision = (id?: string | null): boolean =>
  AI_MODELS.find((m) => m.id === id)?.vision !== false;

export const TOKENHARBOR_FREE_MODELS = [
  'deepseek-v4.1-flash:free',
  'deepseek-v4-flash:free',
  'mimo-v2.6-flash:free',
  'mimo-v2.5:free',
  'muse-ember-1.1:free',
];
export const DEFAULT_AI_MODEL = AI_MODEL_IDS[0];
export const isFreeModelId = (id: string): boolean => /:free$/i.test((id || '').trim());
export const isTokenHarborUrl = (baseUrl: string): boolean => {
  try {
    return new URL(normBaseUrl(baseUrl)).hostname.endsWith('tokenharbor.ai');
  } catch {
    return false;
  }
};

export const PROVIDER_PRESETS: Array<[string, string]> = [
  ['Token Harbor', TOKENHARBOR_BASE_URL],
  ['OpenAI', 'https://api.openai.com/v1'],
  ['Groq', 'https://api.groq.com/openai/v1'],
  ['OpenRouter', 'https://openrouter.ai/api/v1'],
  ['Together', 'https://api.together.xyz/v1'],
  ['DeepSeek', 'https://api.deepseek.com/v1'],
  ['Mistral', 'https://api.mistral.ai/v1'],
  ['xAI', 'https://api.x.ai/v1'],
  ['Ollama (Local)', 'http://localhost:11434/v1'],
];

export const PRESET_SUGGESTED_MODELS: Record<string, string[]> = {
  [TOKENHARBOR_BASE_URL]: AI_MODEL_IDS,
  'https://api.openai.com/v1': ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o', 'o4-mini'],
  'https://api.groq.com/openai/v1': ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'qwen/qwen3-32b'],
  'https://openrouter.ai/api/v1': ['openai/gpt-4o-mini', 'google/gemini-2.5-flash', 'anthropic/claude-sonnet-4', 'deepseek/deepseek-chat'],
  'https://api.together.xyz/v1': ['meta-llama/Llama-3.3-70B-Instruct-Turbo', 'Qwen/Qwen2.5-72B-Instruct-Turbo'],
  'https://api.deepseek.com/v1': ['deepseek-chat', 'deepseek-reasoner'],
  'https://api.mistral.ai/v1': ['mistral-small-latest', 'mistral-large-latest'],
  'https://api.x.ai/v1': ['grok-3-mini', 'grok-3'],
  'http://localhost:11434/v1': ['qwen2.5:7b', 'llama3.2', 'gemma3'],
};

export { formatTC } from './timecode';

export function sanitizeProject(rawProj: Project, assetMetaMap: Map<string, AssetMeta>): { project: Project; fixed: number } {
  let fx = 0;
  const num = (v: unknown, lo: number, hi: number, d: number) => {
    const n = Number(v);
    if (!isFinite(n)) {
      fx++;
      return d;
    }
    const c = Math.min(hi, Math.max(lo, n));
    if (c !== n) fx++;
    return c;
  };
  const project = !rawProj || typeof rawProj !== 'object' ? emptyProject() : structuredClone(rawProj);
  project.meta = Object.assign(emptyProject().meta, project.meta || {});
  if (!RATIOS[project.meta.ratio]) {
    project.meta.ratio = '9:16';
    fx++;
  }
  project.meta.fps = Number(project.meta.fps) === 24 ? 24 : 30;
  if (!['720p', '1080p'].includes(project.meta.res)) {
    project.meta.res = '720p';
    fx++;
  }
  if (!/^#[0-9a-f]{3,8}$/i.test(project.meta.bg || '')) {
    project.meta.bg = '#07090F';
    fx++;
  }
  if (!Array.isArray(project.tracks)) {
    project.tracks = [];
    fx++;
  }
  const seen = new Set<string>();
  project.tracks = project.tracks
    .filter((t) => t && typeof t === 'object' && (t.type === 'card' || (t.asset && assetMetaMap.has(t.asset))))
    .slice(0, 80)
    .map((t) => {
      if (!t.id || seen.has(t.id)) {
        t.id = 't_' + Math.random().toString(36).slice(2, 8);
        fx++;
      }
      seen.add(t.id);
      if (t.type === 'video') {
        t.speed = num(t.speed ?? 1, 0.25, 4, 1);
        t.vol = num(t.vol ?? 1, 0, 1, 1);
        t.in = num(t.in ?? 0, 0, 1e5, 0);
        t.out = Math.max(t.in + 0.2, num(t.out ?? t.in + 4, 0.2, 1e5, t.in + 4));
      } else {
        if (t.type !== 'card') t.type = 'image';
        t.duration = num(t.duration ?? 2.8, 0.2, 60, 2.8);
      }
      if (!['cover', 'contain', 'contain-blur'].includes(t.fit)) t.fit = 'cover';
      if (!['none', 'cinema', 'vivid', 'warm', 'royal', 'noir'].includes(t.look)) t.look = 'none';
      t.brightness = num(t.brightness ?? 0, -0.35, 0.35, 0);
      t.contrast = num(t.contrast ?? 0, -0.3, 0.4, 0);
      if (t.anim) {
        (['from', 'to'] as const).forEach((s) => {
          const a = (t.anim[s] = t.anim[s] || { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 });
          a.scale = num(a.scale ?? 1, 0.4, 2.5, 1);
          a.x = num(a.x ?? 0, -280, 280, 0);
          a.y = num(a.y ?? 0, -280, 280, 0);
          a.rot = num(a.rot ?? 0, -45, 45, 0);
          a.opacity = num(a.opacity ?? 1, 0.1, 1, 1);
        });
      }
      if (t.transition) {
        t.transition.sec = num(t.transition.sec ?? 0, 0, 0.8, 0);
        if (!['cut', 'fade', 'flash', 'slideLeft', 'zoom', 'wipeUp'].includes(t.transition.type)) {
          t.transition.type = 'cut';
          fx++;
        }
      }
      t.fx = (Array.isArray(t.fx) ? t.fx : [])
        .filter((f) => f && typeof f.id === 'string')
        .slice(0, 8)
        .map((f) => ({ id: f.id, params: f.params && typeof f.params === 'object' ? f.params : {} }));
      return t;
    });

  // Strict caption bounds before overlay collision nudging
  project.captions = Object.assign(emptyProject().captions, project.captions || {});
  const st = (project.captions.style = Object.assign(emptyProject().captions.style, project.captions.style || {}));
  st.size = num(st.size, 18, 64, 40);
  st.y = num(st.y, 0.08, 0.9, 0.78);
  if (!['pop', 'fade', 'slideUp', 'none'].includes(st.anim)) st.anim = 'pop';
  if (!['classic', 'karaoke', 'outline', 'minimal', 'breaking'].includes(st.preset)) st.preset = 'classic';
  project.captions.items = (Array.isArray(project.captions.items) ? project.captions.items : [])
    .filter((c) => c && c.text != null)
    .slice(0, 300)
    .map((c, i) => {
      const s0 = Math.max(0, Number(c.start) || 0);
      let e = Number(c.end);
      if (!isFinite(e) || e <= s0) {
        e = s0 + 2;
        fx++;
      }
      return { id: c.id || 'c' + (i + 1), text: String(c.text).slice(0, 240), start: s0, end: e };
    });

  // Responsive & non-overlapping overlay bounds
  const capY = st.y ?? 0.78;
  const hasCaps = project.captions.items.length > 0;
  project.overlays = (Array.isArray(project.overlays) ? project.overlays : [])
    .filter((o) => o && typeof o === 'object')
    .slice(0, 32)
    .map((o, idx) => {
      const kind: OverlayItem['kind'] = ['pill', 'watermark', 'lower3rd'].includes(o.kind) ? o.kind : 'pill';
      const x = num(o.x ?? 0.5, 0.1, 0.9, 0.5);
      let y = num(o.y ?? 0.12, 0.06, 0.92, 0.12);
      if (hasCaps && Math.abs(y - capY) < 0.12) {
        y = capY > 0.5 ? Math.max(0.08, capY - 0.18) : Math.min(0.88, capY + 0.18);
        fx++;
      }
      const start = Math.max(0, Number(o.start) || 0);
      const rawEnd = Number(o.end);
      const end = !isFinite(rawEnd) || rawEnd <= start ? Math.max(start + 2, 999) : rawEnd;
      return {
        id: typeof o.id === 'string' && o.id ? o.id : `o_${idx + 1}`,
        kind,
        text: String(o.text ?? '').slice(0, 120),
        x: Number(x.toFixed(3)),
        y: Number(y.toFixed(3)),
        start: Number(start.toFixed(2)),
        end: Number(end.toFixed(2)),
        size: num(o.size ?? 20, 12, 42, 20),
        color: /^#[0-9a-f]{3,8}$/i.test(o.color || '') ? o.color : '#FFFFFF',
        bg: typeof o.bg === 'string' && o.bg ? o.bg : '#1D4ED8',
      };
    });

  if (!project.customFx || typeof project.customFx !== 'object' || Array.isArray(project.customFx)) project.customFx = {};
  for (const k in project.customFx) {
    const d = project.customFx[k];
    if (!d || typeof d.code !== 'string' || d.code.length > 8000 || checkUnsafeFxCode(d.code)) {
      delete project.customFx[k];
      fx++;
    }
  }
  if (!project.audio || typeof project.audio !== 'object') project.audio = { voice: null, bgm: null };
  return { project, fixed: fx };
}

export function extractJsonPayload(raw: string): Record<string, unknown> {
  const cl = String(raw || '').trim();
  const f = cl.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const t = f ? f[1].trim() : cl;
  const s = t.indexOf('{');
  const e = t.lastIndexOf('}');
  if (s < 0 || e <= s) throw new Error('No JSON block found in reply');
  return JSON.parse(t.slice(s, e + 1));
}

export function describeOps(d: Record<string, unknown>): string[] {
  if (d.v === 1 && Array.isArray(d.tracks)) return ['Replaced project'];
  if (typeof d.code === 'string') return ['Effect: ' + (typeof d.id === 'string' ? d.id : 'custom')];
  const counts: Record<string, number> = {};
  const tags: string[] = [];
  if (Array.isArray(d.ops)) {
    for (const o of d.ops as Array<Record<string, unknown>>) {
      const op = String(o.op || '');
      counts[op] = (counts[op] || 0) + 1;
      if (op === 'upsert_custom_fx' && o.id) tags.push('Effect: ' + String(o.id));
    }
  }
  const labels: Record<string, (n: number) => string> = {
    add_track: (n) => `Added ${n} clip${n > 1 ? 's' : ''}`,
    update_track: (n) => `Edited ${n} clip${n > 1 ? 's' : ''}`,
    delete_track: (n) => `Removed ${n}`,
    reorder_tracks: () => 'Reordered',
    set_captions: () => 'Captions',
    set_overlays: () => 'Overlays',
    patch_meta: () => 'Settings',
  };
  Object.keys(counts).forEach((k) => {
    if (labels[k]) tags.unshift(labels[k](counts[k]));
  });
  return tags;
}

export function applyAiOps(
  raw: string,
  current: Project,
  assetMetaMap: Map<string, AssetMeta>,
  fxVault: Record<string, CustomFxDef>
): {
  project: Project;
  nextVault: Record<string, CustomFxDef>;
  summary: string;
  tags: string[];
  fixed: number;
  focusSpan: FocusSpan;
} {
  const data = extractJsonPayload(raw);
  const tags = describeOps(data);
  let sum = typeof data.summary === 'string' ? data.summary : 'Applied AI edits';
  let next = structuredClone(current);
  const nextVault = structuredClone(fxVault);
  const touchedIds: string[] = [];
  const transitionTouchedIds: string[] = [];
  let touchedCustomFxId: string | null = null;
  let captionWindow: { start: number; end: number } | null = null;
  let overlayWindow: { start: number; end: number } | null = null;

  if (data.v === 1 && Array.isArray(data.tracks)) {
    next = Object.assign(emptyProject(), data as unknown as Project);
  } else if (Array.isArray(data.ops)) {
    for (const op of data.ops as Array<Record<string, unknown>>) {
      if (op.op === 'patch_meta' && op.patch && typeof op.patch === 'object') {
        Object.assign(next.meta, op.patch);
      } else if (op.op === 'add_track' && op.track && typeof op.track === 'object') {
        const trackIn = op.track as Partial<Track>;
        if (trackIn.type !== 'card' && (!trackIn.asset || !assetMetaMap.has(trackIn.asset))) {
          throw new Error(`Unknown asset: ${trackIn.asset}`);
        }
        const tr = { id: 't_' + Math.random().toString(36).slice(2, 7), ...trackIn } as Track;
        const ix =
          typeof op.index === 'number' ? Math.max(0, Math.min(next.tracks.length, op.index)) : next.tracks.length;
        next.tracks.splice(ix, 0, tr);
        touchedIds.push(tr.id);
      } else if (op.op === 'update_track' && typeof op.id === 'string' && op.patch && typeof op.patch === 'object') {
        const tr = next.tracks.find((t) => t.id === op.id);
        if (!tr) continue;
        touchedIds.push(tr.id);
        const patch = op.patch as Record<string, unknown>;
        if (patch.anim && typeof patch.anim === 'object') {
          const a = patch.anim as Record<string, unknown>;
          tr.anim = {
            ease: (a.ease as Track['anim']['ease']) || tr.anim?.ease || 'easeOut',
            from: { ...(tr.anim?.from || {}), ...((a.from as object) || {}) } as Track['anim']['from'],
            to: { ...(tr.anim?.to || {}), ...((a.to as object) || {}) } as Track['anim']['to'],
          };
        }
        if (patch.transition && typeof patch.transition === 'object') {
          tr.transition = { ...(tr.transition || {}), ...(patch.transition as object) } as Track['transition'];
          transitionTouchedIds.push(tr.id);
        }
        if (patch.card && typeof patch.card === 'object') {
          tr.card = { ...(tr.card || {}), ...(patch.card as object) } as Track['card'];
        }
        Object.entries(patch).forEach(([k, v]) => {
          if (k !== 'anim' && k !== 'transition' && k !== 'card') {
            (tr as unknown as Record<string, unknown>)[k] = v;
          }
        });
      } else if (op.op === 'reorder_tracks' && Array.isArray(op.order)) {
        const mp = new Map(next.tracks.map((t) => [t.id, t]));
        const nx = (op.order as string[]).map((id) => mp.get(id)).filter((t): t is Track => Boolean(t));
        next.tracks.forEach((t) => {
          if (!nx.includes(t)) nx.push(t);
        });
        next.tracks = nx;
      } else if (op.op === 'delete_track' && typeof op.id === 'string') {
        next.tracks = next.tracks.filter((t) => t.id !== op.id);
      } else if (op.op === 'set_captions') {
        if (op.style && typeof op.style === 'object') {
          next.captions.style = { ...next.captions.style, ...(op.style as object) };
        }
        if (Array.isArray(op.items)) {
          next.captions.items = op.items as CaptionItem[];
          if (next.captions.items.length) {
            captionWindow = {
              start: Math.min(...next.captions.items.map((c) => Number(c.start) || 0)),
              end: Math.max(...next.captions.items.map((c) => Number(c.end) || 2)),
            };
          }
        }
      } else if (op.op === 'set_overlays' && Array.isArray(op.items)) {
        next.overlays = op.items as Project['overlays'];
        if (next.overlays.length) {
          overlayWindow = {
            start: Math.min(...next.overlays.map((o) => Number(o.start) || 0)),
            end: Math.max(...next.overlays.map((o) => Number(o.end) || 3)),
          };
        }
      } else if (op.op === 'upsert_custom_fx' && typeof op.id === 'string' && op.def && typeof op.def === 'object') {
        const def = op.def as CustomFxDef;
        if (def.code) {
          const bad = checkUnsafeFxCode(def.code);
          if (bad) throw new Error(`Unsafe FX code references forbidden API: ${bad}`);
          disabledCustomFx.delete(op.id);
          next.customFx[op.id] = def;
          nextVault[op.id] = def;
          touchedCustomFxId = op.id;
        }
      }
    }
  } else if (typeof data.code === 'string') {
    const bad = checkUnsafeFxCode(data.code);
    if (bad) throw new Error(`Unsafe FX code references forbidden API: ${bad}`);
    const id = typeof data.id === 'string' ? data.id : 'custom_' + Date.now().toString(36).slice(-4);
    const def: CustomFxDef = {
      params: (data.params as Record<string, number>) || {},
      code: data.code,
    };
    disabledCustomFx.delete(id);
    next.customFx[id] = def;
    nextVault[id] = def;
    touchedCustomFxId = id;
    sum = `Added FX "${id}"`;
  } else {
    throw new Error('Expected ops, v1 project, or custom FX code');
  }

  const { project: sanitized, fixed } = sanitizeProject(next, assetMetaMap);
  const { spans, total } = computeTimeline(sanitized);

  let focusSpan: FocusSpan = { start: 0, end: Math.max(0.5, total) };
  if (spans.length > 0) {
    let matched = touchedIds.length > 0 ? spans.filter((s) => touchedIds.includes(s.track.id)) : [];
    if (!matched.length && touchedCustomFxId) {
      matched = spans.filter((s) => (s.track.fx || []).some((f) => f.id === touchedCustomFxId));
    }
    if (matched.length === 1) {
      const m = matched[0];
      const onlyTransition = transitionTouchedIds.includes(m.track.id) && m.index > 0;
      if (onlyTransition) {
        const st = Math.max(0, m.start - 0.55);
        const en = Math.min(total, Math.max(st + 1.4, m.start + 1.6));
        focusSpan = {
          start: st,
          end: en,
          trackId: m.track.id,
          clipIndex: m.index,
          label: `Cut ${m.index}→${m.index + 1}`,
        };
      } else {
        focusSpan = {
          start: m.start,
          end: m.end,
          trackId: m.track.id,
          clipIndex: m.index,
          label: m.track.label || `Clip ${m.index + 1}`,
        };
      }
    } else if (matched.length > 1) {
      const first = matched[0];
      const allTouched = matched.length === spans.length;
      const endT = allTouched ? Math.min(total, Math.max(first.end, Math.min(6, total))) : matched[matched.length - 1].end;
      focusSpan = {
        start: first.start,
        end: Math.max(first.start + 0.5, endT),
        trackId: first.track.id,
        clipIndex: first.index,
        label: allTouched ? `${matched.length} clips` : `${matched.length} edited clips`,
      };
    } else if (captionWindow) {
      const st = Math.max(0, Math.min(total - 0.5, captionWindow.start));
      const en = Math.min(total, Math.max(st + 1.5, Math.min(st + 6, captionWindow.end)));
      const spAt = spans.find((s) => st >= s.start && st <= s.end) || spans[0];
      focusSpan = {
        start: st,
        end: en,
        trackId: spAt.track.id,
        clipIndex: spAt.index,
        label: 'Captions',
      };
    } else if (overlayWindow) {
      const st = Math.max(0, Math.min(total - 0.5, overlayWindow.start));
      const en = Math.min(total, Math.max(st + 1.5, Math.min(st + 5, overlayWindow.end)));
      const spAt = spans.find((s) => st >= s.start && st <= s.end) || spans[0];
      focusSpan = {
        start: st,
        end: en,
        trackId: spAt.track.id,
        clipIndex: spAt.index,
        label: 'Overlay',
      };
    } else {
      const sp = spans[0];
      focusSpan = {
        start: sp.start,
        end: Math.min(total, Math.max(sp.end, Math.min(5, total))),
        trackId: sp.track.id,
        clipIndex: sp.index,
        label: sp.track.label || `Clip 1`,
      };
    }
  }

  return { project: sanitized, nextVault, summary: sum, tags, fixed, focusSpan };
}

export interface ProjectLayoutReport {
  cleanSpots: string[];
  whiteSpaceZones: string[];
  warnings: string[];
  recommendedInk: '#FFFFFF' | '#0F172A';
  captionBand: { y: number; activeCount: number };
  overlayCount: number;
}

export function analyzeProjectLayout(project: Project): ProjectLayoutReport {
  const capY = project.captions.style?.y ?? 0.78;
  const activeCount = (project.captions.items || []).length;
  const overlayCount = (project.overlays || []).length;
  const warnings: string[] = [];
  const cleanSpotCounts: Record<string, number> = {};
  const whiteSpaceSet = new Set<string>();
  let darkInkVotes = 0;

  for (const tr of project.tracks) {
    const note = tr.asset ? project.notes?.[tr.asset] : undefined;
    if (!note) continue;
    (note.safeZones || []).forEach((z) => {
      cleanSpotCounts[z] = (cleanSpotCounts[z] || 0) + 1;
    });
    if (note.whiteSpace?.hasWhiteSpace) {
      note.whiteSpace.cleanZones.forEach((z) => whiteSpaceSet.add(z));
      if (note.whiteSpace.recommendedInk === '#0F172A') darkInkVotes++;
    }
  }

  const ovList = project.overlays || [];
  ovList.forEach((ov, idx) => {
    if (activeCount > 0 && Math.abs(ov.y - capY) < 0.13) {
      warnings.push(`"${ov.text || `Badge ${idx + 1}`}" is close to caption band`);
    }
    for (let j = idx + 1; j < ovList.length; j++) {
      const b = ovList[j];
      const timeOverlap = ov.start < b.end && b.start < ov.end;
      if (timeOverlap && Math.abs(ov.x - b.x) < 0.25 && Math.abs(ov.y - b.y) < 0.1) {
        warnings.push(`"${ov.text}" & "${b.text}" may overlap`);
      }
    }
  });

  const cleanSpots = Object.entries(cleanSpotCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([z]) => z);

  return {
    cleanSpots: cleanSpots.length ? cleanSpots : ['top', 'bottom'],
    whiteSpaceZones: Array.from(whiteSpaceSet).slice(0, 4),
    warnings,
    recommendedInk: darkInkVotes > project.tracks.length / 2 ? '#0F172A' : '#FFFFFF',
    captionBand: { y: capY, activeCount },
    overlayCount,
  };
}

export function findCalmOverlaySpot(
  project: Project,
  timeSec = 0
): { x: number; y: number; color: string; bg: string } {
  const { spans } = computeTimeline(project);
  const sp = spans.find((s) => timeSec >= s.start && timeSec <= s.end) || spans[0];
  const note = sp?.track.asset ? project.notes?.[sp.track.asset] : undefined;
  const capY = project.captions.style?.y ?? 0.78;
  const hasCaps = (project.captions.items || []).length > 0;

  let x = note?.bestOverlayPoint?.x ?? 0.5;
  let y = note?.bestOverlayPoint?.y ?? (capY > 0.5 ? 0.1 : 0.85);

  if (hasCaps && Math.abs(y - capY) < 0.14) {
    y = capY > 0.5 ? 0.11 : 0.84;
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const clash = (project.overlays || []).some(
      (o) => Math.abs(o.x - x) < 0.24 && Math.abs(o.y - y) < 0.1
    );
    if (!clash) break;
    y = y + 0.11 <= 0.88 ? Number((y + 0.11).toFixed(2)) : Math.max(0.08, Number((y - 0.11).toFixed(2)));
  }

  const ink = note?.whiteSpace?.recommendedInk || '#FFFFFF';
  return {
    x: Number(Math.max(0.14, Math.min(0.86, x)).toFixed(2)),
    y: Number(Math.max(0.08, Math.min(0.88, y)).toFixed(2)),
    color: ink,
    bg: ink === '#0F172A' ? 'rgba(255,255,255,0.86)' : '#1D4ED8',
  };
}

export type PastedSnippetResult =
  | { kind: 'transition'; transition: Track['transition']; label: string }
  | { kind: 'motion'; anim: Track['anim']; label: string }
  | { kind: 'look'; patch: Partial<Pick<Track, 'look' | 'brightness' | 'contrast' | 'fit'>>; label: string }
  | { kind: 'fx'; id: string; def: CustomFxDef; label: string }
  | { kind: 'trackPatch'; patch: Partial<Track>; label: string };

const VALID_TRANS: TransitionType[] = ['cut', 'fade', 'flash', 'slideLeft', 'zoom', 'wipeUp'];
const VALID_LOOKS: LookMode[] = ['none', 'cinema', 'vivid', 'warm', 'royal', 'noir'];

export function parsePastedSnippet(raw: string): PastedSnippetResult {
  const txt = String(raw || '').trim();
  if (!txt) throw new Error('Paste a transition, motion, color, or FX snippet first');

  // 1. Shorthand like "fade 0.35", "zoom", "flash 0.2", or motion preset key
  const shortTrans = txt.match(/^(cut|fade|flash|slideLeft|zoom|wipeUp)(?:\s+([\d.]+))?$/i);
  if (shortTrans) {
    const matched = VALID_TRANS.find((t) => t.toLowerCase() === shortTrans[1].toLowerCase()) || 'fade';
    const sec = matched === 'cut' ? 0 : Math.max(0.05, Math.min(0.8, Number(shortTrans[2]) || 0.3));
    return { kind: 'transition', transition: { type: matched, sec }, label: `${matched} (${sec}s)` };
  }

  const presetKey = Object.keys(ANIM_PRESETS).find((k) => k.toLowerCase() === txt.toLowerCase());
  if (presetKey) {
    const p = ANIM_PRESETS[presetKey];
    return {
      kind: 'motion',
      anim: { ease: 'easeOut', from: structuredClone(p.from), to: structuredClone(p.to) },
      label: `${presetKey} motion`,
    };
  }

  const lookKey = VALID_LOOKS.find((l) => l.toLowerCase() === txt.toLowerCase());
  if (lookKey) {
    return { kind: 'look', patch: { look: lookKey }, label: `${lookKey} look` };
  }

  // 2. Try JSON object
  const cleanJson = txt.replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim();
  if (cleanJson.startsWith('{')) {
    const obj = JSON.parse(cleanJson) as Record<string, unknown>;
    if (typeof obj.code === 'string') {
      const bad = checkUnsafeFxCode(obj.code);
      if (bad) throw new Error(`Unsafe FX code references forbidden API: ${bad}`);
      const id = typeof obj.id === 'string' && obj.id ? obj.id : 'pasted_' + Date.now().toString(36).slice(-4);
      return {
        kind: 'fx',
        id,
        def: { params: (obj.params as Record<string, number>) || {}, code: obj.code },
        label: `Custom FX "${id}"`,
      };
    }
    if (obj.transition && typeof obj.transition === 'object') {
      const tr = obj.transition as Record<string, unknown>;
      const type = VALID_TRANS.includes(tr.type as TransitionType) ? (tr.type as TransitionType) : 'fade';
      const sec = type === 'cut' ? 0 : Math.max(0.05, Math.min(0.8, Number(tr.sec) || 0.3));
      return { kind: 'transition', transition: { type, sec }, label: `${type} (${sec}s)` };
    }
    if (typeof obj.type === 'string' && VALID_TRANS.includes(obj.type as TransitionType)) {
      const type = obj.type as TransitionType;
      const sec = type === 'cut' ? 0 : Math.max(0.05, Math.min(0.8, Number(obj.sec) || 0.3));
      return { kind: 'transition', transition: { type, sec }, label: `${type} (${sec}s)` };
    }
    if (obj.anim && typeof obj.anim === 'object') {
      const a = obj.anim as Track['anim'];
      return { kind: 'motion', anim: a, label: 'Pasted motion' };
    }
    if (obj.from && obj.to) {
      return {
        kind: 'motion',
        anim: { ease: (obj.ease as Track['anim']['ease']) || 'easeOut', from: obj.from as Track['anim']['from'], to: obj.to as Track['anim']['to'] },
        label: 'Pasted motion',
      };
    }
    const patch: Partial<Track> = {};
    if (typeof obj.look === 'string' && VALID_LOOKS.includes(obj.look as LookMode)) patch.look = obj.look as LookMode;
    if (typeof obj.brightness === 'number') patch.brightness = Math.max(-0.35, Math.min(0.35, obj.brightness));
    if (typeof obj.contrast === 'number') patch.contrast = Math.max(-0.3, Math.min(0.4, obj.contrast));
    if (['cover', 'contain', 'contain-blur'].includes(String(obj.fit))) patch.fit = obj.fit as Track['fit'];
    if (Object.keys(patch).length > 0) {
      return { kind: 'look', patch, label: 'Pasted style' };
    }
  }

  // 3. Raw Canvas2D JS FX body
  if (txt.includes('ctx.') || txt.includes('width') || txt.includes('height')) {
    const bad = checkUnsafeFxCode(txt);
    if (bad) throw new Error(`Unsafe FX code references forbidden API: ${bad}`);
    const id = 'pasted_' + Date.now().toString(36).slice(-4);
    return { kind: 'fx', id, def: { params: {}, code: txt }, label: `Custom FX "${id}"` };
  }

  throw new Error('Unrecognized snippet. Paste JSON, "fade 0.35", "zoomIn", "cinema", or Canvas2D FX code.');
}

export interface CompactBriefOptions {
  includeSkill?: boolean;
  skills?: SkillDoc[];
  pinnedRefs?: AiReference[];
}

export function buildCompactBrief(
  project: Project,
  assetMetaMap: Map<string, AssetMeta>,
  options: boolean | CompactBriefOptions = true
): string {
  const opts: CompactBriefOptions = typeof options === 'boolean' ? { includeSkill: options } : options;
  const includeSkill = opts.includeSkill ?? true;
  const assets = Array.from(assetMetaMap.values()).map((a) => ({
    id: a.id,
    type: a.type,
    name: a.name,
    width: a.width,
    height: a.height,
    duration: Number((a.duration || 0).toFixed(2)),
  }));
  const [cw, ch] = RATIOS[project.meta.ratio || '9:16'];
  const layoutScan = analyzeProjectLayout(project);
  const refSection =
    opts.pinnedRefs && opts.pinnedRefs.length > 0
      ? `\n\n## Pinned References (target these exact items)\n${JSON.stringify(opts.pinnedRefs)}`
      : '';

  const body =
    `## Canvas & Spatial Bounds\n` +
    JSON.stringify({
      ratio: project.meta.ratio,
      width: cw,
      height: ch,
      safeOverlayX: [0.1, 0.9],
      safeOverlayY: [0.06, 0.9],
      safeScale: [0.4, 2.5],
      layoutScan,
    }) +
    `\n\n## Assets\n${JSON.stringify(assets)}\n\n## Scene & White-Space Notes\n${JSON.stringify(project.notes || {})}` +
    refSection +
    `\n\n## Project\n${JSON.stringify(project)}`;

  if (!includeSkill) return body;
  const skillText = opts.skills ? buildSystemSkillPrompt(opts.skills) : FULL_SKILL;
  return `${skillText}\n\n${body}`;
}

export const normBaseUrl = (u: string): string => {
  let clean = (u || '').trim();
  if (!clean) return 'https://api.openai.com/v1';
  if (!/^https?:\/\//i.test(clean)) {
    clean = (/^(localhost|127\.|192\.168\.|10\.)/.test(clean) ? 'http://' : 'https://') + clean;
  }
  return clean.replace(/\/+$/, '').replace(/\/(chat\/completions|completions|models)$/, '');
};

const isLocalEndpoint = (u: string): boolean => {
  try {
    const parsed = new URL(normBaseUrl(u));
    return /^(localhost|127\.|192\.168\.|10\.)/.test(parsed.hostname);
  } catch {
    return false;
  }
};

const parseDirectModels = (j: unknown): string[] => {
  const obj = (j && typeof j === 'object' ? j : {}) as Record<string, unknown>;
  const arr = Array.isArray(obj?.data) ? obj.data : Array.isArray(obj?.models) ? obj.models : Array.isArray(j) ? j : [];
  const ids = arr
    .map((m: unknown) =>
      typeof m === 'string'
        ? m
        : (m as { id?: string; name?: string })?.id || (m as { name?: string })?.name || ''
    )
    .filter(Boolean);
  return Array.from(new Set(ids as string[])).sort((a, b) => a.localeCompare(b));
};

async function tryDirectBrowserModels(cleanBase: string, apiKey = ''): Promise<string[] | null> {
  const key = apiKey.trim();
  const tryUrl = async (url: string, withAuth: boolean): Promise<string[] | null> => {
    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (withAuth && key) headers.Authorization = `Bearer ${key}`;
      const r = await fetch(url, { headers });
      if (r.ok) {
        const j = await r.json();
        const ids = parseDirectModels(j);
        if (ids.length) return ids;
      }
      if (!r.ok && [401, 402, 403].includes(r.status) && withAuth && key) {
        return await tryUrl(url, false);
      }
    } catch {}
    return null;
  };

  const primary = await tryUrl(`${cleanBase}/models`, Boolean(key));
  if (primary) return primary;
  if (!/\/v\d+$/i.test(cleanBase)) {
    return await tryUrl(`${cleanBase}/v1/models`, Boolean(key));
  }
  return null;
}

export async function fetchProviderModels(baseUrl: string, apiKey = ''): Promise<string[]> {
  const cleanBase = normBaseUrl(baseUrl);
  if (isLocalEndpoint(cleanBase)) {
    const localModels = await tryDirectBrowserModels(cleanBase, apiKey);
    if (localModels && localModels.length > 0) return localModels;
  }

  const res = await fetch('/api/provider/models', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ baseUrl: cleanBase, apiKey }),
  });
  let payload: { models?: string[]; error?: string } | null = null;
  try {
    payload = await res.json();
  } catch {}
  if (!res.ok) {
    // Fallback to direct browser CORS request if server IP hit 402/403/5xx
    if (!isLocalEndpoint(cleanBase)) {
      const directModels = await tryDirectBrowserModels(cleanBase, apiKey);
      if (directModels && directModels.length > 0) return directModels;
    }
    const errText = payload?.error || `Failed to list models (${res.status})`;
    if (res.status === 402 && !errText.includes('402')) {
      throw new Error(`402 Payment Required (${errText}). Check billing/credits or pick a model below.`);
    }
    throw new Error(errText);
  }
  return Array.isArray(payload?.models) ? payload!.models : [];
}

export async function callServerAI(
  prompt: string,
  imgDataUrl: string | null = null,
  systemInstruction?: string,
  byok?: ByokConfig | null
): Promise<string> {
  const useCustom = Boolean(byok && byok.provider === 'openai' && byok.baseUrl?.trim() && byok.model?.trim());
  const customProvider = useCustom
    ? {
        baseUrl: normBaseUrl(byok!.baseUrl),
        apiKey: byok!.apiKey || '',
        model: byok!.model.trim(),
      }
    : undefined;

  if (customProvider && isLocalEndpoint(customProvider.baseUrl)) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (customProvider.apiKey.trim()) headers.Authorization = `Bearer ${customProvider.apiKey.trim()}`;
      const messages: Array<{ role: string; content: unknown }> = [];
      if (systemInstruction?.trim()) messages.push({ role: 'system', content: systemInstruction.trim() });
      messages.push({
        role: 'user',
        content: imgDataUrl?.startsWith('data:image/')
          ? [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: imgDataUrl } },
            ]
          : prompt,
      });
      const r = await fetch(`${customProvider.baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ model: customProvider.model, messages, temperature: 0.25 }),
      });
      if (r.ok) {
        const d = await r.json();
        const c = d?.choices?.[0]?.message?.content;
        if (typeof c === 'string') return c;
      }
    } catch {}
  }

  const res = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, imageDataUrl: imgDataUrl, systemInstruction, customProvider }),
  });
  let payload: { text?: string; error?: string } | null = null;
  try {
    payload = await res.json();
  } catch {}
  if (!res.ok) {
    throw new Error(payload?.error || `AI request failed (${res.status})`);
  }
  return payload?.text || '';
}

function parseTimeToken(s: string): number | null {
  const m = s.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:[.,]\d+)?)$/);
  if (m) return Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3].replace(',', '.'));
  const m2 = s.trim().match(/^(\d{1,2}):(\d{1,2}(?:[.,]\d+)?)$/);
  return m2 ? Number(m2[1]) * 60 + Number(m2[2].replace(',', '.')) : null;
}

export function parseCaptionText(raw: string, totalDur: number): CaptionItem[] {
  const txt = String(raw || '').trim();
  if (!txt) return [];
  if (txt.includes('-->')) {
    const out: CaptionItem[] = [];
    for (const b of txt.replace(/\r/g, '').split(/\n{2,}/)) {
      const ls = b
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const ix = ls.findIndex((l) => l.includes('-->'));
      if (ix >= 0) {
        const [sS, eS] = ls[ix].split('-->').map((x) => x.trim().split(' ')[0]);
        const st = parseTimeToken(sS);
        const en = parseTimeToken(eS);
        const bd = ls.slice(ix + 1).join(' ');
        if (st !== null && en !== null && bd) {
          out.push({ id: 'c' + (out.length + 1), text: bd, start: st, end: en });
        }
      }
    }
    if (out.length) return out;
  }
  const ls = txt
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const td: Array<{ id: string; text: string; start: number | null; end: number | null }> = [];
  let any = false;
  ls.forEach((l, i) => {
    const p = l.indexOf('|');
    if (p > 0) {
      const ts = parseTimeToken(l.slice(0, p));
      if (ts !== null) {
        any = true;
        td.push({ id: 'c' + (i + 1), text: l.slice(p + 1).trim(), start: ts, end: ts + 2.5 });
        return;
      }
    }
    td.push({ id: 'c' + (i + 1), text: l, start: null, end: null });
  });
  if (any) {
    const out: CaptionItem[] = [];
    for (let i = 0; i < td.length; i++) {
      const s = td[i].start === null ? (i === 0 ? 0 : (out[i - 1]?.start || 0) + 2.2) : td[i].start!;
      const nx = td[i + 1]?.start;
      const e =
        nx != null && nx > s ? Number((nx - 0.05).toFixed(2)) : Number(Math.min(totalDur, s + 2.6).toFixed(2));
      out.push({ id: td[i].id, text: td[i].text, start: s, end: Math.max(s + 0.1, e) });
    }
    return out;
  }
  const sp = totalDur / ls.length;
  return ls.map((l, i) => ({
    id: 'c' + (i + 1),
    text: l,
    start: Number((i * sp).toFixed(2)),
    end: Number(Math.max(i * sp + 0.1, (i + 1) * sp - 0.05).toFixed(2)),
  }));
}

export async function scanAssetSceneNote(
  meta: AssetMeta,
  bitmap: ImageBitmap | undefined,
  prevNote?: SceneNote
): Promise<SceneNote | null> {
  if (!meta || (meta.type !== 'image' && meta.type !== 'video')) return null;
  let src: CanvasImageSource | undefined = bitmap;
  if (!src && meta.thumbUrl) {
    const img = new Image();
    img.src = meta.thumbUrl;
    await new Promise((r) => {
      img.onload = r;
      img.onerror = r;
    });
    src = img;
  }
  if (!src) return null;

  const N = 36;
  const c = document.createElement('canvas');
  c.width = N;
  c.height = N;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(src, 0, 0, N, N);
  const d = x.getImageData(0, 0, N, N).data;
  const L = new Float32Array(N * N);
  let wh = 0;
  for (let i = 0; i < N * N; i++) {
    L[i] = (0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]) / 255;
    if (L[i] > 0.82) wh++;
  }

  // 3 horizontal bands
  const nms = ['top', 'middle', 'bottom'];
  const ys = [0.14, 0.5, 0.82];
  const bds: Record<string, { lum: number; busy: number }> = {};
  nms.forEach((nm, bi) => {
    let s = 0;
    let bz = 0;
    let n = 0;
    for (let yy = bi * 12; yy < bi * 12 + 12; yy++) {
      for (let xx = 0; xx < N; xx++) {
        const v = L[yy * N + xx];
        s += v;
        n++;
        if (xx < N - 1) bz += Math.abs(v - L[yy * N + xx + 1]);
        if (yy < N - 1) bz += Math.abs(v - L[(yy + 1) * N + xx]);
      }
    }
    bds[nm] = { lum: +(s / n).toFixed(2), busy: +(bz / n).toFixed(3) };
  });

  let best = 0;
  nms.forEach((nm, i) => {
    if (bds[nm].busy < bds[nms[best]].busy) best = i;
  });

  // 3x3 spatial grid for white-space and subject/busy avoid zones
  const rowNames = ['top', 'mid', 'bot'];
  const colNames = ['left', 'center', 'right'];
  const safeZones: string[] = [];
  const subjectZones: string[] = [];
  const cleanWhiteZones: string[] = [];
  const avoidRects: SpatialAvoidRect[] = [];
  let calmestCell = { name: 'top-center', busy: 999, x: 0.5, y: 0.14 };

  for (let gy = 0; gy < 3; gy++) {
    for (let gx = 0; gx < 3; gx++) {
      let sumLum = 0;
      let sumBusy = 0;
      let cnt = 0;
      let whCell = 0;
      for (let yy = gy * 12; yy < gy * 12 + 12; yy++) {
        for (let xx = gx * 12; xx < gx * 12 + 12; xx++) {
          const v = L[yy * N + xx];
          sumLum += v;
          if (v > 0.78) whCell++;
          cnt++;
          if (xx < N - 1) sumBusy += Math.abs(v - L[yy * N + xx + 1]);
          if (yy < N - 1) sumBusy += Math.abs(v - L[(yy + 1) * N + xx]);
        }
      }
      const avgLumCell = sumLum / cnt;
      const avgBusyCell = sumBusy / cnt;
      const zone = `${rowNames[gy]}-${colNames[gx]}`;
      const cx = Number(((gx + 0.5) / 3).toFixed(2));
      const cy = Number(((gy + 0.5) / 3).toFixed(2));

      if (avgBusyCell < calmestCell.busy) {
        calmestCell = { name: zone, busy: avgBusyCell, x: cx, y: Math.max(0.12, Math.min(0.86, cy)) };
      }
      if (avgBusyCell < 0.055) {
        safeZones.push(zone);
        if (avgLumCell > 0.74 || whCell / cnt > 0.52) {
          cleanWhiteZones.push(zone);
        }
      } else if (avgBusyCell > 0.095) {
        subjectZones.push(zone);
        avoidRects.push({
          zone,
          x: Number((gx / 3).toFixed(2)),
          y: Number((gy / 3).toFixed(2)),
          w: 0.33,
          h: 0.33,
          reason: 'busy-subject',
        });
      }
    }
  }

  const avg = L.reduce((a, v) => a + v, 0) / (N * N);
  const bri = avg > 0.85 || wh / (N * N) > 0.58 ? 'mostly white' : avg > 0.65 ? 'bright' : avg < 0.3 ? 'dark' : 'balanced';
  const hasWhiteSpace = cleanWhiteZones.length > 0 || safeZones.length >= 2;
  const recommendedInk: '#FFFFFF' | '#0F172A' = avg > 0.66 || cleanWhiteZones.length >= 2 ? '#0F172A' : '#FFFFFF';

  return {
    ...(prevNote || {}),
    name: meta.name,
    brightness: bri,
    bands: bds,
    bestTextBand: nms[best],
    bestTextY: ys[best],
    bestOverlayPoint: { x: calmestCell.x, y: calmestCell.y },
    safeZones,
    subjectZones,
    avoidRects,
    whiteSpace: {
      hasWhiteSpace,
      cleanZones: cleanWhiteZones.length ? cleanWhiteZones : safeZones.slice(0, 3),
      avgLum: Number(avg.toFixed(2)),
      recommendedInk,
    },
  };
}
