import type { SlideDeck } from '../engine/slideDeck';

export type AspectRatio = '9:16' | '4:5' | '1:1' | '16:9' | '5:4';
export type FitMode = 'cover' | 'contain' | 'contain-blur';
export type LookMode = 'none' | 'cinema' | 'vivid' | 'warm' | 'royal' | 'noir';
export type EaseMode = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'spring' | 'bounce' | 'expoOut' | 'expoIn';
export type TransitionType = 'cut' | 'fade' | 'flash' | 'slideLeft' | 'zoom' | 'wipeUp' | 'custom';
export type CaptionPreset = 'classic' | 'karaoke' | 'outline' | 'minimal' | 'breaking';
export type CaptionAnim = 'pop' | 'fade' | 'slideUp' | 'none';
export type OverlayKind = 'pill' | 'watermark' | 'lower3rd' | 'headline' | 'editorial';
export type OverlayAnim = 'springLand' | 'maskSlide' | 'kineticPop' | 'glide' | 'fade' | 'none';
export type CardLayout = 'center' | 'editorial' | 'bold' | 'visual';
export type CustomTransShape =
  | 'none'
  | 'wipeLeft'
  | 'wipeRight'
  | 'wipeUp'
  | 'wipeDown'
  | 'circleIris'
  | 'splitH'
  | 'splitV'
  | 'diagonal';

export interface AnimFrame {
  scale: number;
  x: number;
  y: number;
  rot: number;
  opacity: number;
}

export interface AnimKeyframe {
  at: number; // normalized 0..1
  scale?: number;
  x?: number;
  y?: number;
  rot?: number;
  opacity?: number;
  ease?: EaseMode;
}

export interface AnimPulse {
  freq?: number;
  ampX?: number;
  ampY?: number;
  ampScale?: number;
  ampRot?: number;
}

export interface CustomAnimDef {
  name: string;
  description?: string;
  ease: EaseMode;
  from: AnimFrame;
  to: AnimFrame;
  keyframes?: AnimKeyframe[];
  pulse?: AnimPulse;
}

export interface CustomTransDef {
  name: string;
  description?: string;
  sec: number;
  ease: EaseMode;
  prev?: Partial<AnimFrame>;
  next?: Partial<AnimFrame>;
  clipShape?: CustomTransShape;
  flashColor?: string;
  flashPeak?: number;
}

export interface ClipAnim {
  ease: EaseMode;
  from: AnimFrame;
  to: AnimFrame;
  customId?: string;
  keyframes?: AnimKeyframe[];
  pulse?: AnimPulse;
}

export interface TransitionConfig {
  type: TransitionType;
  sec: number;
  customId?: string;
}

export interface FxInstance {
  id: string;
  params: Record<string, number>;
}

export interface CardConfig {
  headline: string;
  subtext: string;
  badge: string;
  bg1: string;
  bg2: string;
  accent: string;
  textColor: string;
  layout: CardLayout;
  font?: string;
}

export interface Track {
  id: string;
  type: 'image' | 'video' | 'card';
  asset?: string;
  label: string;
  duration?: number;
  in?: number;
  out?: number;
  speed?: number;
  vol?: number;
  audioMuted?: boolean;
  audioFadeIn?: number;
  audioFadeOut?: number;
  fit: FitMode;
  look: LookMode;
  brightness: number;
  contrast: number;
  anim: ClipAnim;
  transition: TransitionConfig;
  fx: FxInstance[];
  card?: CardConfig;
}

export interface OverlayResponsiveSlot {
  x?: number;
  y?: number;
  size?: number;
  kind?: OverlayKind;
}

export interface OverlayItem {
  id: string;
  kind: OverlayKind;
  text: string;
  subtext?: string;
  x: number;
  y: number;
  start: number;
  end: number;
  size: number;
  color: string;
  bg: string;
  font?: string;
  anim?: OverlayAnim;
  responsive?: Partial<Record<AspectRatio, OverlayResponsiveSlot>>;
}

export interface CaptionStyle {
  preset: CaptionPreset;
  font: string;
  size: number;
  y: number;
  color: string;
  highlight: string;
  bg: string;
  anim: CaptionAnim;
}

export interface CaptionItem {
  id: string;
  text: string;
  start: number;
  end: number;
}

export interface TranscriptWordItem {
  word: string;
  start: number;
  end: number;
  probability: number;
}

export interface VoiceTrack {
  asset: string;
  vol: number;
  offset: number;
  fade: number;
  fadeIn?: number;
  fadeOut?: number;
  in?: number;
  out?: number;
  speed?: number;
  muted?: boolean;
}

export interface BgmTrack {
  asset: string;
  vol: number;
  duck: boolean;
  loop: boolean;
  offset?: number;
  fadeIn?: number;
  fadeOut?: number;
  in?: number;
  out?: number;
  speed?: number;
  muted?: boolean;
}

export interface CustomFxDef {
  params: Record<string, number>;
  code: string;
}

export interface SpatialAvoidRect {
  zone: string;
  x: number;
  y: number;
  w: number;
  h: number;
  reason: string;
}

export interface WhiteSpaceScan {
  hasWhiteSpace: boolean;
  cleanZones: string[];
  avgLum: number;
  recommendedInk: '#FFFFFF' | '#0F172A';
}

export interface FreeSpaceRect {
  zone: string;
  x: number;
  y: number;
  w: number;
  h: number;
  centerX: number;
  centerY: number;
  maxWidthFrac: number;
  avgLum: number;
  recommendedInk: '#FFFFFF' | '#0F172A';
  needsScrim: boolean;
  score: number;
}

