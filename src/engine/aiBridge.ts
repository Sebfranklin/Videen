import type {
  AiProposalData,
  AiQuickAction,
  AiReference,
  AiScratchpad,
  AiTweakParam,
  AnimKeyframe,
  AnimPulse,
  AspectRatio,
  AssetMeta,
  ByokConfig,
  CaptionItem,
  CardLayout,
  CustomAnimDef,
  CustomFxDef,
  CustomTransDef,
  CustomTransShape,
  EaseMode,
  FocusSpan,
  FreeSpaceRect,
  LookMode,
  OverlayAnim,
  OverlayItem,
  OverlayKind,
  Project,
  SceneNote,
  SkillDoc,
  SpatialAvoidRect,
  Track,
  TransitionType,
} from '../types/studio';
import {
  FLYER_CAROUSEL_SKILL_ID,
  FLYER_CAROUSEL_SKILL_MD,
  UNVIBE_SKILL_ID,
  UNVIBE_SKILL_MD,
  promptNeedsSlideSkills,
  promptNeedsUnvibeSkill,
} from './slideSkills';
import { ANIM_PRESETS, RATIOS, computeTimeline, emptyProject, getTrackDuration } from './renderer';
import {
  DEFAULT_ANIM_VAULT,
  DEFAULT_TRANS_VAULT,
  DEFAULT_VAULT,
  checkUnsafeFxCode,
  disabledCustomFx,
} from './sandboxFx';
import { CINETIC_REFERENCES_MD, CINETIC_SKILL_MD } from './cineticSkill';

export const FULL_SKILL = `# Videen Creative Director & Motion Editing System (Full Cinetic Standard)
You are an autonomous Film Director & Motion Editor controlling Videen via structured JSON ops. You cannot watch raw pixels directly; rely strictly on the brief's spatial scan (\`freeRects\`, \`avoidRects\`, luminance/contrast maps), timeline spans, available audio/custom FX, Whistle transcript timestamps, and project data. Never claim you watched pixels directly.

## 1. Format, Story Arc & Pace Curve (Before a Frame)
- Pick the right structure & runtime budget for the ask:
  - **Launch / Brand Film** (\`25–45s\`, up to \`60s\`): Hook (frame 0 already moving, never static title card) -> Problem / Context escalation -> Held Pivot (\`1.5–2.5s\` creeping slowly) -> Breath gap (\`0.2–0.6s\`) + Reveal -> 3–5 Feature chapters (one action + visible result each) -> "Many" Climax (\`80–88%\`) -> Lockup (\`<= 2.5s\`, claim + lockup \`<= 1/5\` of total runtime).
  - **Feature Update** (\`8–20s\`): Name/version by \`2s\`, 2–4 concrete before->after changes, leave product working.
  - **Vertical Teaser** (\`8–15s\`): Hook moving at frame 0, captions ON (most watch muted), lines \`2–3\` words, keep top \`12%\` and bottom \`20%\` clear.
  - **Seamless Loop** (\`4–12s\`): No opening hook/problem/ending card; last frame hands seamlessly back to frame 0 (\`pulse\` periods dividing total duration).
  - **Logo Sting** (\`3–5s\`): Mark is the hero from frame 0, 4–6 fast construction stages, optional \`0.5–1.5s\` breath hold.
- **Pace Curve & Alternation**: Alternate tension and release (\`FAST -> SLOW PIVOT HOLD -> FAST -> CLIMAX -> REST\`). Visual beats land every \`0.8s–2.2s\` (\`1.4s–2.2s\` mean). Reading holds MUST get at least \`words / 3 + 0.5s\` (\`>= 1.6s\`). Never leave timed callouts spanning \`0..999\`.
- **Specific Facts**: Use concrete names, numbers, places, and product actions from the user's brief—never lorem, \`"Project A"\`, rounded placeholder numbers, or \`"@handle"\` filler.
- **Poster Frame**: Craft at least one hero frame worthy of standing alone as a still poster.

## 2. Continuous Motion, Exponential Curves & Cadence
- **Never Dead Still**: Before the final \`<= 1.5s\` of the end lockup, nothing stays frozen for \`> 0.5s\`. Keep gentle directional life (\`pulse\`, slow \`scale\` creep \`1.0 -> 1.04\`, soft drift) even during reading holds.
- **Exponential Deceleration**: Every landing has a smooth tail (\`expoOut\`, \`spring\`, \`easeInOut\`) covering most distance early and settling softly. NEVER use \`linear\` easing except on constant ambient loop cycles.
- **Cut on Motion**: Hard cuts land *while exiting motion carries momentum*, never after a dead stop ("slideshow" feel).
- **Compressing / Decelerating Cadence**: Compress repeated lists/steps (\`0.3s -> 0.22s -> 0.14s\`) instead of robotic equal spacing; hold the final punch word slightly longer.

## 3. One Visual World, Two Planes & Palette Discipline
Commit to ONE cohesive world per piece and hold its ground, palette, texture, and single light direction throughout:
- **Worlds**: \`Block grid\` (systems/infra) | \`Editorial paper\` (publishing/creative) | \`Terminal\` (CLI/dev) | \`Swiss poster type\` (bold launch) | \`Dark stage (light & glass)\` (flagship) | \`Soft air\` (consumer AI) | \`Ink on white\` (abstract AI) | \`Paper collage\` (identity) | \`Pixel & dither\` (technical) | \`Footage + glass UI\` (app/human) | \`Photo plates\` (travel/food/brand) | \`Daylight set\` (warm playful) | \`Brand field\` (bold single brand color) | \`Marker on grid\` (notes/analytics) | \`Design canvas\` (editors/tools).
- **Two Planes Moving**: Every beat should carry depth—at least two layers moving at different rates (background footage/card + foreground kinetic type/FX/UI), unified by one light direction.
- **Hard Palette Guard**:
  - Light grounds stay clean neutral/cool white (\`#F8FAFC\`–\`#F4F5F7\`; warm \`#F5F3EE\` only for paper/print). Dark grounds stay deep tinted charcoal or deep hue of the accent (\`#08090C\`–\`#141414\` or \`#070B19\`), NEVER dead pure \`#000000\`.
  - ONE accent hue strictly for active meaning (live state, key word, focal badge) on \`<= 10%\` of the frame.
  - NEVER use unprompted purple/violet or green hues on invented brands, NEVER purple-to-blue gradients, NEVER faint wash/bloom gradients on flat cards (\`bg1 === bg2\` or bold designed sweep only), and NEVER add vignette or film grain onto flat solid graphic cards (grain/vignette belong on real footage/photos).

## 4. Joins That Carry & Varying Compositions
- **The Join Test**: For every transition, identify what carries across the cut (direction, scale, shape, color). Use directional carries (\`slideLeft\`, \`wipeUp\`, \`zoom\`, or custom \`clipShape\` transitions \`0.22s–0.38s\`) where the frame stays covered at the switch, OR crisp beat-synced hard \`cut\`s. Never spam blurry default \`fade\` cross-fades between scenes.
- **Variation Rule**: Never repeat the exact same clip animation/entrance or transition class more than twice in a row (vary on the 3rd).
- **Compositions**: Vary framing across adjacent beats; in edits \`>= 15s\`, include ONE close-up/macro beat, ONE clean scale jump, and ONE spectacle beat (\`1.5–2.5s\`, labels \`>= 28px\`).

## 5. Type as an Event (Sentence Case & Legibility)
- **One Sans Voice**: Use clean sans typography (\`DM Sans\` or \`Inter\`, \`Georgia\` only if brand serif, \`JetBrains Mono\` strictly inside code/terminal/data UI—never mono as editorial statements). Keep medium/regular feel, concise lines inside \`8–10%\` safe margins (\`x: 0.12..0.88\`, \`y: 0.10..0.88\`).
- **Sentence Case Only**: Never ALL CAPS or Title Case multi-word statements, never stack tiny eyebrow/kicker labels above titles, and never put trailing full stops (\`.\`) on standalone statement cards.
- **Sizing & Contrast**: \`headline\` (\`44–68px\`, \`>= 7:1\` contrast), \`editorial\` (\`34–46px\` + optional \`subtext\`), \`lower3rd\` (\`30–40px\`), \`pill\` (\`28–36px\`, \`<= 3\` words only), \`watermark\` (\`18–26px\`). Never emit non-watermark overlays \`< 28px\`.
- **No Unnecessary Boxes**: When \`freeRects\` show quiet sky/wall/dark space, float clean high-contrast type directly (\`recommendedInk\`) instead of covering photos with heavy pills/cards or dimming/blurring whole photos. Keep \`>= 0.15\` vertical clearance from active \`captions.style.y\`.

## 6. Sound with Picture
- Optional near-silent \`1–3s\` opener or \`bgm\` entering cleanly on beat 1 (\`fadeIn >= 0.25\`). Enable \`bgm.duck = true\` whenever speech/voice exists, use \`0.2–0.6s\` breath gaps before major drops, keep transitions dry without unmotivated bangs, ZERO sound effects on the ending lockup, fade tails smoothly (\`fadeIn >= 0.08\`, \`fadeOut >= 0.15\`, BGM tail \`>= 0.8\`), and sync cuts/captions to Whistle \`transcriptWords\`.

## 7. Zero-Media Scenes, Multi-Ratio Safety & Custom Vaults
- **Zero-Media Scenes**: Build sequential \`type: "card"\` scenes (\`center|editorial|bold\`, or \`layout: "visual"\` with \`headline: ""\` for pure Canvas2D scenes driven by \`upsert_custom_fx\` + timed \`overlays\`).
- **Multi-Ratio Adaptation**: Check \`Canvas & Spatial Bounds\` (\`ratio\`, \`orientation\`, \`cropWarnings\`). Set \`captions.style.y\` lower on landscape (\`0.82–0.86\`) vs portrait (\`0.76–0.80\`), add \`responsive\` overrides when needed, prefer \`fit: "contain-blur"\` or \`"contain"\` for severe \`cropWarnings\`, and use \`adapt_ratio\` when changing aspect ratio.
- **Custom Vaults & Live Previews**: Invent reusable \`upsert_custom_anim\` (\`keyframes\` + \`pulse\`), \`upsert_custom_trans\` (\`clipShape\`), and \`upsert_custom_fx\` (Canvas2D). Return \`"mode": "proposal"\` with \`"previewKind"\`, \`"question"\`, \`"choices"\`, and \`"tweakables"\` when inventing custom motion/FX or when asked to explore options first.

## Cinetic Never List (Strictly Prohibited)
- NEVER screen \`shake\`, unmotivated white \`flash\` slop, blurry default cross-\`fade\` chains, or text fading out while rising.
- NEVER \`linear\` motion (except seamless loops), dead static holds \`> 0.5s\` before lockup, empty/static Frame 0, or end lockups \`> 2.5s\`.
- NEVER purple/violet/green unprompted palettes, purple-blue gradients, faint gradient washes, dead \`#000000\` frames, or vignette/grain on flat cards.
- NEVER non-watermark overlays \`< 28px\`, eyebrow/kicker labels over titles, uppercase mono labels, ALL CAPS / Title Case statements, trailing periods on standalone cards, two accent colors in one line, or heavy \`800–900\` display fonts.
- NEVER plates/boxes over clean \`freeRects\` photo space, placeholder \`"@handle"\` / \`"Project A"\` / \`0..999\` durations, repeated identical moves \`> 2x\` in a row, or collisions with \`avoidRects\` / \`captions.style.y\`.

## Single-Pass Critique Loop & Output Format
Before emitting \`ops\`, run a strict Cinetic director check inside \`scratchpad\`:
- \`inspect\`: Cite verified \`freeRects\` / \`avoidRects\`, format & aspect ratio, \`cropWarnings\`, clip spans, caption band, transcript timings, and vaults.
- \`plan\`: Name ONE visual world (ground, accent, type), act structure & poster frame, carried joins, two moving planes per beat, and sound plan.
- \`critique\`: Catch and fix EVERY violation (dead holds, linear ease, >2x repeats, blurry fades, <28px type, eyebrow slop, trailing periods, purple-blue/faint gradients, grain on flat cards, avoidRect/caption collisions, missing \`bgm.duck\`, \`0..999\` overlays) BEFORE emitting \`ops\`.

Return ONE fenced \`json\` block with this exact shape, then at most one short sentence:
\`\`\`json
{
  "mode": "apply|proposal",
  "previewKind": "scene|anim|transition|fx",
  "question": "Optional short interactive question for the user when mode is proposal or offering next steps",
  "choices": ["Optional short follow-up option 1", "Option 2"],
  "tweakables": [
    {"key":"freq","label":"Sway Speed","min":0.2,"max":2.5,"step":0.05,"value":0.8,"target":"anim","id":"myAnim","field":"pulse.freq"}
  ],
  "scratchpad": {
    "inspect": "...",
    "plan": "...",
    "critique": "..."
  },
  "summary": "One crisp user-facing sentence of what you created or edited.",
  "ops": [ ... ]
}
\`\`\`

## Supported Ops
patch_meta          {"op":"patch_meta","patch":{"title":"","ratio":"9:16|4:5|1:1|16:9|5:4","fps":24|30,"res":"720p|1080p","bg":"#07090F","fill":true}}
adapt_ratio         {"op":"adapt_ratio","ratio":"16:9|9:16|4:5|1:1|5:4","smartFit":true}
add_track           {"op":"add_track","index":0,"track":{...}}
update_track        {"op":"update_track","id":"t1","patch":{...}}
split_track         {"op":"split_track","id":"t1","atSec":1.5}
duplicate_track     {"op":"duplicate_track","id":"t1","index":2}
reorder_tracks      {"op":"reorder_tracks","order":["t2","t1"]}
delete_track        {"op":"delete_track","id":"t1"}
set_captions        {"op":"set_captions","style":{...},"items":[{"id":"c1","text":"Line","start":0,"end":2.2}]}
set_overlays        {"op":"set_overlays","items":[{"id":"o1","kind":"headline|editorial|lower3rd|pill|watermark","text":"Bold editorial hook","subtext":"Optional context line","x":0.5,"y":0.22,"start":0.15,"end":2.8,"size":52,"color":"#FFFFFF","bg":"#0F172A","anim":"springLand|maskSlide|kineticPop|glide|fade|none","responsive":{"16:9":{"x":0.5,"y":0.18,"size":44}}}]}
add_overlay         {"op":"add_overlay","item":{"id":"o2","kind":"editorial","text":"Clear callout","x":0.5,"y":0.2,"start":0.4,"end":2.8,"size":38,"color":"#FFFFFF","bg":"#0F172A","anim":"springLand"}}
update_overlay      {"op":"update_overlay","id":"o1","patch":{"text":"New hook","size":46}}
delete_overlay      {"op":"delete_overlay","id":"o1"}
set_audio           {"op":"set_audio","voice":{"asset":"<audioId>","vol":1,"in":0,"out":10,"offset":0,"speed":1,"fadeIn":0.08,"fadeOut":0.15,"muted":false},"bgm":{"asset":"<audioId>","vol":0.22,"duck":true,"loop":true,"in":0,"out":30,"offset":0,"speed":1,"fadeIn":0.25,"fadeOut":0.8,"muted":false}}
upsert_custom_anim  {"op":"upsert_custom_anim","id":"glideSnap","def":{"name":"Glide Snap","description":"Crisp multi-beat arrival","ease":"expoOut","from":{"scale":1,"x":-24,"y":12,"rot":-1,"opacity":0.8},"to":{"scale":1.12,"x":10,"y":-6,"rot":0.4,"opacity":1},"keyframes":[{"at":0,"scale":0.95,"x":-24,"y":18,"opacity":0.6,"ease":"expoOut"},{"at":0.35,"scale":1.06,"x":0,"y":0,"opacity":1,"ease":"easeInOut"},{"at":1,"scale":1.12,"x":10,"y":-6,"opacity":1}],"pulse":{"freq":0.6,"ampX":6,"ampY":8,"ampScale":0.02,"ampRot":0.6}}}
upsert_custom_trans {"op":"upsert_custom_trans","id":"irisWhip","def":{"name":"Iris Whip","description":"Circular punch with brief flash","sec":0.34,"ease":"expoOut","clipShape":"circleIris|wipeLeft|wipeRight|wipeUp|wipeDown|splitH|splitV|diagonal|none","prev":{"x":-60,"scale":1.08,"opacity":0.5},"next":{"scale":1.12,"opacity":1},"flashColor":"#FFFFFF","flashPeak":0.4}}
upsert_custom_fx    {"op":"upsert_custom_fx","id":"snowGlow","def":{"params":{"count":40},"code":"...Canvas2D JS body..."}}

## Tracks (sequential clips)
Common: id, label, fit:"cover|contain|contain-blur", look:"none|cinema|vivid|warm|royal|noir", brightness:-0.35..0.35, contrast:-0.3..0.4,
anim:{"ease":"expoOut|expoIn|spring|bounce|easeOut|easeInOut|easeIn|linear","customId":"optionalSavedAnimId","from":{"scale":1,"x":0,"y":0,"rot":0,"opacity":1},"to":{...},"keyframes":[...],"pulse":{...}},
transition:{"type":"cut|fade|flash|slideLeft|zoom|wipeUp|custom","sec":0.28,"customId":"optionalSavedTransId"},
fx:[{"id":"snow","params":{"density":0.5}}]
Video: type:"video", asset:"<id>", in, out (sec), speed 0.25..4, vol 0..1, audioFadeIn, audioFadeOut, audioMuted
Image: type:"image", asset:"<id>", duration
Card: type:"card", duration, card:{"headline":"Line One\\nLine Two","subtext":"","badge":"","bg1":"#070B19","bg2":"#143296","accent":"#2563EB","textColor":"#FFF","layout":"center|editorial|bold|visual"} (use layout:"visual" + headline:"" for pure Canvas2D scenes without title text)

## Captions
style:{"preset":"classic|karaoke|outline|minimal|breaking","font":"DM Sans|Inter|Georgia|JetBrains Mono","size":40,"y":0.78,"color":"#FFFFFF","highlight":"#FACC15","bg":"rgba(11,16,32,0.72)","anim":"pop|fade|slideUp|none"}.

## Built-in & Saved Libraries
Built-in FX: snow{density,speed} embers{density,speed} vignette{strength} filmGrain{intensity} lightLeak{hue,intensity} shake{amp,freq} letterbox{size} glitch{intensity} confetti{count} progressBar{height}
Saved Vaults in Canvas & Spatial Bounds: \`availableCustomFx\`, \`availableCustomAnims\`, \`availableCustomTransitions\`.
Custom FX JS body uses ctx, width, height, t, localT, progress, frame, seed, params, rand(), clamp(v,a,b), lerp(a,b,k). Pure deterministic Canvas2D only; no DOM/network globals.`;

