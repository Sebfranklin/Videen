import type {
  AssetMeta,
  CaptionItem,
  CustomFxDef,
  FocusSpan,
  Project,
  SceneNote,
  Track,
} from '../types/studio';
import { RATIOS, computeTimeline, emptyProject } from './renderer';
import { checkUnsafeFxCode, disabledCustomFx } from './sandboxFx';

export const FULL_SKILL = `# RoyalCut AI Skill
You edit a mobile video project by returning JSON. You cannot see the video, only this data. Never claim you watched or viewed it. The user watches the result in the app and tells you what to fix.

## How to reply
Return exactly ONE fenced json block, then at most one short sentence:
{"summary":"one plain sentence of what you changed","ops":[ ... ]}
Use only the ops below. Keep every change small and reversible. If the request is unclear, make the safest reasonable edit and say what you assumed in the summary.

## Ops
patch_meta     {"op":"patch_meta","patch":{"title":"","ratio":"9:16|1:1|16:9|5:4","fps":24|30,"res":"720p|1080p","bg":"#07090F","fill":true}}
add_track      {"op":"add_track","index":0,"track":{...}}   index is optional (default: end)
update_track   {"op":"update_track","id":"t1","patch":{...}}   anim and transition merge, other fields replace
reorder_tracks {"op":"reorder_tracks","order":["t2","t1"]}
delete_track   {"op":"delete_track","id":"t1"}
set_captions   {"op":"set_captions","style":{...},"items":[{"id":"c1","text":"Line","start":0,"end":2.5}]}
set_overlays   {"op":"set_overlays","items":[{"id":"o1","kind":"pill","text":"@handle","x":0.5,"y":0.08,"start":0,"end":999,"size":18,"color":"#FFF","bg":"#1D4ED8"}]}
upsert_custom_fx {"op":"upsert_custom_fx","id":"snowGlow","def":{"params":{"count":40},"code":"...JS body..."}}

## Tracks (clips play one after another)
Common: id, label, fit:"cover|contain|contain-blur", look:"none|cinema|vivid|warm|royal|noir", brightness:-1..1, contrast:-1..1,
anim:{"ease":"linear|easeIn|easeOut|easeInOut|spring|bounce","from":{"scale":1,"x":0,"y":0,"rot":0,"opacity":1},"to":{...same keys}},
transition:{"type":"cut|fade|flash|slideLeft|zoom|wipeUp","sec":0.25},
fx:[{"id":"snow","params":{"density":0.5}}]   (built-in or custom effect ids)
Video: type:"video", asset:"<id from Assets>", in, out (seconds), speed 0.25..4, vol 0..1
Image: type:"image", asset:"<id from Assets>", duration
Card (no asset needed): type:"card", duration, card:{"headline":"A\\nB","subtext":"","badge":"","bg1":"#070B19","bg2":"#143296","accent":"#2563EB","textColor":"#FFF","layout":"center|editorial|bold"}
Never invent asset ids. Only use ids listed under Assets.

## Captions
style:{"preset":"classic|karaoke|outline|minimal|breaking","size":40,"y":0.78,"color":"#FFFFFF","highlight":"#FACC15","anim":"pop|fade|slideUp"}. Times are seconds on the whole timeline.

## Built-in effects (use by id in a track's fx list)
snow{density,speed} embers{density,speed} vignette{strength} filmGrain{intensity} lightLeak{hue,intensity} shake{amp,freq} letterbox{size} glitch{intensity} confetti{count} progressBar{height}

## Writing a custom JS effect (code in upsert_custom_fx)
The code is a function BODY, run every frame on a Canvas2D that sits over the clip. It is NOT a module and returns nothing.
Variables you can use: ctx (CanvasRenderingContext2D), width, height (pixels), t (seconds on timeline), localT (seconds inside this clip), progress (0..1 through this clip), frame (integer), seed, params (your params object), rand() (seeded, repeatable), clamp(v,a,b), lerp(a,b,k).
Rules:
- Draw with ctx only. Never touch window, document, localStorage, fetch, navigator, eval, Function, WebSocket, importScripts. Code that mentions them is rejected.
- Be deterministic: use rand() and t. Never use Math.random() or Date.now(), or the export will not match the preview.
- Stay under 250 ms per frame (a few hundred shapes at most), or the effect is switched off.
- Scale to the canvas: use width and height, not fixed pixel numbers. Leave the canvas transparent where nothing is drawn.
- Put every tweakable number in params so the user can adjust it.`;