export interface SceneNote {
  name?: string;
  brightness?: string;
  bands?: Record<string, { lum: number; busy: number }>;
  bestTextBand?: string;
  bestTextY?: number;
  bestOverlayPoint?: { x: number; y: number };
  safeZones?: string[];
  subjectZones?: string[];
  avoidRects?: SpatialAvoidRect[];
  freeRects?: FreeSpaceRect[];
  videoSampled?: number;
  whiteSpace?: WhiteSpaceScan;
  desc?: string;
  mood?: string;
  aiTextSpace?: string;
}

export interface SkillDoc {
  id: string;
  name: string;
  content: string;
  enabled: boolean;
  builtIn?: boolean;
}

export interface AiReference {
  id: string;
  kind: 'clip' | 'image' | 'transition' | 'caption' | 'overlay';
  trackId?: string;
  clipIndex?: number;
  overlayId?: string;
  label: string;
  detail?: string;
  timeStart?: number;
  timeEnd?: number;
}

export interface ProjectMeta {
  title: string;
  ratio: AspectRatio;
  fps: 24 | 30;
  res: '720p' | '1080p';
  bg: string;
  fill: boolean;
}

export interface Project {
  v: 1;
  meta: ProjectMeta;
  audio: {
    voice: VoiceTrack | null;
    bgm: BgmTrack | null;
    /** Master output gain from one-tap loudness normalize (default 1 = unity). */
    masterGain?: number;
  };
  tracks: Track[];
  overlays: OverlayItem[];
  captions: {
    style: CaptionStyle;
    items: CaptionItem[];
    /** Word-level transcript cache from the last Whistle run; agents cut on exact word times. */
    transcriptWords?: TranscriptWordItem[];
    transcriptText?: string;
  };
  customFx: Record<string, CustomFxDef>;
  customAnims?: Record<string, CustomAnimDef>;
  customTransitions?: Record<string, CustomTransDef>;
  notes: Record<string, SceneNote>;
}

export interface AssetMeta {
  id: string;
  type: 'image' | 'video' | 'audio';
  name: string;
  mime: string;
  blob: Blob;
  width: number;
  height: number;
  duration: number;
  thumbUrl: string;
  hasAudio: boolean;
}

export interface TimelineSpan {
  index: number;
  track: Track;
  start: number;
  end: number;
  dur: number;
}

export interface ByokConfig {
  provider: 'gemini' | 'openai' | 'anthropic';
  model: string;
  baseUrl: string;
  apiKey: string;
}

export interface FocusSpan {
  start: number;
  end: number;
  trackId?: string;
  clipIndex?: number;
  label?: string;
}

export interface AiScratchpad {
  inspect: string;
  plan: string;
  critique: string;
}

export interface AiTweakParam {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  target: 'anim' | 'trans' | 'fx' | 'overlay' | 'track';
  id?: string;
  field: string;
}

export interface AiProposalData {
  raw: string;
  mode: 'proposal' | 'apply';
  question?: string;
  choices?: string[];
  tweakables?: AiTweakParam[];
  previewKind?: 'anim' | 'transition' | 'fx' | 'scene';
  createdCustomAnims?: string[];
  createdCustomTransitions?: string[];
  createdCustomFx?: string[];
  stagedProject?: Project;
  stagedFxVault?: Record<string, CustomFxDef>;
  stagedAnimVault?: Record<string, CustomAnimDef>;
  stagedTransVault?: Record<string, CustomTransDef>;
}

export interface AiChatEntry {
  id: string;
  threadId?: string;
  hasCheckpoint?: boolean;
  kind: 'me' | 'ai' | 'req' | 'res';
  text: string;
  err?: boolean;
  status?: 'working' | 'rendering' | 'done' | 'error' | 'clipboard' | 'proposal';
  state?: 'ready' | 'copied' | 'done';
  tags?: string[];
  scratchpad?: AiScratchpad;
  refs?: AiReference[];
  ratio?: AspectRatio;
  poster?: string;
  videoUrl?: string;
  focusSpan?: FocusSpan;
  renderPct?: number;
  undone?: boolean;
  question?: string;
  choices?: string[];
  proposal?: AiProposalData;
  appliedFromProposal?: boolean;
  retryPrompt?: string;
  retryRefs?: AiReference[];
  slideDeck?: SlideDeck;
  slideBrief?: boolean;
  actions?: AiQuickAction[];
  intent?: 'chat' | 'slides' | 'edit' | 'audit';
}

export interface AiQuickAction {
  label: string;
  kind: 'open_slides' | 'open_export' | 'open_captions' | 'open_audio' | 'apply_prompt';
  prompt?: string;
}

export interface AiChatThread {
  id: string;
  title: string;
  projectId: string | null;
  createdAt: number;
  updatedAt: number;
  entryCount: number;
}

export interface SavedBlock {
  name: string;
  text: string;
}

export interface ProjectSnapshot {
  t: number;
  title: string;
  clips: number;
  j: string;
}

export type AppScreen = 'projects' | 'picker' | 'editor';
export type PickerMode = 'new' | 'append';
export type EditorPanel = 'timeline' | 'text' | 'audio' | 'overlay' | 'ai' | 'slides' | 'export';

export interface SavedTemplatePreview {
  templateId: string;
  headline: string;
  badge: string;
  bg1: string;
  bg2: string;
  accent: string;
  textColor: string;
  duration: number;
  beats: Array<{ duration: number }>;
}

export interface SavedProjectRecord {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  duration: number;
  clipCount: number;
  ratio: AspectRatio;
  thumbUrl?: string;
  templateId?: string;
  templatePreview?: SavedTemplatePreview;
  project: Project;
}