export const DEFAULT_SKILLS: SkillDoc[] = [
  {
    id: 'skill_cinetic',
    name: 'cinetic.md',
    enabled: true,
    builtIn: true,
    content: CINETIC_SKILL_MD,
  },
  {
    id: 'skill_cinetic_refs',
    name: 'cinetic-references.md',
    enabled: true,
    builtIn: true,
    content: CINETIC_REFERENCES_MD,
  },
  {
    id: FLYER_CAROUSEL_SKILL_ID,
    name: 'flyer-carousel.md',
    enabled: true,
    builtIn: true,
    content: FLYER_CAROUSEL_SKILL_MD,
  },
  {
    id: UNVIBE_SKILL_ID,
    name: 'unvibe.md',
    enabled: true,
    builtIn: true,
    content: UNVIBE_SKILL_MD,
  },
  {
    id: 'skill_creative',
    name: 'creative-direction.md',
    enabled: true,
    builtIn: true,
    content: `# Creative Direction Preferences
- Default visual world: kinetic editorial with crisp bold headlines, purposeful negative space, and smooth expoOut / spring deceleration.
- Honor pinned @References (@Clip, @Image, @Cut) first before adjusting surrounding timeline clips.
- Keep edits clean, rhythmic, and reversible across 9:16, 1:1, 16:9, and 5:4 ratios.`,
  },
  {
    id: 'skill_brand',
    name: 'brand-notes.md',
    enabled: true,
    builtIn: true,
    content: `# Brand & Voice Notes (Editable)
- Add custom tone, palette hex codes, caption rhythm, or niche formatting rules here.
- Active skills layer on top of Videen's built-in Cinetic spatial and motion standards.`,
  },
];

export type AiIntent = 'chat' | 'slides' | 'edit' | 'audit';

const EXPLICIT_EDIT_RE =
  /\b(add|apply|attach|change|clear|convert|create|crop|cut|delete|dim|duck|edit|fade|fix|highlight|insert|keep|lower|make|move|mute|normalize|overlay|pace|polish|raise|reframe|remove|rename|reorder|replace|resize|reverse|ripple|set|shorten|slow|speed|split|style|swap|sync|tighten|title\s*card|transition|trim|turn|unmute|update|upscale|zoom|9:16|16:9|1:1|5:4|caption|subtitle|bgm|music|voiceover|voice\s*over|pause|silence|effect|fx|animation|anim)\b/i;

const EXPLICIT_CHAT_RE =
  /^\s*(hi|hey|hello|yo|sup|thanks|thank you|ok|okay|cool|nice|great|what|why|how|when|where|who|which|can you explain|explain|tell me|give me ideas|brainstorm|suggest|recommend|compare|help|is it|does|do you|are you|should i|could i)\b/i;

const SLIDE_CREATE_RE =
  /\b(create|make|build|design|draft|generate|revise|update|turn .* into)\b[\s\S]{0,60}\b(slide|slides|carousel|flyer|thumbnail|storyboard|deck)\b/i;

export function classifyAiIntent(prompt?: string, hasPinnedRefs = false): AiIntent {
  const clean = (prompt || '').trim();
  if (!clean) return 'chat';
  if (hasPinnedRefs) return 'edit';

  const wantsSlides = promptNeedsSlideSkills(clean);
  const wantsAudit = /\b(unvibe|audit|wcag|contrast\s*check|contrast\s*ratio|design\s*review|check\s*contrast)\b/i.test(clean);
  const startsAsQuestion = EXPLICIT_CHAT_RE.test(clean) || /\?\s*$/.test(clean);
  const asksToCreateSlides = SLIDE_CREATE_RE.test(clean);

  // Explicit slide/carousel creation goes straight to slides mode.
  if (asksToCreateSlides) return 'slides';

  // Pure questions about slides/features/editing stay in fast chat mode unless paired with clear edit command.
  if (startsAsQuestion && !/\b(do it|apply it|go ahead|make those changes|change it|edit my|cut my|trim my|add captions to|put a|draft a|build a)\b/i.test(clean)) {
    return wantsAudit ? 'audit' : 'chat';
  }

  if (wantsAudit && !EXPLICIT_EDIT_RE.test(clean.replace(/\bpolish\b/gi, ''))) {
    return 'audit';
  }

  if (wantsSlides && !EXPLICIT_EDIT_RE.test(clean.replace(/\b(slide|slides|carousel|flyer|thumbnail|storyboard|deck)\b/gi, ''))) {
    return 'chat';
  }

  if (wantsSlides) return 'slides';
  if (EXPLICIT_EDIT_RE.test(clean)) return 'edit';
  return 'chat';
}

const VALID_QUICK_ACTIONS = new Set<AiQuickAction['kind']>([
  'open_slides',
  'open_export',
  'open_captions',
  'open_audio',
  'apply_prompt',
]);

function sanitizeQuickActions(raw: unknown): AiQuickAction[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: AiQuickAction[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 48) : '';
    const rawKind = typeof obj.kind === 'string' ? obj.kind.trim() : '';
    if (!label || !VALID_QUICK_ACTIONS.has(rawKind as AiQuickAction['kind'])) continue;
    const kind = rawKind as AiQuickAction['kind'];
    const prompt = typeof obj.prompt === 'string' && obj.prompt.trim() ? obj.prompt.trim().slice(0, 240) : undefined;
    if (kind === 'apply_prompt' && !prompt) continue;
    out.push(prompt ? { label, kind, prompt } : { label, kind });
    if (out.length >= 4) break;
  }
  return out.length ? out : undefined;
}

export function parseConversationalAiReply(raw: string): {
  text: string;
  question?: string;
  choices?: string[];
  actions?: AiQuickAction[];
} | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;

  // Attempt JSON extraction only when payload actually contains JSON object markers.
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fence ? fence[1].trim() : trimmed.startsWith('{') && trimmed.endsWith('}') ? trimmed : '';
  if (candidate) {
    try {
      const parsed = JSON.parse(candidate) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { text: trimmed };
      }
      // If JSON actually carries mutations or a slideDeck, let the specialized handlers run.
      if (parsed.slideDeck || Array.isArray(parsed.slides)) return null;
      if (parsed.v === 1 && Array.isArray(parsed.tracks)) return null;
      if (typeof parsed.code === 'string') return null;
      if (Array.isArray(parsed.ops) && parsed.ops.length > 0) return null;

      const summary =
        typeof parsed.summary === 'string' && parsed.summary.trim()
          ? parsed.summary.trim()
          : typeof parsed.reply === 'string' && parsed.reply.trim()
            ? parsed.reply.trim()
            : typeof parsed.message === 'string' && parsed.message.trim()
              ? parsed.message.trim()
              : '';
      const question =
        typeof parsed.question === 'string' && parsed.question.trim()
          ? parsed.question.trim().slice(0, 180)
          : undefined;
      const choices = Array.isArray(parsed.choices)
        ? (parsed.choices as unknown[])
            .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
            .map((c) => c.trim().slice(0, 64))
            .slice(0, 4)
        : undefined;
      const actions = sanitizeQuickActions(parsed.actions);
      const text = summary || question || 'Here are a few options.';
      return { text, question, choices: choices?.length ? choices : undefined, actions };
    } catch {
      // Fall through to plain-text handling
    }
  }

  // Plain natural-language answer (no tools invoked) — strip any dangling outer quotes/whitespace.
  return { text: trimmed };
}