export const PROVIDER_PRESETS: Array<[string, string]> = [
  ['OpenAI', 'https://api.openai.com/v1'],
  ['Groq', 'https://api.groq.com/openai/v1'],
  ['OpenRouter', 'https://openrouter.ai/api/v1'],
  ['Together', 'https://api.together.xyz/v1'],
  ['DeepSeek', 'https://api.deepseek.com/v1'],
  ['Mistral', 'https://api.mistral.ai/v1'],
  ['xAI', 'https://api.x.ai/v1'],
  ['Ollama (Local)', 'http://localhost:11434/v1'],
];

export const formatTC = (sec: number): string => {
  const s = Math.max(0, sec || 0);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(1).padStart(4, '0')}`;
};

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
          a.scale = num(a.scale ?? 1, 0.05, 8, 1);
          a.x = num(a.x ?? 0, -2500, 2500, 0);
          a.y = num(a.y ?? 0, -2500, 2500, 0);
          a.rot = num(a.rot ?? 0, -3600, 3600, 0);
          a.opacity = num(a.opacity ?? 1, 0, 1, 1);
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
  project.overlays = Array.isArray(project.overlays) ? project.overlays.filter((o) => o && typeof o === 'object') : [];
  project.captions = Object.assign(emptyProject().captions, project.captions || {});
  const st = (project.captions.style = Object.assign(emptyProject().captions.style, project.captions.style || {}));
  st.size = num(st.size, 16, 88, 40);
  st.y = num(st.y, 0.08, 0.92, 0.78);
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
      focusSpan = {
        start: m.start,
        end: m.end,
        trackId: m.track.id,
        clipIndex: m.index,
        label: m.track.label || `Clip ${m.index + 1}`,
      };
    } else if (matched.length > 1) {
      // If all clips were touched (e.g., global pacing), preview the first clip or contiguous selection up to 6s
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

export function buildCompactBrief(
  project: Project,
  assetMetaMap: Map<string, AssetMeta>,
  includeSkill = true
): string {
  const assets = Array.from(assetMetaMap.values()).map((a) => ({
    id: a.id,
    type: a.type,
    name: a.name,
    duration: Number((a.duration || 0).toFixed(2)),
  }));
  const body = `## Assets\n${JSON.stringify(assets)}\n\n## Notes\n${JSON.stringify(project.notes || {})}\n\n## Project\n${JSON.stringify(project)}`;
  return includeSkill ? `${FULL_SKILL}\n\n${body}` : body;
}

export const normBaseUrl = (u: string): string => {
  let clean = (u || '').trim();
  if (!clean) return 'https://api.openai.com/v1';
  if (!/^https?:\/\//i.test(clean)) {
    clean = (/^(localhost|127\.|192\.168\.|10\.)/.test(clean) ? 'http://' : 'https://') + clean;
  }
  return clean.replace(/\/+$/, '').replace(/\/(chat\/completions|completions|models)$/, '');
};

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

export const DEFAULT_AI_MODEL = 'deepseek-v4.1-flash-1017';

export async function callServerAI(
  prompt: string,
  imgDataUrl: string | null = null,
  model?: string
): Promise<string> {
  const res = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, imageDataUrl: imgDataUrl, model: model || null }),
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
  const N = 24;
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
    if (L[i] > 0.85) wh++;
  }
  const nms = ['top', 'middle', 'bottom'];
  const ys = [0.15, 0.5, 0.8];
  const bds: Record<string, { lum: number; busy: number }> = {};
  nms.forEach((nm, bi) => {
    let s = 0;
    let bz = 0;
    let n = 0;
    for (let yy = bi * 8; yy < bi * 8 + 8; yy++) {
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
  const avg = L.reduce((a, v) => a + v, 0) / (N * N);
  const bri = avg > 0.85 || wh / (N * N) > 0.6 ? 'mostly white' : avg > 0.65 ? 'bright' : avg < 0.3 ? 'dark' : 'balanced';
  return {
    ...(prevNote || {}),
    name: meta.name,
    brightness: bri,
    bands: bds,
    bestTextBand: nms[best],
    bestTextY: ys[best],
  };
}
