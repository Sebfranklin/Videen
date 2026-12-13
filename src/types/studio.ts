export type AspectRatio = '9:16' | '1:1' | '16:9' | '5:4';
export type FitMode = 'cover' | 'contain' | 'contain-blur';
export type LookMode = 'none' | 'cinema' | 'vivid' | 'warm' | 'royal' | 'noir';
export type EaseMode = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'spring' | 'bounce';
export type TransitionType = 'cut' | 'fade' | 'flash' | 'slideLeft' | 'zoom' | 'wipeUp';
export type CaptionPreset = 'classic' | 'karaoke' | 'outline' | 'minimal' | 'breaking';
export type CaptionAnim = 'pop' | 'fade' | 'slideUp' | 'none';
export type OverlayKind = 'pill' | 'watermark' | 'lower3rd';
export type CardLayout = 'center' | 'editorial' | 'bold';

export interface AnimFrame {
  scale: number;
  x: number;
  y: number;
  rot: number;
  opacity: number;
}

export interface ClipAnim {
  ease: EaseMode;
  from: AnimFrame;
  to: AnimFrame;
}

export interface TransitionConfig {
  type: TransitionType;
  sec: number;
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
  fit: FitMode;
  look: LookMode;
  brightness: number;
  contrast: number;
  anim: ClipAnim;
  transition: TransitionConfig;
  fx: FxInstance[];
  card?: CardConfig;
}

export interface OverlayItem {
  id: string;
  kind: OverlayKind;
  text: string;
  x: number;
  y: number;
  start: number;
  end: number;
  size: number;
  color: string;
  bg: string;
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

export interface VoiceTrack {
  asset: string;
  vol: number;
  offset: number;
  fade: number;
}

export interface BgmTrack {
  asset: string;
  vol: number;
  duck: boolean;
  loop: boolean;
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
  };
  tracks: Track[];
  overlays: OverlayItem[];
  captions: {
    style: CaptionStyle;
    items: CaptionItem[];
  };
  customFx: Record<string, CustomFxDef>;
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

export interface AiChatEntry {
  id: string;
  kind: 'me' | 'ai' | 'req' | 'res';
  text: string;
  err?: boolean;
  status?: 'working' | 'rendering' | 'done' | 'error' | 'clipboard';
  state?: 'ready' | 'copied' | 'done';
  tags?: string[];
  refs?: AiReference[];
  ratio?: AspectRatio;
  poster?: string;
  videoUrl?: string;
  focusSpan?: FocusSpan;
  renderPct?: number;
  undone?: boolean;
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
export type EditorPanel = 'timeline' | 'text' | 'audio' | 'overlay' | 'ai' | 'export';

export interface SavedProjectRecord {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  duration: number;
  clipCount: number;
  ratio: AspectRatio;
  thumbUrl?: string;
  project: Project;
}