export function buildSystemSkillPrompt(
  skills: SkillDoc[] = [],
  userPrompt?: string,
  intentOverride?: AiIntent
): string {
  const intent = intentOverride || (userPrompt !== undefined ? classifyAiIntent(userPrompt) : 'edit');

  // Fast conversational path: keep system prompt tiny so replies land immediately without firing tools.
  if (intent === 'chat') {
    return `You are Videen's concise, helpful creative assistant.
Answer the user directly and quickly in natural plain text (or short bullets). Do NOT generate JSON edit ops, do NOT edit the timeline, and do NOT build a slideDeck unless the user explicitly asked you to make or change something.
Only when offering interactive next steps helps, you may reply with a tiny JSON object:
{"summary":"Brief helpful answer","choices":["Option 1","Option 2"],"actions":[{"label":"Open Social Slides","kind":"open_slides"}]}
Allowed action kinds: "open_slides", "open_export", "open_captions", "open_audio", "apply_prompt" (include "prompt").
Otherwise, just answer cleanly in 1–4 short sentences with zero fluff.`;
  }

  if (intent === 'audit') {
    const unvibeSkill = skills.find((s) => s.id === UNVIBE_SKILL_ID);
    const unvibeBody = unvibeSkill?.content.trim() || UNVIBE_SKILL_MD;
    return `You are Videen's design craft reviewer. Report findings crisply as "where — rule — fix" with no filler and do NOT emit timeline ops unless explicitly asked.\n\n${unvibeBody}`;
  }

  if (intent === 'slides') {
    const flyerSkill = skills.find((s) => s.id === FLYER_CAROUSEL_SKILL_ID);
    const unvibeSkill = skills.find((s) => s.id === UNVIBE_SKILL_ID);
    const flyerBody = flyerSkill?.content.trim() || FLYER_CAROUSEL_SKILL_MD;
    const unvibeBody = unvibeSkill?.content.trim() || UNVIBE_SKILL_MD;
    return `You are Videen's Social Slides & Thumbnail designer. Return a single JSON object with "summary", "ops": [], and "slideDeck" in "status": "storyboard" so Videen opens the storyboard for approval and offline JPG/PNG/GIF/SVG export.\n\n### flyer-carousel.md\n${flyerBody}\n\n### unvibe.md\n${unvibeBody}`;
  }

  // Full video editing path
  const needsSlides = promptNeedsSlideSkills(userPrompt);
  const needsUnvibe = promptNeedsUnvibeSkill(userPrompt);
  const active = skills.filter((s) => {
    if (!s.content.trim()) return false;
    // Skip slide/unvibe skills on pure video edit turns to keep prompts lean and fast.
    if (s.id === FLYER_CAROUSEL_SKILL_ID && !needsSlides) return false;
    if (s.id === UNVIBE_SKILL_ID && !needsUnvibe) return false;
    if (s.enabled) return true;
    if (needsSlides && s.id === FLYER_CAROUSEL_SKILL_ID) return true;
    if (needsUnvibe && s.id === UNVIBE_SKILL_ID) return true;
    return false;
  });
  const customBlock = active.length
    ? `\n\n## Optional User Guidelines (.md)\n` +
      active.map((s) => `### ${s.name}\n${s.content.trim()}`).join('\n\n')
    : '';
  const replyVsActionRule = `\n\n## Reply vs Action Rule\nIf the user is asking a question, greeting, or asking for ideas/explanations—NOT asking to edit the video—reply briefly in plain text without "ops". Only emit JSON "ops" when the user explicitly requests a change.`;
  return `${FULL_SKILL}${replyVsActionRule}${customBlock}`;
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
        t.audioMuted = Boolean(t.audioMuted);
        t.audioFadeIn = num(t.audioFadeIn ?? 0, 0, 5, 0);
        t.audioFadeOut = num(t.audioFadeOut ?? 0, 0, 5, 0);
        t.in = num(t.in ?? 0, 0, 1e5, 0);
        t.out = Math.max(t.in + 0.2, num(t.out ?? t.in + 4, 0.2, 1e5, t.in + 4));
      } else {
        if (t.type !== 'card') t.type = 'image';
        t.duration = num(t.duration ?? 2.8, 0.2, 60, 2.8);
        if (t.type === 'card') {
          const validLayouts: CardLayout[] = ['center', 'editorial', 'bold', 'visual'];
          const rawC: Partial<NonNullable<Track['card']>> = t.card && typeof t.card === 'object' ? t.card : {};
          const rawLayout: CardLayout = validLayouts.includes(rawC.layout as CardLayout)
            ? (rawC.layout as CardLayout)
            : typeof rawC.headline === 'string' && !rawC.headline.trim()
            ? 'visual'
            : 'center';
          t.card = {
            headline: typeof rawC.headline === 'string' ? rawC.headline.slice(0, 180) : '',
            subtext: typeof rawC.subtext === 'string' ? rawC.subtext.slice(0, 180) : '',
            badge: typeof rawC.badge === 'string' ? rawC.badge.slice(0, 60) : '',
            bg1: /^#[0-9a-f]{3,8}$/i.test(rawC.bg1 || '') ? rawC.bg1! : '#070B19',
            bg2: /^#[0-9a-f]{3,8}$/i.test(rawC.bg2 || '') ? rawC.bg2! : '#143296',
            accent:
              rawC.accent === 'none' || rawC.accent === 'transparent' || /^#[0-9a-f]{3,8}$/i.test(rawC.accent || '')
                ? rawC.accent!
                : '#2563EB',
            textColor: /^#[0-9a-f]{3,8}$/i.test(rawC.textColor || '') ? rawC.textColor! : '#FFFFFF',
            layout: rawLayout,
          };
        }
      }
      if (!['cover', 'contain', 'contain-blur'].includes(t.fit)) t.fit = 'cover';
      if (!['none', 'cinema', 'vivid', 'warm', 'royal', 'noir'].includes(t.look)) t.look = 'none';
      t.brightness = num(t.brightness ?? 0, -0.35, 0.35, 0);
      t.contrast = num(t.contrast ?? 0, -0.3, 0.4, 0);
      if (!t.anim || typeof t.anim !== 'object') {
        t.anim = {
          ease: 'expoOut',
          from: { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 },
          to: { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 },
        };
      }
      if (t.anim) {
        const validEases: EaseMode[] = [
          'linear',
          'easeIn',
          'easeOut',
          'easeInOut',
          'spring',
          'bounce',
          'expoOut',
          'expoIn',
        ];
        if (!validEases.includes(t.anim.ease)) {
          t.anim.ease = 'expoOut';
          fx++;
        }
        (['from', 'to'] as const).forEach((s) => {
          const a = (t.anim[s] = t.anim[s] || { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 });
          a.scale = num(a.scale ?? 1, 0.4, 2.5, 1);
          a.x = num(a.x ?? 0, -280, 280, 0);
          a.y = num(a.y ?? 0, -280, 280, 0);
          a.rot = num(a.rot ?? 0, -45, 45, 0);
          a.opacity = num(a.opacity ?? 1, 0.1, 1, 1);
        });
        if (typeof t.anim.customId !== 'string' || !t.anim.customId.trim()) {
          delete t.anim.customId;
        }
        if (Array.isArray(t.anim.keyframes)) {
          t.anim.keyframes = t.anim.keyframes
            .filter((k) => k && typeof k === 'object')
            .slice(0, 12)
            .map((k) => ({
              at: num(k.at ?? 0, 0, 1, 0),
              ...(k.scale !== undefined ? { scale: num(k.scale, 0.4, 2.5, 1) } : {}),
              ...(k.x !== undefined ? { x: num(k.x, -280, 280, 0) } : {}),
              ...(k.y !== undefined ? { y: num(k.y, -280, 280, 0) } : {}),
              ...(k.rot !== undefined ? { rot: num(k.rot, -45, 45, 0) } : {}),
              ...(k.opacity !== undefined ? { opacity: num(k.opacity, 0.05, 1, 1) } : {}),
              ...(k.ease && validEases.includes(k.ease) ? { ease: k.ease } : {}),
            }))
            .sort((a, b) => a.at - b.at);
          if (!t.anim.keyframes.length) delete t.anim.keyframes;
        }
        if (t.anim.pulse && typeof t.anim.pulse === 'object') {
          const p = t.anim.pulse;
          t.anim.pulse = {
            ...(p.freq !== undefined ? { freq: num(p.freq, 0.1, 6, 0.6) } : {}),
            ...(p.ampX !== undefined ? { ampX: num(p.ampX, 0, 120, 0) } : {}),
            ...(p.ampY !== undefined ? { ampY: num(p.ampY, 0, 120, 0) } : {}),
            ...(p.ampScale !== undefined ? { ampScale: num(p.ampScale, 0, 0.5, 0) } : {}),
            ...(p.ampRot !== undefined ? { ampRot: num(p.ampRot, 0, 25, 0) } : {}),
          };
        }
      }
      if (t.transition) {
        t.transition.sec = num(t.transition.sec ?? 0, 0, 0.9, 0);
        if (!['cut', 'fade', 'flash', 'slideLeft', 'zoom', 'wipeUp', 'custom'].includes(t.transition.type)) {
          t.transition.type = 'cut';
          fx++;
        }
        if (t.transition.type !== 'custom') {
          delete t.transition.customId;
        } else if (typeof t.transition.customId !== 'string' || !t.transition.customId.trim()) {
          t.transition.type = 'fade';
          delete t.transition.customId;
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
  st.size = num(st.size, 22, 64, 40);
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

  // Responsive, video-legible, spatial-safe overlay bounds
  const capY = st.y ?? 0.78;
  const hasCaps = project.captions.items.length > 0;
  const validKinds: OverlayKind[] = ['headline', 'editorial', 'lower3rd', 'pill', 'watermark'];
  const validAnims: OverlayAnim[] = ['springLand', 'maskSlide', 'kineticPop', 'glide', 'fade', 'none'];
  const { spans: trackSpans, total: totalTimeline } = computeTimeline(project);

  project.overlays = (Array.isArray(project.overlays) ? project.overlays : [])
    .filter((o) => o && typeof o === 'object')
    .slice(0, 32)
    .map((o, idx) => {
      const kind: OverlayKind = validKinds.includes(o.kind) ? o.kind : 'editorial';
      const anim: OverlayAnim = validAnims.includes(o.anim as OverlayAnim) ? (o.anim as OverlayAnim) : 'springLand';
      const isWm = kind === 'watermark';
      const text = String(o.text ?? '').slice(0, 120);
      const subtext = typeof o.subtext === 'string' && o.subtext.trim() ? o.subtext.trim().slice(0, 140) : undefined;
      const start = Math.max(0, Number(o.start) || 0);
      const rawEnd = Number(o.end);
      const readingSec = Math.max(2.0, Math.min(4.8, (text.split(/\s+/).filter(Boolean).length || 2) * 0.38 + 1.1));
      const defaultEnd = isWm ? Math.max(start + 2, totalTimeline || 8) : start + readingSec;
      const end = !isFinite(rawEnd) || rawEnd <= start ? defaultEnd : rawEnd;

      const defaultSize =
        kind === 'headline' ? 52 : kind === 'editorial' ? 38 : kind === 'lower3rd' ? 34 : isWm ? 22 : 32;
      const size = isWm ? num(o.size ?? defaultSize, 16, 44, defaultSize) : num(o.size ?? defaultSize, 28, 84, defaultSize);

      let x = num(o.x ?? 0.5, 0.1, 0.9, 0.5);
      let y = num(o.y ?? 0.16, 0.08, 0.9, 0.16);
      let color = /^#[0-9a-f]{3,8}$/i.test(o.color || '') ? o.color : '#FFFFFF';
      let bg = typeof o.bg === 'string' && o.bg ? o.bg : '#0F172A';

      const activeSpan = trackSpans.find((sp) => start >= sp.start && start < sp.end) || trackSpans[0];
      const activeNote = activeSpan?.track.asset ? project.notes?.[activeSpan.track.asset] : undefined;
      const hitsAvoid = Boolean(
        activeNote?.avoidRects?.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h)
      );
      const hitsCaption = hasCaps && Math.abs(y - capY) < 0.13;

      if (hitsAvoid || hitsCaption) {
        const alt = (activeNote?.freeRects || []).find(
          (r) => !hasCaps || Math.abs(r.centerY - capY) >= 0.14
        );
        if (alt) {
          x = num(alt.centerX, 0.14, 0.86, 0.5);
          y = num(alt.centerY, 0.1, 0.88, 0.16);
          if (!/^#[0-9a-f]{3,8}$/i.test(o.color || '')) color = alt.recommendedInk;
          fx++;
        } else if (hitsCaption) {
          y = capY > 0.5 ? Math.max(0.1, capY - 0.18) : Math.min(0.86, capY + 0.18);
          fx++;
        }
      }

      let responsive: OverlayItem['responsive'];
      if (o.responsive && typeof o.responsive === 'object') {
        const cleaned: NonNullable<OverlayItem['responsive']> = {};
        (['9:16', '4:5', '1:1', '16:9', '5:4'] as AspectRatio[]).forEach((rk) => {
          const slot = o.responsive?.[rk];
          if (slot && typeof slot === 'object') {
            cleaned[rk] = {
              ...(slot.x !== undefined ? { x: Number(num(slot.x, 0.1, 0.9, x).toFixed(3)) } : {}),
              ...(slot.y !== undefined ? { y: Number(num(slot.y, 0.08, 0.9, y).toFixed(3)) } : {}),
              ...(slot.size !== undefined ? { size: num(slot.size, 18, 84, size) } : {}),
              ...(slot.kind && validKinds.includes(slot.kind) ? { kind: slot.kind } : {}),
            };
          }
        });
        if (Object.keys(cleaned).length > 0) responsive = cleaned;
      }

      return {
        id: typeof o.id === 'string' && o.id ? o.id : `o_${idx + 1}`,
        kind,
        text,
        ...(subtext ? { subtext } : {}),
        x: Number(x.toFixed(3)),
        y: Number(y.toFixed(3)),
        start: Number(start.toFixed(2)),
        end: Number(end.toFixed(2)),
        size,
        color,
        bg,
        ...(typeof o.font === 'string' && o.font.trim() ? { font: o.font.trim().slice(0, 120) } : {}),
        anim,
        ...(responsive ? { responsive } : {}),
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
  if (!project.customAnims || typeof project.customAnims !== 'object' || Array.isArray(project.customAnims)) {
    project.customAnims = {};
  } else {
    for (const k in project.customAnims) {
      const a = project.customAnims[k];
      if (!a || typeof a !== 'object') {
        delete project.customAnims[k];
        continue;
      }
      project.customAnims[k] = sanitizeCustomAnimDef(k, a);
    }
  }
  if (!project.customTransitions || typeof project.customTransitions !== 'object' || Array.isArray(project.customTransitions)) {
    project.customTransitions = {};
  } else {
    for (const k in project.customTransitions) {
      const tr = project.customTransitions[k];
      if (!tr || typeof tr !== 'object') {
        delete project.customTransitions[k];
        continue;
      }
      project.customTransitions[k] = sanitizeCustomTransDef(k, tr);
    }
  }
  if (!project.audio || typeof project.audio !== 'object') project.audio = { voice: null, bgm: null };
  if (project.audio.voice && typeof project.audio.voice === 'object' && project.audio.voice.asset) {
    const v = project.audio.voice;
    const metaDur = assetMetaMap.get(v.asset)?.duration;
    const maxDur = Math.max(0.2, metaDur || Number(v.out) || 3600);
    const vIn = Number(num(v.in ?? 0, 0, Math.max(0, maxDur - 0.1), 0).toFixed(2));
    const vOut = Number(Math.max(vIn + 0.1, num(v.out ?? maxDur, 0.1, maxDur, maxDur)).toFixed(2));
    const fadeIn = Number(num(v.fadeIn ?? v.fade ?? 0.08, 0, 10, 0.08).toFixed(2));
    const fadeOut = Number(num(v.fadeOut ?? 0.12, 0, 10, 0.12).toFixed(2));
    project.audio.voice = {
      asset: v.asset,
      vol: Number(num(v.vol ?? 1, 0, 1.6, 1).toFixed(2)),
      offset: Number(num(v.offset ?? 0, 0, 600, 0).toFixed(2)),
      fade: fadeIn,
      fadeIn,
      fadeOut,
      in: vIn,
      out: vOut,
      speed: Number(num(v.speed ?? 1, 0.5, 2, 1).toFixed(2)),
      muted: Boolean(v.muted),
    };
  } else {
    project.audio.voice = null;
  }
  if (project.audio.bgm && typeof project.audio.bgm === 'object' && project.audio.bgm.asset) {
    const b = project.audio.bgm;
    const metaDur = assetMetaMap.get(b.asset)?.duration;
    const maxDur = Math.max(0.2, metaDur || Number(b.out) || 3600);
    const bIn = Number(num(b.in ?? 0, 0, Math.max(0, maxDur - 0.1), 0).toFixed(2));
    const bOut = Number(Math.max(bIn + 0.1, num(b.out ?? maxDur, 0.1, maxDur, maxDur)).toFixed(2));
    const fadeIn = Number(num(b.fadeIn ?? 0.25, 0, 10, 0.25).toFixed(2));
    const fadeOut = Number(num(b.fadeOut ?? 0.8, 0, 10, 0.8).toFixed(2));
    project.audio.bgm = {
      asset: b.asset,
      vol: Number(num(b.vol ?? 0.2, 0, 1, 0.2).toFixed(2)),
      duck: b.duck !== false,
      loop: b.loop !== false,
      offset: Number(num(b.offset ?? 0, 0, 600, 0).toFixed(2)),
      fadeIn,
      fadeOut,
      in: bIn,
      out: bOut,
      speed: Number(num(b.speed ?? 1, 0.5, 2, 1).toFixed(2)),
      muted: Boolean(b.muted),
    };
  } else {
    project.audio.bgm = null;
  }
  return { project, fixed: fx };
}

export function sanitizeCustomAnimDef(id: string, raw: Partial<CustomAnimDef>): CustomAnimDef {
  const clamp = (v: unknown, lo: number, hi: number, d: number) => {
    const n = Number(v);
    return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
  };
  const validEases: EaseMode[] = ['linear', 'easeIn', 'easeOut', 'easeInOut', 'spring', 'bounce', 'expoOut', 'expoIn'];
  const ease: EaseMode = validEases.includes(raw.ease as EaseMode) ? (raw.ease as EaseMode) : 'expoOut';
  const normFrame = (f?: Partial<CustomAnimDef['from']>) => ({
    scale: clamp(f?.scale ?? 1, 0.4, 2.5, 1),
    x: clamp(f?.x ?? 0, -280, 280, 0),
    y: clamp(f?.y ?? 0, -280, 280, 0),
    rot: clamp(f?.rot ?? 0, -45, 45, 0),
    opacity: clamp(f?.opacity ?? 1, 0.05, 1, 1),
  });
  const keyframes: AnimKeyframe[] | undefined = Array.isArray(raw.keyframes)
    ? raw.keyframes
        .filter((k) => k && typeof k === 'object')
        .slice(0, 12)
        .map((k) => ({
          at: clamp(k.at ?? 0, 0, 1, 0),
          ...(k.scale !== undefined ? { scale: clamp(k.scale, 0.4, 2.5, 1) } : {}),
          ...(k.x !== undefined ? { x: clamp(k.x, -280, 280, 0) } : {}),
          ...(k.y !== undefined ? { y: clamp(k.y, -280, 280, 0) } : {}),
          ...(k.rot !== undefined ? { rot: clamp(k.rot, -45, 45, 0) } : {}),
          ...(k.opacity !== undefined ? { opacity: clamp(k.opacity, 0.05, 1, 1) } : {}),
          ...(k.ease && validEases.includes(k.ease) ? { ease: k.ease } : {}),
        }))
        .sort((a, b) => a.at - b.at)
    : undefined;
  const pulse: AnimPulse | undefined =
    raw.pulse && typeof raw.pulse === 'object'
      ? {
          freq: clamp(raw.pulse.freq ?? 0.6, 0.1, 6, 0.6),
          ampX: clamp(raw.pulse.ampX ?? 0, 0, 120, 0),
          ampY: clamp(raw.pulse.ampY ?? 0, 0, 120, 0),
          ampScale: clamp(raw.pulse.ampScale ?? 0, 0, 0.5, 0),
          ampRot: clamp(raw.pulse.ampRot ?? 0, 0, 25, 0),
        }
      : undefined;
  return {
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 48) : id,
    ...(typeof raw.description === 'string' && raw.description.trim()
      ? { description: raw.description.trim().slice(0, 120) }
      : {}),
    ease,
    from: normFrame(raw.from),
    to: normFrame(raw.to),
    ...(keyframes && keyframes.length >= 2 ? { keyframes } : {}),
    ...(pulse ? { pulse } : {}),
  };
}

export function sanitizeCustomTransDef(id: string, raw: Partial<CustomTransDef>): CustomTransDef {
  const clamp = (v: unknown, lo: number, hi: number, d: number) => {
    const n = Number(v);
    return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
  };
  const validEases: EaseMode[] = ['linear', 'easeIn', 'easeOut', 'easeInOut', 'spring', 'bounce', 'expoOut', 'expoIn'];
  const validShapes: CustomTransShape[] = [
    'none',
    'wipeLeft',
    'wipeRight',
    'wipeUp',
    'wipeDown',
    'circleIris',
    'splitH',
    'splitV',
    'diagonal',
  ];
  const normSide = (s?: Partial<CustomTransDef['prev']>) =>
    s && typeof s === 'object'
      ? {
          ...(s.scale !== undefined ? { scale: clamp(s.scale, 0.4, 2.5, 1) } : {}),
          ...(s.x !== undefined ? { x: clamp(s.x, -320, 320, 0) } : {}),
          ...(s.y !== undefined ? { y: clamp(s.y, -320, 320, 0) } : {}),
          ...(s.rot !== undefined ? { rot: clamp(s.rot, -45, 45, 0) } : {}),
          ...(s.opacity !== undefined ? { opacity: clamp(s.opacity, 0, 1, 1) } : {}),
        }
      : undefined;

  return {
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 48) : id,
    ...(typeof raw.description === 'string' && raw.description.trim()
      ? { description: raw.description.trim().slice(0, 120) }
      : {}),
    sec: Number(clamp(raw.sec ?? 0.34, 0.1, 0.9, 0.34).toFixed(2)),
    ease: validEases.includes(raw.ease as EaseMode) ? (raw.ease as EaseMode) : 'expoOut',
    clipShape: validShapes.includes(raw.clipShape as CustomTransShape) ? (raw.clipShape as CustomTransShape) : 'none',
    ...(normSide(raw.prev) ? { prev: normSide(raw.prev) } : {}),
    ...(normSide(raw.next) ? { next: normSide(raw.next) } : {}),
    ...(typeof raw.flashColor === 'string' && /^#[0-9a-f]{3,8}$/i.test(raw.flashColor)
      ? { flashColor: raw.flashColor }
      : {}),
    ...(raw.flashPeak !== undefined ? { flashPeak: Number(clamp(raw.flashPeak, 0, 1, 0).toFixed(2)) } : {}),
  };
}

export function adaptProjectToRatio(
  rawProj: Project,
  targetRatio: AspectRatio,
  assetMetaMap: Map<string, AssetMeta>,
  opts: { fromRatio?: AspectRatio; smartFit?: boolean } = {}
): Project {
  const next = structuredClone(rawProj);
  const fromRatio = opts.fromRatio || next.meta.ratio || '9:16';
  const [fromW, fromH] = RATIOS[fromRatio] || [720, 1280];
  const [toW, toH] = RATIOS[targetRatio] || [720, 1280];
  next.meta.ratio = targetRatio;

  if (fromRatio === targetRatio) return next;

  const rx = toW / fromW;
  const ry = toH / fromH;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

  // Adapt tracks (motion offsets + optional smartFit when aspect ratios clash sharply)
  next.tracks = next.tracks.map((tr) => {
    if (tr.anim) {
      if (tr.anim.from) {
        tr.anim.from.x = Math.round(clamp(tr.anim.from.x * rx, -280, 280));
        tr.anim.from.y = Math.round(clamp(tr.anim.from.y * ry, -280, 280));
      }
      if (tr.anim.to) {
        tr.anim.to.x = Math.round(clamp(tr.anim.to.x * rx, -280, 280));
        tr.anim.to.y = Math.round(clamp(tr.anim.to.y * ry, -280, 280));
      }
      if (Array.isArray(tr.anim.keyframes)) {
        tr.anim.keyframes = tr.anim.keyframes.map((k) => ({
          ...k,
          ...(k.x !== undefined ? { x: Math.round(clamp(k.x * rx, -280, 280)) } : {}),
          ...(k.y !== undefined ? { y: Math.round(clamp(k.y * ry, -280, 280)) } : {}),
        }));
      }
    }
    if (opts.smartFit && tr.type !== 'card' && tr.asset) {
      const m = assetMetaMap.get(tr.asset);
      if (m && m.width > 0 && m.height > 0) {
        const assetAsp = m.width / m.height;
        const targetAsp = toW / toH;
        const mismatch = Math.max(assetAsp / targetAsp, targetAsp / assetAsp);
        if (mismatch > 1.95 && tr.fit === 'cover') {
          tr.fit = 'contain-blur';
        } else if (mismatch <= 1.45 && tr.fit === 'contain-blur' && next.meta.fill !== false) {
          tr.fit = 'cover';
        }
      }
    }
    return tr;
  });

  // Adapt captions responsively
  const isTargetLandscape = toW > toH * 1.15;
  const isFromLandscape = fromW > fromH * 1.15;
  if (isTargetLandscape && !isFromLandscape) {
    next.captions.style.y = Number(clamp(Math.max(0.81, next.captions.style.y || 0.78), 0.1, 0.88).toFixed(2));
    next.captions.style.size = Math.round(clamp((next.captions.style.size || 40) * 0.9, 28, 46));
  } else if (!isTargetLandscape && isFromLandscape) {
    next.captions.style.y = Number(clamp(Math.min(0.8, next.captions.style.y || 0.84), 0.1, 0.86).toFixed(2));
    next.captions.style.size = Math.round(clamp((next.captions.style.size || 38) * 1.08, 32, 52));
  }

  // Adapt overlays cleanly to new canvas proportions + avoid caption band
  const capY = next.captions.style.y ?? 0.78;
  const hasCaps = next.captions.items.length > 0;
  next.overlays = next.overlays.map((ov) => {
    const presetSlot = ov.responsive?.[targetRatio];
    let nx = presetSlot?.x ?? ov.x;
    let ny = presetSlot?.y ?? ov.y;
    let nSize = presetSlot?.size ?? ov.size;
    const nKind = presetSlot?.kind ?? ov.kind;

    if (!presetSlot) {
      if (toH < fromH) {
        nSize = Math.round(clamp(nSize * 0.88, nKind === 'watermark' ? 16 : 28, 72));
      } else if (toH > fromH) {
        nSize = Math.round(clamp(nSize * 1.08, nKind === 'watermark' ? 18 : 30, 80));
      }
      // Keep edge-anchored items cleanly inside target margins
      nx = Number(clamp(nx, isTargetLandscape ? 0.12 : 0.14, isTargetLandscape ? 0.88 : 0.86).toFixed(3));
      ny = Number(clamp(ny, isTargetLandscape ? 0.11 : 0.1, 0.87).toFixed(3));
      if (hasCaps && Math.abs(ny - capY) < 0.16) {
        ny = capY > 0.5 ? Number(Math.max(0.12, capY - 0.22).toFixed(2)) : Number(Math.min(0.84, capY + 0.22).toFixed(2));
      }
    }

    return {
      ...ov,
      kind: nKind,
      x: nx,
      y: ny,
      size: nSize,
    };
  });

  return next;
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
      if (op === 'upsert_custom_anim' && o.id) tags.push('Anim: ' + String(o.id));
      if (op === 'upsert_custom_trans' && o.id) tags.push('Transition: ' + String(o.id));
    }
  }
  const labels: Record<string, (n: number) => string> = {
    add_track: (n) => `Added ${n} clip${n > 1 ? 's' : ''}`,
    update_track: (n) => `Edited ${n} clip${n > 1 ? 's' : ''}`,
    split_track: (n) => `Split ${n} clip${n > 1 ? 's' : ''}`,
    duplicate_track: (n) => `Duplicated ${n}`,
    delete_track: (n) => `Removed ${n}`,
    reorder_tracks: () => 'Reordered',
    set_captions: () => 'Captions',
    set_overlays: () => 'Overlays',
    add_overlay: (n) => `Added ${n} overlay${n > 1 ? 's' : ''}`,
    update_overlay: (n) => `Edited ${n} overlay${n > 1 ? 's' : ''}`,
    delete_overlay: () => 'Removed overlay',
    set_audio: () => 'Audio',
    patch_meta: () => 'Settings',
    adapt_ratio: () => 'Responsive Ratio',
  };
  Object.keys(counts).forEach((k) => {
    if (labels[k]) tags.unshift(labels[k](counts[k]));
  });
  return tags;
}

function parseScratchpad(raw: unknown): AiScratchpad | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const s = raw as Record<string, unknown>;
  const inspect = typeof s.inspect === 'string' ? s.inspect.trim().slice(0, 420) : '';
  const plan = typeof s.plan === 'string' ? s.plan.trim().slice(0, 420) : '';
  const critique = typeof s.critique === 'string' ? s.critique.trim().slice(0, 420) : '';
  if (!inspect && !plan && !critique) return undefined;
  return { inspect, plan, critique };
}

function parseTweakables(raw: unknown): AiTweakParam[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: AiTweakParam[] = [];
  for (const item of raw.slice(0, 5)) {
    if (!item || typeof item !== 'object') continue;
    const it = item as Record<string, unknown>;
    const min = Number(it.min);
    const max = Number(it.max);
    const value = Number(it.value);
    const step = Number(it.step) || 0.05;
    if (!isFinite(min) || !isFinite(max) || !isFinite(value) || max <= min) continue;
    const target = ['anim', 'trans', 'fx', 'overlay', 'track'].includes(String(it.target))
      ? (String(it.target) as AiTweakParam['target'])
      : 'anim';
    out.push({
      key: String(it.key || it.field || out.length),
      label: String(it.label || it.field || 'Parameter').slice(0, 28),
      min,
      max,
      step: Math.max(0.01, step),
      value: Math.max(min, Math.min(max, value)),
      target,
      ...(typeof it.id === 'string' ? { id: it.id } : {}),
      field: String(it.field || 'scale'),
    });
  }
  return out.length ? out : undefined;
}

export function applyTweakParamToProject(
  proj: Project,
  animVault: Record<string, CustomAnimDef>,
  transVault: Record<string, CustomTransDef>,
  fxVault: Record<string, CustomFxDef>,
  param: AiTweakParam,
  val: number
): {
  project: Project;
  animVault: Record<string, CustomAnimDef>;
  transVault: Record<string, CustomTransDef>;
  fxVault: Record<string, CustomFxDef>;
} {
  const nextProj = structuredClone(proj);
  const nextAnim = structuredClone(animVault);
  const nextTrans = structuredClone(transVault);
  const nextFx = structuredClone(fxVault);

  const setNested = (obj: Record<string, unknown>, path: string, v: number) => {
    const parts = path.split('.');
    let cur: Record<string, unknown> = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
      cur = cur[parts[i]] as Record<string, unknown>;
    }
    cur[parts[parts.length - 1]] = v;
  };

  if (param.target === 'anim') {
    const id = param.id || Object.keys(nextProj.customAnims || {})[0];
    if (id && (nextProj.customAnims?.[id] || nextAnim[id])) {
      const def = structuredClone(nextProj.customAnims?.[id] || nextAnim[id]);
      setNested(def as unknown as Record<string, unknown>, param.field, val);
      nextProj.customAnims = nextProj.customAnims || {};
      nextProj.customAnims[id] = def;
      nextAnim[id] = def;
    } else if (nextProj.tracks[0]?.anim) {
      setNested(nextProj.tracks[0].anim as unknown as Record<string, unknown>, param.field, val);
    }
  } else if (param.target === 'trans') {
    const id = param.id || Object.keys(nextProj.customTransitions || {})[0];
    if (id && (nextProj.customTransitions?.[id] || nextTrans[id])) {
      const def = structuredClone(nextProj.customTransitions?.[id] || nextTrans[id]);
      setNested(def as unknown as Record<string, unknown>, param.field, val);
      nextProj.customTransitions = nextProj.customTransitions || {};
      nextProj.customTransitions[id] = def;
      nextTrans[id] = def;
      nextProj.tracks.forEach((t) => {
        if (t.transition?.type === 'custom' && t.transition.customId === id && param.field === 'sec') {
          t.transition.sec = val;
        }
      });
    } else {
      const t = nextProj.tracks.find((x) => x.id === param.id) || nextProj.tracks[1] || nextProj.tracks[0];
      if (t?.transition && param.field === 'sec') t.transition.sec = val;
    }
  } else if (param.target === 'fx') {
    const id = param.id || Object.keys(nextProj.customFx || {})[0];
    const pName = param.field.replace(/^params\./, '');
    if (id) {
      if (nextProj.customFx?.[id]) nextProj.customFx[id].params[pName] = val;
      if (nextFx[id]) nextFx[id].params[pName] = val;
      nextProj.tracks.forEach((t) => {
        const inst = (t.fx || []).find((f) => f.id === id);
        if (inst) inst.params[pName] = val;
      });
    }
  } else if (param.target === 'overlay') {
    const ov = nextProj.overlays.find((o) => o.id === param.id) || nextProj.overlays[0];
    if (ov) setNested(ov as unknown as Record<string, unknown>, param.field, val);
  } else if (param.target === 'track') {
    const tr = nextProj.tracks.find((t) => t.id === param.id) || nextProj.tracks[0];
    if (tr) setNested(tr as unknown as Record<string, unknown>, param.field, val);
  }

  return { project: nextProj, animVault: nextAnim, transVault: nextTrans, fxVault: nextFx };
}

export function applyAiOps(
  raw: string,
  current: Project,
  assetMetaMap: Map<string, AssetMeta>,
  fxVault: Record<string, CustomFxDef>,
  animVault: Record<string, CustomAnimDef> = {},
  transVault: Record<string, CustomTransDef> = {}
): {
  project: Project;
  nextVault: Record<string, CustomFxDef>;
  nextAnimVault: Record<string, CustomAnimDef>;
  nextTransVault: Record<string, CustomTransDef>;
  summary: string;
  scratchpad?: AiScratchpad;
  tags: string[];
  fixed: number;
  opsCount: number;
  hasMutations: boolean;
  focusSpan: FocusSpan;
  proposalMeta: Omit<AiProposalData, 'raw' | 'stagedProject' | 'stagedFxVault' | 'stagedAnimVault' | 'stagedTransVault'>;
} {
  const data = extractJsonPayload(raw);
  const tags = describeOps(data);
  const opsCount = Array.isArray(data.ops) ? data.ops.length : 0;
  const scratchpad = parseScratchpad(data.scratchpad);
  let sum = typeof data.summary === 'string' ? data.summary : 'Applied AI edits';
  let next = structuredClone(current);
  const nextVault = structuredClone(fxVault);
  const nextAnimVault = structuredClone(animVault);
  const nextTransVault = structuredClone(transVault);
  const touchedIds: string[] = [];
  const transitionTouchedIds: string[] = [];
  const createdCustomAnims: string[] = [];
  const createdCustomTransitions: string[] = [];
  const createdCustomFx: string[] = [];
  let touchedCustomFxId: string | null = null;
  let captionWindow: { start: number; end: number } | null = null;
  let overlayWindow: { start: number; end: number } | null = null;

  if (data.v === 1 && Array.isArray(data.tracks)) {
    next = Object.assign(emptyProject(), data as unknown as Project);
  } else if (Array.isArray(data.ops)) {
    const RESERVED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
    for (const op of data.ops as Array<Record<string, unknown>>) {
      // Reserved ids would pollute plain-object maps (customFx/customAnims).
      if (typeof op.id === 'string' && RESERVED_KEYS.has(op.id.trim())) continue;
      if (op.op === 'patch_meta' && op.patch && typeof op.patch === 'object') {
        const patch = Object.fromEntries(
          Object.entries(op.patch as Record<string, unknown>).filter(([k]) => !RESERVED_KEYS.has(k))
        ) as Record<string, unknown>;
        const prevRatio = next.meta.ratio;
        const newRatio = patch.ratio as AspectRatio | undefined;
        Object.assign(next.meta, patch);
        if (newRatio && RATIOS[newRatio] && newRatio !== prevRatio && patch.reflow !== false) {
          next = adaptProjectToRatio(next, newRatio, assetMetaMap, { fromRatio: prevRatio, smartFit: true });
        }
      } else if (op.op === 'adapt_ratio' && typeof op.ratio === 'string' && RATIOS[op.ratio as AspectRatio]) {
        next = adaptProjectToRatio(next, op.ratio as AspectRatio, assetMetaMap, {
          fromRatio: next.meta.ratio,
          smartFit: op.smartFit !== false,
        });
      } else if (op.op === 'add_track' && op.track && typeof op.track === 'object') {
        const trackIn = op.track as Partial<Track>;
        if (trackIn.type !== 'card' && (!trackIn.asset || !assetMetaMap.has(trackIn.asset))) {
          throw new Error(`Unknown asset: ${trackIn.asset}`);
        }
        const tr = {
          fit: 'cover',
          look: 'none',
          brightness: 0,
          contrast: 0,
          transition: { type: 'cut', sec: 0 },
          fx: [],
          id: 't_' + Math.random().toString(36).slice(2, 7),
          ...trackIn,
        } as Track;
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
            ease: (a.ease as Track['anim']['ease']) || tr.anim?.ease || 'expoOut',
            from: { ...(tr.anim?.from || {}), ...((a.from as object) || {}) } as Track['anim']['from'],
            to: { ...(tr.anim?.to || {}), ...((a.to as object) || {}) } as Track['anim']['to'],
            ...(typeof a.customId === 'string' ? { customId: a.customId } : tr.anim?.customId ? { customId: tr.anim.customId } : {}),
            ...(Array.isArray(a.keyframes) ? { keyframes: a.keyframes as AnimKeyframe[] } : tr.anim?.keyframes ? { keyframes: tr.anim.keyframes } : {}),
            ...(a.pulse && typeof a.pulse === 'object' ? { pulse: a.pulse as AnimPulse } : tr.anim?.pulse ? { pulse: tr.anim.pulse } : {}),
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
          if (k === '__proto__' || k === 'constructor' || k === 'prototype') return; // proto-pollution guard
          if (k !== 'anim' && k !== 'transition' && k !== 'card') {
            (tr as unknown as Record<string, unknown>)[k] = v;
          }
        });
      } else if (op.op === 'split_track' && typeof op.id === 'string') {
        const idx = next.tracks.findIndex((t) => t.id === op.id);
        if (idx < 0) continue;
        const tr = next.tracks[idx];
        const dur = getTrackDuration(tr);
        const off = Number(op.atSec);
        if (isFinite(off) && off > 0.15 && off < dur - 0.15) {
          const rt = structuredClone(tr);
          rt.id = 't_' + Math.random().toString(36).slice(2, 7);
          rt.label = `${tr.label || 'Clip'} (2)`;
          rt.transition = { type: 'cut', sec: 0 };
          if (tr.type === 'video') {
            const cutSource = (tr.in || 0) + off * (tr.speed || 1);
            rt.in = Number(cutSource.toFixed(2));
            tr.out = Number(cutSource.toFixed(2));
          } else {
            rt.duration = Number((dur - off).toFixed(2));
            tr.duration = Number(off.toFixed(2));
          }
          next.tracks.splice(idx + 1, 0, rt);
          touchedIds.push(tr.id, rt.id);
        }
      } else if (op.op === 'duplicate_track' && typeof op.id === 'string') {
        const idx = next.tracks.findIndex((t) => t.id === op.id);
        if (idx < 0) continue;
        const copy = structuredClone(next.tracks[idx]);
        copy.id = 't_' + Math.random().toString(36).slice(2, 7);
        copy.label = `${copy.label || 'Clip'} copy`;
        const targetIdx =
          typeof op.index === 'number' ? Math.max(0, Math.min(next.tracks.length, op.index)) : idx + 1;
        next.tracks.splice(targetIdx, 0, copy);
        touchedIds.push(copy.id);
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
          // Cap + reduce (never spread): an imported 100k-item array must not
          // blow the call stack or freeze the tab.
          next.captions.items = (op.items as CaptionItem[]).slice(0, 500);
          if (next.captions.items.length) {
            captionWindow = {
              start: next.captions.items.reduce((m, c) => Math.min(m, Number(c.start) || 0), Infinity),
              end: next.captions.items.reduce((m, c) => Math.max(m, Number(c.end) || 2), -Infinity),
            };
          }
        }
      } else if (op.op === 'set_overlays' && Array.isArray(op.items)) {
        next.overlays = (op.items as Project['overlays']).slice(0, 500);
        if (next.overlays.length) {
          overlayWindow = {
            start: next.overlays.reduce((m, o) => Math.min(m, Number(o.start) || 0), Infinity),
            end: next.overlays.reduce((m, o) => Math.max(m, Number(o.end) || 3), -Infinity),
          };
        }
      } else if (op.op === 'add_overlay' && op.item && typeof op.item === 'object') {
        const item = { id: 'o_' + Math.random().toString(36).slice(2, 7), ...(op.item as object) } as OverlayItem;
        next.overlays.push(item);
        overlayWindow = { start: Number(item.start) || 0, end: Number(item.end) || 3 };
      } else if (op.op === 'update_overlay' && typeof op.id === 'string' && op.patch && typeof op.patch === 'object') {
        const ov = next.overlays.find((o) => o.id === op.id);
        if (ov) {
          const safePatch = Object.fromEntries(
            Object.entries(op.patch as Record<string, unknown>).filter(
              ([k]) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype'
            )
          );
          Object.assign(ov, safePatch);
          overlayWindow = { start: Number(ov.start) || 0, end: Number(ov.end) || 3 };
        }
      } else if (op.op === 'delete_overlay' && typeof op.id === 'string') {
        next.overlays = next.overlays.filter((o) => o.id !== op.id);
      } else if (op.op === 'set_audio') {
        if (op.voice === null) {
          next.audio.voice = null;
        } else if (op.voice && typeof op.voice === 'object') {
          const vp = op.voice as Record<string, unknown>;
          const assetId = typeof vp.asset === 'string' ? vp.asset : next.audio.voice?.asset;
          const meta = assetId ? assetMetaMap.get(assetId) : undefined;
          if (next.audio.voice) {
            if (typeof vp.asset === 'string' && (!meta || meta.type !== 'audio')) {
              throw new Error(`Unknown audio asset: ${vp.asset}`);
            }
            next.audio.voice = { ...next.audio.voice, ...(vp as object) };
          } else if (meta && meta.type === 'audio') {
            next.audio.voice = {
              asset: meta.id,
              vol: 1,
              offset: 0,
              fade: 0.08,
              fadeIn: 0.08,
              fadeOut: 0.15,
              in: 0,
              out: Number((meta.duration || 10).toFixed(2)),
              speed: 1,
              muted: false,
              ...(vp as object),
            };
          }
        }
        if (op.bgm === null) {
          next.audio.bgm = null;
        } else if (op.bgm && typeof op.bgm === 'object') {
          const bp = op.bgm as Record<string, unknown>;
          const assetId = typeof bp.asset === 'string' ? bp.asset : next.audio.bgm?.asset;
          const meta = assetId ? assetMetaMap.get(assetId) : undefined;
          if (next.audio.bgm) {
            if (typeof bp.asset === 'string' && (!meta || meta.type !== 'audio')) {
              throw new Error(`Unknown audio asset: ${bp.asset}`);
            }
            next.audio.bgm = { ...next.audio.bgm, ...(bp as object) };
          } else if (meta && meta.type === 'audio') {
            next.audio.bgm = {
              asset: meta.id,
              vol: 0.2,
              duck: true,
              loop: true,
              offset: 0,
              fadeIn: 0.25,
              fadeOut: 0.8,
              in: 0,
              out: Number((meta.duration || 30).toFixed(2)),
              speed: 1,
              muted: false,
              ...(bp as object),
            };
          }
        }
      } else if (op.op === 'upsert_custom_anim' && typeof op.id === 'string' && op.def && typeof op.def === 'object') {
        const cleanId = op.id.trim();
        if (cleanId) {
          const def = sanitizeCustomAnimDef(cleanId, op.def as Partial<CustomAnimDef>);
          next.customAnims = next.customAnims || {};
          next.customAnims[cleanId] = def;
          nextAnimVault[cleanId] = def;
          createdCustomAnims.push(cleanId);
        }
      } else if (op.op === 'upsert_custom_trans' && typeof op.id === 'string' && op.def && typeof op.def === 'object') {
        const cleanId = op.id.trim();
        if (cleanId) {
          const def = sanitizeCustomTransDef(cleanId, op.def as Partial<CustomTransDef>);
          next.customTransitions = next.customTransitions || {};
          next.customTransitions[cleanId] = def;
          nextTransVault[cleanId] = def;
          createdCustomTransitions.push(cleanId);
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
          createdCustomFx.push(op.id);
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
    createdCustomFx.push(id);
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

  const choices = Array.isArray(data.choices)
    ? (data.choices as unknown[]).filter((c): c is string => typeof c === 'string' && c.trim().length > 0).slice(0, 4)
    : undefined;
  const question = typeof data.question === 'string' && data.question.trim() ? data.question.trim().slice(0, 180) : undefined;
  const tweakables = parseTweakables(data.tweakables);
  const previewKind = ['anim', 'transition', 'fx', 'scene'].includes(String(data.previewKind))
    ? (String(data.previewKind) as AiProposalData['previewKind'])
    : createdCustomTransitions.length
    ? 'transition'
    : createdCustomAnims.length
    ? 'anim'
    : createdCustomFx.length
    ? 'fx'
    : 'scene';

  const hasMutations =
    (data.v === 1 && Array.isArray(data.tracks)) ||
    opsCount > 0 ||
    typeof data.code === 'string' ||
    createdCustomAnims.length > 0 ||
    createdCustomTransitions.length > 0 ||
    createdCustomFx.length > 0;

  return {
    project: sanitized,
    nextVault,
    nextAnimVault,
    nextTransVault,
    summary: sum,
    scratchpad,
    tags,
    fixed,
    opsCount,
    hasMutations,
    focusSpan,
    proposalMeta: {
      mode: data.mode === 'proposal' ? 'proposal' : 'apply',
      previewKind,
      ...(question ? { question } : {}),
      ...(choices?.length ? { choices } : {}),
      ...(tweakables ? { tweakables } : {}),
      ...(createdCustomAnims.length ? { createdCustomAnims } : {}),
      ...(createdCustomTransitions.length ? { createdCustomTransitions } : {}),
      ...(createdCustomFx.length ? { createdCustomFx } : {}),
    },
  };
}

export function buildSamplePreviewProject(
  stagedProj: Project,
  animVault: Record<string, CustomAnimDef>,
  transVault: Record<string, CustomTransDef>,
  fxVault: Record<string, CustomFxDef>,
  proposalMeta: Omit<AiProposalData, 'raw' | 'stagedProject' | 'stagedFxVault' | 'stagedAnimVault' | 'stagedTransVault'>
): { sampleProject: Project; sampleSpan: FocusSpan } {
  const { spans, total } = computeTimeline(stagedProj);
  if (spans.length > 0) {
    // Timeline already has tracks; if AI created a custom trans without applying it to a seam, attach to track[1] in preview
    const copy = structuredClone(stagedProj);
    const createdTrans = proposalMeta.createdCustomTransitions?.[0];
    const createdAnim = proposalMeta.createdCustomAnims?.[0];
    const createdFx = proposalMeta.createdCustomFx?.[0];
    if (createdAnim && !copy.tracks.some((t) => t.anim?.customId === createdAnim)) {
      const def = copy.customAnims?.[createdAnim] || animVault[createdAnim];
      if (def) {
        copy.tracks[0].anim = {
          ease: def.ease,
          from: structuredClone(def.from),
          to: structuredClone(def.to),
          customId: createdAnim,
          ...(def.keyframes ? { keyframes: structuredClone(def.keyframes) } : {}),
          ...(def.pulse ? { pulse: structuredClone(def.pulse) } : {}),
        };
      }
    }
    if (createdTrans && !copy.tracks.some((t) => t.transition?.customId === createdTrans)) {
      const def = copy.customTransitions?.[createdTrans] || transVault[createdTrans];
      if (def) {
        if (copy.tracks.length < 2) {
          copy.tracks.push({
            id: 'sample_b',
            type: 'card',
            label: 'Scene B',
            duration: 2.0,
            fit: 'cover',
            look: 'none',
            brightness: 0,
            contrast: 0,
            anim: { ease: 'expoOut', from: { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 }, to: { scale: 1.06, x: 0, y: 0, rot: 0, opacity: 1 } },
            transition: { type: 'custom', sec: def.sec, customId: createdTrans },
            fx: [],
            card: { headline: 'SAMPLE\nTRANSITION', subtext: def.name, badge: 'PREVIEW', bg1: '#0F172A', bg2: '#2563EB', accent: '#38BDF8', textColor: '#FFFFFF', layout: 'center' },
          });
        } else {
          copy.tracks[1].transition = { type: 'custom', sec: def.sec, customId: createdTrans };
        }
      }
    }
    if (createdFx && !copy.tracks.some((t) => (t.fx || []).some((f) => f.id === createdFx))) {
      const def = copy.customFx?.[createdFx] || fxVault[createdFx];
      if (def) copy.tracks[0].fx = [...(copy.tracks[0].fx || []), { id: createdFx, params: structuredClone(def.params) }];
    }
    const re = computeTimeline(copy);
    return {
      sampleProject: copy,
      sampleSpan: { start: 0, end: Math.min(Math.max(1.5, total), re.total || 4), label: 'Sample Preview' },
    };
  }

  // Empty timeline -> synthesize a crisp 2-scene kinetic sample stage
  const sample = structuredClone(stagedProj);
  const animId = proposalMeta.createdCustomAnims?.[0];
  const transId = proposalMeta.createdCustomTransitions?.[0];
  const fxId = proposalMeta.createdCustomFx?.[0];
  const animDef = animId ? sample.customAnims?.[animId] || animVault[animId] : undefined;
  const transDef = transId ? sample.customTransitions?.[transId] || transVault[transId] : undefined;
  const fxDef = fxId ? sample.customFx?.[fxId] || fxVault[fxId] : undefined;

  const baseAnim = animDef
    ? {
        ease: animDef.ease,
        from: structuredClone(animDef.from),
        to: structuredClone(animDef.to),
        customId: animId,
        ...(animDef.keyframes ? { keyframes: structuredClone(animDef.keyframes) } : {}),
        ...(animDef.pulse ? { pulse: structuredClone(animDef.pulse) } : {}),
      }
    : { ease: 'expoOut' as EaseMode, ...structuredClone(ANIM_PRESETS.zoomIn) };

  sample.tracks = [
    {
      id: 'sample_1',
      type: 'card',
      label: animDef?.name || fxId || 'Sample 1',
      duration: 2.2,
      fit: 'cover',
      look: 'none',
      brightness: 0,
      contrast: 0,
      anim: baseAnim,
      transition: { type: 'cut', sec: 0 },
      fx: fxId && fxDef ? [{ id: fxId, params: structuredClone(fxDef.params) }] : [],
      card: {
        headline: animDef?.name || (fxId ? fxId.toUpperCase() : 'SAMPLE SCENE'),
        subtext: animDef?.description || (fxId ? 'Custom Canvas2D Effect' : 'Interactive Motion Preview'),
        badge: 'SAMPLE',
        bg1: '#070B19',
        bg2: '#1E3A8A',
        accent: '#38BDF8',
        textColor: '#FFFFFF',
        layout: 'center',
      },
    },
    {
      id: 'sample_2',
      type: 'card',
      label: transDef?.name || 'Sample 2',
      duration: 2.0,
      fit: 'cover',
      look: 'none',
      brightness: 0,
      contrast: 0,
      anim: baseAnim,
      transition: transId && transDef ? { type: 'custom', sec: transDef.sec, customId: transId } : { type: 'fade', sec: 0.3 },
      fx: fxId && fxDef ? [{ id: fxId, params: structuredClone(fxDef.params) }] : [],
      card: {
        headline: transDef?.name || 'SCENE TWO',
        subtext: transDef?.description || 'Approve to save to your library',
        badge: transDef ? 'TRANSITION' : 'SCENE 2',
        bg1: '#111827',
        bg2: '#312E81',
        accent: '#F59E0B',
        textColor: '#FFFFFF',
        layout: 'center',
      },
    },
  ];
  return {
    sampleProject: sample,
    sampleSpan: { start: 0, end: 4.2, label: animDef?.name || transDef?.name || fxId || 'Sample' },
  };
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
    if (note.freeRects && note.freeRects.length > 0) {
      note.freeRects.slice(0, 3).forEach((fr, idx) => {
        cleanSpotCounts[fr.zone] = (cleanSpotCounts[fr.zone] || 0) + (3 - idx);
        if (fr.recommendedInk === '#0F172A') whiteSpaceSet.add(fr.zone);
      });
    } else {
      (note.safeZones || []).forEach((z) => {
        cleanSpotCounts[z] = (cleanSpotCounts[z] || 0) + 1;
      });
    }
    if (note.whiteSpace?.hasWhiteSpace) {
      note.whiteSpace.cleanZones.forEach((z) => whiteSpaceSet.add(z));
      if (note.whiteSpace.recommendedInk === '#0F172A') darkInkVotes++;
    }
  }

  const ovList = project.overlays || [];
  ovList.forEach((ov, idx) => {
    if (activeCount > 0 && Math.abs(ov.y - capY) < 0.13) {
      warnings.push(`"${ov.text || `Overlay ${idx + 1}`}" is close to caption band`);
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
): { x: number; y: number; color: string; bg: string; zone?: string; needsScrim?: boolean } {
  const { spans } = computeTimeline(project);
  const sp = spans.find((s) => timeSec >= s.start && timeSec <= s.end) || spans[0];
  const note = sp?.track.asset ? project.notes?.[sp.track.asset] : undefined;
  const capY = project.captions.style?.y ?? 0.78;
  const hasCaps = (project.captions.items || []).length > 0;

  const activeOverlays = (project.overlays || []).filter(
    (o) => timeSec >= (o.start ?? 0) - 0.15 && timeSec <= (o.end ?? 999) + 0.15
  );

  // Rank freeRects first when available
  const rankedFree = (note?.freeRects || []).filter((r) => {
    if (hasCaps && Math.abs(r.centerY - capY) < 0.14) return false;
    return !activeOverlays.some((o) => Math.abs(o.x - r.centerX) < 0.24 && Math.abs(o.y - r.centerY) < 0.11);
  });

  if (rankedFree.length > 0) {
    const pick = rankedFree[0];
    return {
      x: Number(Math.max(0.14, Math.min(0.86, pick.centerX)).toFixed(2)),
      y: Number(Math.max(0.1, Math.min(0.86, pick.centerY)).toFixed(2)),
      color: pick.recommendedInk,
      bg: pick.recommendedInk === '#0F172A' ? '#F8FAFC' : '#0F172A',
      zone: pick.zone,
      needsScrim: pick.needsScrim,
    };
  }

  let x = note?.bestOverlayPoint?.x ?? 0.5;
  let y = note?.bestOverlayPoint?.y ?? (capY > 0.5 ? 0.14 : 0.84);

  if (hasCaps && Math.abs(y - capY) < 0.14) {
    y = capY > 0.5 ? 0.14 : 0.84;
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const clash = activeOverlays.some((o) => Math.abs(o.x - x) < 0.24 && Math.abs(o.y - y) < 0.11);
    if (!clash) break;
    y = y + 0.12 <= 0.86 ? Number((y + 0.12).toFixed(2)) : Math.max(0.1, Number((y - 0.12).toFixed(2)));
  }

  const ink = note?.whiteSpace?.recommendedInk || '#FFFFFF';
  return {
    x: Number(Math.max(0.14, Math.min(0.86, x)).toFixed(2)),
    y: Number(Math.max(0.1, Math.min(0.86, y)).toFixed(2)),
    color: ink,
    bg: ink === '#0F172A' ? '#F8FAFC' : '#0F172A',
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
  availableCustomFx?: string[];
  availableCustomAnims?: string[];
  availableCustomTransitions?: string[];
}

function projectRectToRatio(
  r: { x: number; y: number; w: number; h: number },
  srcW: number,
  srcH: number,
  cw: number,
  ch: number,
  fit: Track['fit']
): { x: number; y: number; w: number; h: number } | null {
  if (!srcW || !srcH || fit === 'contain' || fit === 'contain-blur') return r;
  const srcAsp = srcW / srcH;
  const dstAsp = cw / ch;
  if (Math.abs(srcAsp - dstAsp) < 0.04) return r;
  let vx1 = 0;
  let vy1 = 0;
  let vw = 1;
  let vh = 1;
  if (srcAsp > dstAsp) {
    vw = dstAsp / srcAsp;
    vx1 = (1 - vw) / 2;
  } else {
    vh = srcAsp / dstAsp;
    vy1 = (1 - vh) / 2;
  }
  const ix1 = Math.max(vx1, r.x);
  const iy1 = Math.max(vy1, r.y);
  const ix2 = Math.min(vx1 + vw, r.x + r.w);
  const iy2 = Math.min(vy1 + vh, r.y + r.h);
  if (ix2 <= ix1 + 0.03 || iy2 <= iy1 + 0.03) return null;
  return {
    x: Number(((ix1 - vx1) / vw).toFixed(2)),
    y: Number(((iy1 - vy1) / vh).toFixed(2)),
    w: Number(((ix2 - ix1) / vw).toFixed(2)),
    h: Number(((iy2 - iy1) / vh).toFixed(2)),
  };
}

export function buildCompactBrief(
  project: Project,
  assetMetaMap: Map<string, AssetMeta>,
  options: boolean | CompactBriefOptions = true
): string {
  const opts: CompactBriefOptions = typeof options === 'boolean' ? { includeSkill: options } : options;
  const includeSkill = opts.includeSkill ?? true;
  const [cw, ch] = RATIOS[project.meta.ratio || '9:16'];
  const canvasAsp = cw / ch;
  const orientation = cw > ch * 1.15 ? 'landscape' : ch > cw * 1.15 ? 'portrait' : 'square';

  const assets = Array.from(assetMetaMap.values()).map((a) => ({
    id: a.id,
    type: a.type,
    name: a.name,
    width: a.width,
    height: a.height,
    duration: Number((a.duration || 0).toFixed(2)),
  }));

  const cropWarnings: Array<{ trackId: string; asset: string; mismatch: number; tip: string }> = [];
  for (const tr of project.tracks) {
    if (tr.type === 'card' || !tr.asset) continue;
    const m = assetMetaMap.get(tr.asset);
    if (!m || !m.width || !m.height) continue;
    const mismatch = Math.max((m.width / m.height) / canvasAsp, canvasAsp / (m.width / m.height));
    if (mismatch > 1.85 && (tr.fit || 'cover') === 'cover') {
      cropWarnings.push({
        trackId: tr.id,
        asset: m.name,
        mismatch: Number(mismatch.toFixed(2)),
        tip: 'Severe crop in cover mode; use fit: "contain-blur" or "contain" if full subject/UI matters',
      });
    }
  }

  const layoutScan = analyzeProjectLayout(project);
  const compactNotes: Record<string, unknown> = {};
  for (const [k, n] of Object.entries(project.notes || {})) {
    const m = assetMetaMap.get(k);
    const trackUsing = project.tracks.find((t) => t.asset === k);
    const fitMode = trackUsing?.fit || (project.meta.fill === false ? 'contain' : 'cover');
    const srcW = m?.width || cw;
    const srcH = m?.height || ch;

    const freeRects = (n.freeRects || [])
      .map((fr) => {
        const proj = projectRectToRatio(fr, srcW, srcH, cw, ch, fitMode);
        if (!proj) return null;
        return {
          ...fr,
          ...proj,
          centerX: Number((proj.x + proj.w / 2).toFixed(2)),
          centerY: Number((proj.y + proj.h / 2).toFixed(2)),
        };
      })
      .filter((x): x is FreeSpaceRect => Boolean(x))
      .slice(0, 5);

    const avoidRects = (n.avoidRects || [])
      .map((ar) => {
        const proj = projectRectToRatio(ar, srcW, srcH, cw, ch, fitMode);
        return proj ? { ...ar, ...proj } : null;
      })
      .filter((x): x is SpatialAvoidRect => Boolean(x))
      .slice(0, 6);

    compactNotes[k] = {
      brightness: n.brightness,
      bestTextBand: n.bestTextBand,
      bestTextY: n.bestTextY,
      bestOverlayPoint: freeRects[0] ? { x: freeRects[0].centerX, y: freeRects[0].centerY } : n.bestOverlayPoint,
      freeRects,
      avoidRects,
      whiteSpace: n.whiteSpace,
      ...(n.videoSampled ? { videoSampled: n.videoSampled } : {}),
    };
  }

  const availableCustomFx = Array.from(
    new Set([...Object.keys(DEFAULT_VAULT), ...(opts.availableCustomFx || []), ...Object.keys(project.customFx || {})])
  );
  const availableCustomAnims = Array.from(
    new Set([...Object.keys(DEFAULT_ANIM_VAULT), ...(opts.availableCustomAnims || []), ...Object.keys(project.customAnims || {})])
  );
  const availableCustomTransitions = Array.from(
    new Set([...Object.keys(DEFAULT_TRANS_VAULT), ...(opts.availableCustomTransitions || []), ...Object.keys(project.customTransitions || {})])
  );

  const refSection =
    opts.pinnedRefs && opts.pinnedRefs.length > 0
      ? `\n\n## Pinned References (target these exact items)\n${JSON.stringify(opts.pinnedRefs)}`
      : '';

  const compactProject = {
    meta: project.meta,
    audio: project.audio,
    tracks: project.tracks.map((t) => {
      const { thumbUrl: _thumb, ...rest } = t as Track & { thumbUrl?: string };
      return rest;
    }),
    overlays: project.overlays.slice(0, 60),
    overlaysOmitted: Math.max(0, project.overlays.length - 60),
    captions: {
      style: project.captions.style,
      items: project.captions.items.slice(0, 120),
      itemsOmitted: Math.max(0, project.captions.items.length - 120),
    },
    customFx: Object.keys(project.customFx || {}),
    customAnims: Object.keys(project.customAnims || {}),
    customTransitions: Object.keys(project.customTransitions || {}),
    notes: compactNotes,
  };

  const transcriptSection = (() => {
    const words = project.captions.transcriptWords || [];
    const text = project.captions.transcriptText || '';
    if (!words.length && !text) return '';
    const lines = words
      .slice(0, 400)
      .map((w) => `[${w.start.toFixed(2)}-${w.end.toFixed(2)}] ${w.word}`)
      .join(' ');
    return `\n\n## Transcript (Whistle, word-timed — cut on these exact times)\n${text ? text.slice(0, 4000) : ''}${lines ? `\nWords: ${lines}` : ''}`;
  })();

  const body =
    `## Canvas & Spatial Bounds\n` +
    JSON.stringify({
      ratio: project.meta.ratio,
      orientation,
      width: cw,
      height: ch,
      safeOverlayX: orientation === 'landscape' ? [0.1, 0.9] : [0.14, 0.86],
      safeOverlayY: orientation === 'landscape' ? [0.11, 0.86] : [0.1, 0.88],
      recommendedCaptionY: orientation === 'landscape' ? 0.84 : 0.78,
      safeScale: [0.4, 2.5],
      cropWarnings,
      availableCustomFx,
      availableCustomAnims,
      availableCustomTransitions,
      layoutScan,
    }) +
    `\n\n## Assets\n${JSON.stringify(assets)}\n\n## Spatial Free-Space & Avoidance Map\n${JSON.stringify(compactNotes)}` +
    refSection +
    transcriptSection +
    `\n\n## Project (compact)\n${JSON.stringify(compactProject)}`;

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

export interface AiChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: unknown;
}

export interface CallServerAIOptions {
  onDelta?: (accumulatedText: string) => void;
  signal?: AbortSignal;
  stream?: boolean;
}

export function extractStreamDelta(obj: Record<string, unknown>): string {
  const choices = obj?.choices as Array<Record<string, unknown>> | undefined;
  const first = choices?.[0] as Record<string, unknown> | undefined;
  const delta = first?.delta as Record<string, unknown> | undefined;
  const dc = delta?.content;
  if (typeof dc === 'string') return dc;
  if (Array.isArray(dc)) {
    return dc.map((p) => (p as { text?: string })?.text || '').join('');
  }
  const msg = first?.message as Record<string, unknown> | undefined;
  const mc = msg?.content;
  if (typeof mc === 'string') return mc;
  if (Array.isArray(mc)) return mc.map((p) => (p as { text?: string })?.text || '').join('');
  const candidates = obj?.candidates as Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }> | undefined;
  const parts = candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    const out = parts
      .filter((p) => p && p.thought !== true && typeof p.text === 'string')
      .map((p) => p.text || '')
      .join('');
    if (out) return out;
  }
  const text = obj?.text;
  return typeof text === 'string' ? text : '';
}

async function readSseStream(res: Response, onDelta?: (acc: string) => void): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let buf = '';
  let acc = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      try {
        const obj = JSON.parse(data) as Record<string, unknown>;
        const delta = extractStreamDelta(obj);
        if (delta) {
          acc += delta;
          onDelta?.(acc);
        }
      } catch {}
    }
  }
  if (buf.trim().startsWith('data:')) {
    const data = buf.trim().slice(5).trim();
    if (data && data !== '[DONE]') {
      try {
        const delta = extractStreamDelta(JSON.parse(data) as Record<string, unknown>);
        if (delta) {
          acc += delta;
          onDelta?.(acc);
        }
      } catch {}
    }
  }
  return acc;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function callServerAIMessages(
  messages: AiChatMessage[],
  imgDataUrl: string | null = null,
  byok?: ByokConfig | null,
  opts?: CallServerAIOptions
): Promise<string> {
  const useCustom = Boolean(byok && byok.provider === 'openai' && byok.baseUrl?.trim() && byok.model?.trim());
  const customProvider = useCustom
    ? {
        baseUrl: normBaseUrl(byok!.baseUrl),
        apiKey: byok!.apiKey || '',
        model: byok!.model.trim(),
      }
    : undefined;
  const wantStream = opts?.stream !== false && Boolean(opts?.onDelta);
  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  const promptText =
    typeof lastUser?.content === 'string' ? lastUser.content : '';

  if (customProvider && isLocalEndpoint(customProvider.baseUrl)) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (customProvider.apiKey.trim())
        headers.Authorization = `Bearer ${customProvider.apiKey.trim()}`;
      const directMessages: AiChatMessage[] = messages.map((m, i) => {
        if (i === messages.length - 1 && m.role === 'user' && imgDataUrl?.startsWith('data:image/')) {
          return {
            role: 'user',
            content: [
              { type: 'text', text: typeof m.content === 'string' ? m.content : promptText },
              { type: 'image_url', image_url: { url: imgDataUrl } },
            ],
          };
        }
        return m;
      });
      const r = await fetch(`${customProvider.baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ model: customProvider.model, messages: directMessages, temperature: 0.25 }),
        signal: opts?.signal,
      });
      if (r.ok) {
        const isSse = (r.headers.get('content-type') || '').includes('text/event-stream');
        if (isSse && wantStream) return await readSseStream(r, opts?.onDelta);
        const d = await r.json();
        const c = d?.choices?.[0]?.message?.content;
        if (typeof c === 'string') return c;
      }
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') throw e;
    }
  }

  const bodyObj: Record<string, unknown> = {
    messages,
    prompt: promptText,
    imageDataUrl: imgDataUrl,
    customProvider,
    stream: wantStream,
  };
  const systemMsg = messages.find((m) => m.role === 'system');
  if (systemMsg && typeof systemMsg.content === 'string') bodyObj.systemInstruction = systemMsg.content;

  let lastErr: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await sleep(700);
    if (opts?.signal?.aborted) throw new Error('Request aborted.');
    let res: Response;
    try {
      res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyObj),
        signal: opts?.signal,
      });
    } catch (err: unknown) {
      const e = err as { name?: string; message?: string };
      if (e?.name === 'AbortError' || /abort/i.test(e?.message || '') || opts?.signal?.aborted) {
        throw new Error('Request timed out or was aborted. Tap Retry to run it again.');
      }
      lastErr = err as Error;
      continue;
    }

    const ctype = res.headers.get('content-type') || '';
    if (wantStream && ctype.includes('text/event-stream') && res.body) {
      let text = '';
      try {
        text = await readSseStream(res, opts?.onDelta);
      } catch {}
      if (text) return text;
      if (attempt === 0) {
        bodyObj.stream = false;
        lastErr = new Error('Empty stream response.');
        continue;
      }
      throw new Error('AI stream ended without output.');
    }

    let payload: { text?: string; error?: string } | null = null;
    try {
      payload = await res.json();
    } catch {}
    if (!res.ok) {
      const rawErr = payload?.error || `AI request failed (${res.status})`;
      const retryable = [429, 502, 503, 504].includes(res.status);
      if (retryable && attempt === 0) {
        lastErr = new Error(rawErr);
        continue;
      }
      if (/this operation was aborted/i.test(rawErr)) {
        throw new Error('AI provider timed out waiting for a response. Tap Retry or try a faster model.');
      }
      throw new Error(rawErr);
    }
    return payload?.text || '';
  }
  throw lastErr || new Error('AI request failed.');
}

export async function callServerAI(
  prompt: string,
  imgDataUrl: string | null = null,
  systemInstruction?: string,
  byok?: ByokConfig | null,
  opts?: CallServerAIOptions
): Promise<string> {
  const messages: AiChatMessage[] = [];
  if (systemInstruction?.trim()) messages.push({ role: 'system', content: systemInstruction.trim() });
  messages.push({ role: 'user', content: prompt });
  return callServerAIMessages(messages, imgDataUrl, byok, opts);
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
      const fallbackEnd = totalDur > 0 ? Math.min(totalDur, s + 2.6) : s + 2.6;
      const e = nx != null && nx > s ? Number((nx - 0.05).toFixed(2)) : Number(fallbackEnd.toFixed(2));
      out.push({ id: td[i].id, text: td[i].text, start: s, end: Math.max(s + 0.1, e) });
    }
    return out;
  }
  const effectiveDur = totalDur > 0 ? totalDur : ls.length * 2.4;
  const sp = effectiveDur / ls.length;
  return ls.map((l, i) => ({
    id: 'c' + (i + 1),
    text: l,
    start: Number((i * sp).toFixed(2)),
    end: Number(Math.max(i * sp + 0.1, (i + 1) * sp - 0.05).toFixed(2)),
  }));
}

async function sampleVideoFramesLuminance(
  videoUrl: string,
  duration: number,
  N: number
): Promise<Float32Array[]> {
  const frames: Float32Array[] = [];
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  v.preload = 'auto';
  v.src = videoUrl;

  const canvas = document.createElement('canvas');
  canvas.width = N;
  canvas.height = N;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return frames;

  const waitEvent = (ev: string, ms: number) =>
    new Promise<boolean>((resolve) => {
      let done = false;
      const timer = window.setTimeout(() => {
        if (!done) {
          done = true;
          resolve(false);
        }
      }, ms);
      const handler = () => {
        if (!done) {
          done = true;
          window.clearTimeout(timer);
          resolve(true);
        }
      };
      v.addEventListener(ev, handler, { once: true });
    });

  try {
    const loaded = await waitEvent('loadeddata', 900);
    if (!loaded || !v.videoWidth || !v.videoHeight) return frames;
    const dur = isFinite(v.duration) && v.duration > 0 ? v.duration : Math.max(1, duration || 2);
    const marks = [0.15, 0.5, 0.85].map((f) => Math.max(0.02, Math.min(dur - 0.05, dur * f)));

    for (const tSec of marks) {
      v.currentTime = tSec;
      const ok = await waitEvent('seeked', 650);
      if (!ok) continue;
      ctx.drawImage(v, 0, 0, N, N);
      const d = ctx.getImageData(0, 0, N, N).data;
      const L = new Float32Array(N * N);
      for (let i = 0; i < N * N; i++) {
        L[i] = (0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]) / 255;
      }
      frames.push(L);
    }
  } catch {
    // fallback gracefully to single bitmap/thumbnail
  } finally {
    v.removeAttribute('src');
    try {
      v.load();
    } catch {}
  }
  return frames;
}

export async function scanAssetSceneNote(
  meta: AssetMeta,
  bitmap: ImageBitmap | undefined,
  prevNote?: SceneNote,
  videoUrl?: string
): Promise<SceneNote | null> {
  if (!meta || (meta.type !== 'image' && meta.type !== 'video')) return null;

  const N = 48; // Divisible cleanly by 6x6 spatial grid (8x8 px/cell) and 3 bands (16px/band)
  let lumFrames: Float32Array[] = [];
  // Skin mask exists only on the still-image path (video sampler is luminance-only).
  let skinFrames: Float32Array[] = [];

  if (meta.type === 'video' && videoUrl) {
    lumFrames = await sampleVideoFramesLuminance(videoUrl, meta.duration, N);
  }

  if (lumFrames.length === 0) {
    let src: CanvasImageSource | undefined = bitmap;
    if (!src && meta.thumbUrl) {
      const img = new Image();
      img.src = meta.thumbUrl;
      await new Promise((r) => {
        img.onload = r;
        img.onerror = r;
      });
      if (img.naturalWidth > 0) src = img;
    }
    if (!src) return null;

    const c = document.createElement('canvas');
    c.width = N;
    c.height = N;
    const x = c.getContext('2d', { willReadFrequently: true })!;
    x.drawImage(src, 0, 0, N, N);
    const d = x.getImageData(0, 0, N, N).data;
    const L = new Float32Array(N * N);
    const SKIN = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) {
      const r = d[i * 4];
      const g = d[i * 4 + 1];
      const b = d[i * 4 + 2];
      L[i] = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      // Skin-tone saliency from the same pixels (zero extra decode cost):
      // faces/torsos must not read as "calm" free space for text.
      SKIN[i] = r > 95 && g > 40 && b > 20 && r > g && r > b && r - g > 15 && Math.abs(r - b) > 15 ? 1 : 0;
    }
    lumFrames = [L];
    skinFrames = [SKIN];
  }

  const frameCount = lumFrames.length;
  const meanL = new Float32Array(N * N);
  const edgeEnergy = new Float32Array(N * N);
  const tempDiff = new Float32Array(N * N);
  let wh = 0;

  for (let i = 0; i < N * N; i++) {
    let s = 0;
    let mn = 1;
    let mx = 0;
    for (let f = 0; f < frameCount; f++) {
      const val = lumFrames[f][i];
      s += val;
      if (val < mn) mn = val;
      if (val > mx) mx = val;
    }
    const avgVal = s / frameCount;
    meanL[i] = avgVal;
    tempDiff[i] = frameCount > 1 ? mx - mn : 0;
    if (avgVal > 0.82) wh++;
  }

  // Per-frame Sobel/gradient edge magnitude averaged across sampled frames
  for (let f = 0; f < frameCount; f++) {
    const L = lumFrames[f];
    for (let yy = 0; yy < N; yy++) {
      for (let xx = 0; xx < N; xx++) {
        const idx = yy * N + xx;
        const gx = xx < N - 1 ? Math.abs(L[idx] - L[idx + 1]) : 0;
        const gy = yy < N - 1 ? Math.abs(L[idx] - L[idx + N]) : 0;
        edgeEnergy[idx] += (gx + gy) / frameCount;
      }
    }
  }

  // 3 horizontal bands (top, middle, bottom)
  const nms = ['top', 'middle', 'bottom'];
  const ys = [0.16, 0.5, 0.82];
  const bds: Record<string, { lum: number; busy: number }> = {};
  const bandH = N / 3;
  nms.forEach((nm, bi) => {
    let s = 0;
    let bz = 0;
    let n = 0;
    for (let yy = bi * bandH; yy < (bi + 1) * bandH; yy++) {
      for (let xx = 0; xx < N; xx++) {
        const idx = yy * N + xx;
        s += meanL[idx];
        bz += edgeEnergy[idx] + tempDiff[idx] * 0.9;
        n++;
      }
    }
    bds[nm] = { lum: +(s / n).toFixed(2), busy: +(bz / n).toFixed(3) };
  });

  let skinPixel: Float32Array | null = null;
  if (skinFrames.length) {
    const acc = new Float32Array(N * N);
    const inv = 1 / skinFrames.length;
    for (const f of skinFrames) {
      for (let i = 0; i < N * N; i++) acc[i] += f[i];
    }
    for (let i = 0; i < N * N; i++) acc[i] *= inv;
    skinPixel = acc;
  }

  // Luma-aware band ranking: readable contrast beat bare busy-ness (flat
  // mid-gray scored "calm" before but neither dark nor white ink reads there).
  let best = 0;
  const bandScore = (i: number): number =>
    bds[nms[i]].busy + 0.35 * Math.max(0, 0.2 - Math.abs(bds[nms[i]].lum - 0.5));
  nms.forEach((_, i) => {
    if (bandScore(i) < bandScore(best)) best = i;
  });

  // 6x6 spatial grid for fine freeRects + avoidRects
  const G = 6;
  const cellPx = N / G;
  interface GridCell {
    gx: number;
    gy: number;
    lum: number;
    std: number;
    busy: number;
    calm: boolean;
    whFrac: number;
    skinFrac: number;
  }
  const grid: GridCell[][] = [];
  for (let gy = 0; gy < G; gy++) {
    const row: GridCell[] = [];
    for (let gx = 0; gx < G; gx++) {
      let sumLum = 0;
      let sumLum2 = 0;
      let sumEdge = 0;
      let sumTemp = 0;
      let whCell = 0;
      let skinCell = 0;
      let cnt = 0;
      for (let yy = gy * cellPx; yy < (gy + 1) * cellPx; yy++) {
        for (let xx = gx * cellPx; xx < (gx + 1) * cellPx; xx++) {
          const idx = yy * N + xx;
          const v = meanL[idx];
          sumLum += v;
          sumLum2 += v * v;
          sumEdge += edgeEnergy[idx];
          sumTemp += tempDiff[idx];
          if (v > 0.78) whCell++;
          if (skinPixel) skinCell += skinPixel[idx];
          cnt++;
        }
      }
      const lum = sumLum / cnt;
      const variance = Math.max(0, sumLum2 / cnt - lum * lum);
      const std = Math.sqrt(variance);
      const skinFrac = skinPixel ? skinCell / cnt : 0;
      // Faces/torsos are smooth (low gradient) but must never read as calm
      // text space: penalise by skin fraction and gate calm.
      const busy = (sumEdge / cnt) * 1.1 + std * 0.75 + (sumTemp / cnt) * 1.15 + skinFrac * 1.2;
      const calm = busy < 0.145 && std < 0.16 && skinFrac < 0.05;
      row.push({ gx, gy, lum, std, busy, calm, whFrac: whCell / cnt, skinFrac });
    }
    grid.push(row);
  }

  // Merge adjacent calm cells horizontally per row into candidate FreeSpaceRect zones
  const rowLabels = ['top-edge', 'upper-third', 'upper-mid', 'lower-mid', 'lower-third', 'bottom-edge'];
  const colSpanName = (c1: number, c2: number) => {
    const center = (c1 + c2 + 1) / 2 / G;
    if (c2 - c1 + 1 >= 4) return 'full';
    if (center < 0.36) return 'left';
    if (center > 0.64) return 'right';
    return 'center';
  };

  const freeRects: FreeSpaceRect[] = [];
  for (let gy = 0; gy < G; gy++) {
    let runStart = -1;
    for (let gx = 0; gx <= G; gx++) {
      const isCalm = gx < G && grid[gy][gx].calm;
      if (isCalm && runStart < 0) {
        runStart = gx;
      } else if (!isCalm && runStart >= 0) {
        const span = gx - runStart;
        if (span >= 2) {
          let sLum = 0;
          let sBusy = 0;
          let sStd = 0;
          for (let c = runStart; c < gx; c++) {
            sLum += grid[gy][c].lum;
            sBusy += grid[gy][c].busy;
            sStd += grid[gy][c].std;
          }
          const avgLum = sLum / span;
          const avgBusy = sBusy / span;
          const avgStd = sStd / span;
          const x = runStart / G;
          const y = gy / G;
          const w = span / G;
          const h = 1 / G;
          const centerX = Math.max(0.16, Math.min(0.84, x + w / 2));
          const centerY = Math.max(0.12, Math.min(0.86, y + h / 2));
          const rowPosWeight = gy === 1 || gy === 4 ? 1.15 : gy === 0 || gy === 5 ? 0.92 : 1.0;
          // Contrast-awareness: flat mid-gray ties pure white today, yet
          // neither dark nor white ink reads there. Prefer bright or dark zones.
          const contrastFactor = 0.85 + 0.3 * Math.abs(avgLum - 0.5) * 2;
          const score = Number(
            ((span / G) * 1.4 + Math.max(0, 0.2 - avgBusy) * 4.5 + Math.max(0, 0.18 - avgStd) * 2.0) *
              rowPosWeight *
              contrastFactor
          );
          freeRects.push({
            zone: `${rowLabels[gy]}-${colSpanName(runStart, gx - 1)}`,
            x: Number(x.toFixed(2)),
            y: Number(y.toFixed(2)),
            w: Number(w.toFixed(2)),
            h: Number(h.toFixed(2)),
            centerX: Number(centerX.toFixed(2)),
            centerY: Number(centerY.toFixed(2)),
            maxWidthFrac: Number(Math.min(0.86, w * 0.92).toFixed(2)),
            avgLum: Number(avgLum.toFixed(2)),
            recommendedInk: avgLum > 0.62 ? '#0F172A' : '#FFFFFF',
            needsScrim: avgStd > 0.085 || avgBusy > 0.08,
            score: Number(score.toFixed(2)),
          });
        }
        runStart = -1;
      }
    }
  }
  freeRects.sort((a, b) => b.score - a.score);

  // Coarse 3x3 summaries for backwards compatibility & avoidRects
  const rowNames = ['top', 'mid', 'bot'];
  const colNames = ['left', 'center', 'right'];
  const safeZones: string[] = [];
  const subjectZones: string[] = [];
  const cleanWhiteZones: string[] = [];
  const avoidRects: SpatialAvoidRect[] = [];
  let calmestCell = { name: 'top-center', busy: 999, x: 0.5, y: 0.16 };

  for (let r3 = 0; r3 < 3; r3++) {
    for (let c3 = 0; c3 < 3; c3++) {
      let sLum = 0;
      let sBusy = 0;
      let sWh = 0;
      let sSkin = 0;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const cell = grid[r3 * 2 + dy][c3 * 2 + dx];
          sLum += cell.lum;
          sBusy += cell.busy;
          sWh += cell.whFrac;
          sSkin += cell.skinFrac;
        }
      }
      const avgLumCell = sLum / 4;
      const avgBusyCell = sBusy / 4;
      const whFracCell = sWh / 4;
      const skinFracCell = sSkin / 4;
      const zone = `${rowNames[r3]}-${colNames[c3]}`;
      const cx = Number(((c3 + 0.5) / 3).toFixed(2));
      const cy = Number(((r3 + 0.5) / 3).toFixed(2));

      if (skinFracCell <= 0.12 && avgBusyCell < calmestCell.busy) {
        calmestCell = { name: zone, busy: avgBusyCell, x: cx, y: Math.max(0.12, Math.min(0.86, cy)) };
      }
      if (skinFracCell > 0.12) {
        // A mostly-skin zone is a person — never call it safe space, even when
        // it is smooth. Checked FIRST so it cannot land in safeZones below.
        subjectZones.push(zone);
        avoidRects.push({
          zone,
          x: Number((c3 / 3).toFixed(2)),
          y: Number((r3 / 3).toFixed(2)),
          w: 0.33,
          h: 0.33,
          reason: 'skin-subject',
        });
      } else if (avgBusyCell < 0.13) {
        safeZones.push(zone);
        if (avgLumCell > 0.72 || whFracCell > 0.48) {
          cleanWhiteZones.push(zone);
        }
      } else if (avgBusyCell > 0.17) {
        subjectZones.push(zone);
        avoidRects.push({
          zone,
          x: Number((c3 / 3).toFixed(2)),
          y: Number((r3 / 3).toFixed(2)),
          w: 0.33,
          h: 0.33,
          reason: frameCount > 1 ? 'motion-subject' : 'busy-subject',
        });
      }
    }
  }

  const avg = meanL.reduce((a, v) => a + v, 0) / (N * N);
  const bri = avg > 0.85 || wh / (N * N) > 0.58 ? 'mostly white' : avg > 0.65 ? 'bright' : avg < 0.3 ? 'dark' : 'balanced';
  const hasWhiteSpace = cleanWhiteZones.length > 0 || safeZones.length >= 2 || freeRects.length >= 2;
  const recommendedInk: '#FFFFFF' | '#0F172A' =
    freeRects[0]?.recommendedInk || (avg > 0.64 || cleanWhiteZones.length >= 2 ? '#0F172A' : '#FFFFFF');

  const topSpot = freeRects[0];
  return {
    ...(prevNote || {}),
    name: meta.name,
    brightness: bri,
    bands: bds,
    bestTextBand: nms[best],
    bestTextY: topSpot ? topSpot.centerY : ys[best],
    bestOverlayPoint: topSpot ? { x: topSpot.centerX, y: topSpot.centerY } : { x: calmestCell.x, y: calmestCell.y },
    safeZones,
    subjectZones,
    avoidRects,
    freeRects: freeRects.slice(0, 6),
    ...(frameCount > 1 ? { videoSampled: frameCount } : {}),
    whiteSpace: {
      hasWhiteSpace,
      cleanZones: cleanWhiteZones.length ? cleanWhiteZones : freeRects.slice(0, 3).map((f) => f.zone),
      avgLum: Number(avg.toFixed(2)),
      recommendedInk,
    },
  };
}
