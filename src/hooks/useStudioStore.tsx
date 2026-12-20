import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AiChatEntry,
  AiChatThread,
  AiReference,
  AppScreen,
  AspectRatio,
  AssetMeta,
  ByokConfig,
  CustomAnimDef,
  CustomFxDef,
  CustomTransDef,
  EditorPanel,
  FocusSpan,
  PickerMode,
  Project,
  ProjectSnapshot,
  SavedBlock,
  SavedProjectRecord,
  SkillDoc,
  TimelineSpan,
  Track,
} from '../types/studio';
import {
  SlideDeck,
  createStarterSlideDeck,
  parseAiSlideDeckPayload,
  sanitizeSlideDeck,
  slideFontCss,
} from '../engine/slideDeck';
import { chooseAdaptiveFit, detectClosestProjectRatio } from '../engine/mediaRatio';
import { exportSlideAsPngBlob } from '../engine/slideExport';
import { FLYER_CAROUSEL_SKILL_ID, UNVIBE_SKILL_ID } from '../engine/slideSkills';
import {
  AI_MODEL_IDS,
  DEFAULT_AI_MODEL,
  DEFAULT_SKILLS,
  aiModelSupportsVision,
  TOKENHARBOR_BASE_URL,
  ProjectLayoutReport,
  adaptProjectToRatio,
  analyzeProjectLayout,
  applyAiOps,
  applyTweakParamToProject,
  buildCompactBrief,
  buildSamplePreviewProject,
  buildSystemSkillPrompt,
  callServerAI,
  callServerAIMessages,
  classifyAiIntent,
  type AiChatMessage,
  fetchProviderModels,
  formatTC,
  normBaseUrl,
  parseConversationalAiReply,
  parsePastedSnippet,
  sanitizeProject,
  scanAssetSceneNote,
} from '../engine/aiBridge';
import { getAudioCtx, mixProjectAudioOffline, scheduleLiveAudio, stopLiveAudio } from '../engine/audio';
import { getTemplatePreview, templateById } from '../engine/templates';

// Heavy media stack (Mediabunny + exporter) loads on first use, not at boot:
// ~550kB raw off the initial bundle.
let mediaModPromise: Promise<typeof import('../engine/mediabunnyMedia')> | null = null;
const loadMedia = () => {
  if (!mediaModPromise) {
    mediaModPromise = import('../engine/mediabunnyMedia').catch((e) => {
      mediaModPromise = null; // never cache a failed chunk load — retry next time
      throw e;
    });
  }
  return mediaModPromise;
};
let exporterModPromise: Promise<typeof import('../engine/exporter')> | null = null;
const loadExporter = () => {
  if (!exporterModPromise) {
    exporterModPromise = import('../engine/exporter').catch((e) => {
      exporterModPromise = null;
      throw e;
    });
  }
  return exporterModPromise;
};
import { cutSilences, findSilenceGaps } from '../engine/silenceCut';
import { measureLoudness, planNormalize } from '../engine/loudness';
import {
  idbDeleteCheckpointsForEntries,
  idbGetCheckpoint,
  idbLoadCheckpointsForThread,
  idbLoadEntries,
  idbLoadThreads,
  idbSaveCheckpoint,
  idbSaveEntries,
  idbSaveThreads,
  type ChatCheckpoint,
} from '../engine/chatStore';
import type { ExportOptions, ExportProgress } from '../engine/exporter';
import { idbAllAssets, idbDelAsset, idbPutAsset } from '../engine/idb';
import {
  ANIM_PRESETS,
  RATIOS,
  clearRendererTextCaches,
  computeTimeline,
  defAnim,
  drawSceneFrame,
  emptyProject,
  getTrackDuration,
} from '../engine/renderer';
import {
  DEFAULT_ANIM_VAULT,
  DEFAULT_TRANS_VAULT,
  DEFAULT_VAULT,
  checkUnsafeFxCode,
  disabledCustomFx,
} from '../engine/sandboxFx';

const LS = {
  P: 'royalcut_project_v2',
  PROJECTS: 'royalcut_projects_v1',
  V: 'royalcut_vault_v2',
  ANIM_VAULT: 'royalcut_anim_vault_v1',
  TRANS_VAULT: 'royalcut_trans_vault_v1',
  REVIEW_MODE: 'royalcut_review_mode_v1',
  K: 'royalcut_byok_v2',
  B: 'royalcut_blocks_v2',
  C: 'royalcut_chat_v3',
  THREADS: 'royalcut_chat_threads_v1',
  ACTIVE_THREAD: 'royalcut_active_thread_v1',
  S: 'royalcut_snaps_v1',
  T: 'royalcut_theme_v1',
  L: 'royalcut_loop_v1',
  SKILLS: 'royalcut_skills_v1',
  SLIDE_DECK: 'videen_slide_deck_v1',
};

export type InspectorTab = 'basics' | 'audio' | 'color' | 'motion' | 'fx';
export type AiSubTab = 'chat' | 'skills' | 'provider';
export type ModalKind =
  | null
  | 'pool'
  | 'overlay'
  | 'pasteAi'
  | 'customFx'
  | 'json'
  | 'exportDone'
  | 'palette'
  | 'health'
  | 'stats'
  | 'snapshots'
  | 'shortcuts'
  | 'rename'
  | 'iosInstall';

export interface ToastMessage {
  id: number;
  text: string;
  err: boolean;
}

export interface GuideTip {
  title: string;
  desc: string;
  targetEl?: HTMLElement | null;
}

type NavLayerKind = 'screen' | 'panel' | 'inspector' | 'focus' | 'chatFull' | 'modal';

interface NavSnapshot {
  rcNav: true;
  idx: number;
  layer: NavLayerKind;
  screen: AppScreen;
  pickerMode: PickerMode;
  projectId: string | null;
  editorPanel: EditorPanel;
  selectedTrackId: string | null;
  inspectorOpen: boolean;
  focusMode: boolean;
  chatFullScreen: boolean;
  activeModal: ModalKind;
}

interface StudioContextValue {
  project: Project;
  savedProjects: SavedProjectRecord[];
  activeProjectId: string | null;
  screen: AppScreen;
  pickerMode: PickerMode;
  editorPanel: EditorPanel;
  chatFullScreen: boolean;
  canGoBack: boolean;
  canGoForward: boolean;

  fxVault: Record<string, CustomFxDef>;
  animVault: Record<string, CustomAnimDef>;
  transVault: Record<string, CustomTransDef>;
  reviewBeforeApply: boolean;
  assets: AssetMeta[];
  assetMetaMap: Map<string, AssetMeta>;
  audioBufferCache: Map<string, AudioBuffer>;
  spans: TimelineSpan[];
  totalDuration: number;
  playhead: number;
  playing: boolean;
  playingTrackIndex: number;
  loop: boolean;
  focusMode: boolean;
  showSafeZone: boolean;
  dragYMode: boolean;
  theme: 'dark' | 'light';
  selectedTrackId: string | null;
  selectedTransitionId: string | null;
  inspectorOpen: boolean;
  inspectorTab: InspectorTab;
  aiSubTab: AiSubTab;
  selectedOverlayId: string | null;
  editingCustomFxId: string | null;
  activeModal: ModalKind;
  undoCount: number;
  redoCount: number;
  toast: ToastMessage | null;
  byok: ByokConfig;
  availableModels: string[];
  modelsLoading: boolean;
  modelsError: string | null;
  chatLog: AiChatEntry[];
  chatThreads: AiChatThread[];
  activeThreadId: string | null;
  aiStreamingText: string;
  aiThinkingStep: string;
  aiBusy: boolean;
  skills: SkillDoc[];
  slideDeck: SlideDeck;
  setSlideDeck: React.Dispatch<React.SetStateAction<SlideDeck>>;
  importSlidesToTimeline: (deck: SlideDeck) => Promise<void>;
  loadSlidesAsEditableTracks: (deck: SlideDeck) => void;
  updateChatSlideDeck: (entryId: string, next: SlideDeck) => void;
  openSlideBriefInChat: () => void;
  dismissChatEntry: (entryId: string) => void;
  aiRefs: AiReference[];
  layoutReport: ProjectLayoutReport;
  savedBlocks: SavedBlock[];
  snapshots: ProjectSnapshot[];
  exporting: boolean;
  exportProgress: ExportProgress | null;
  exportResult: { url: string; file: File; ext: string; metaText: string } | null;
  exportOptions: ExportOptions;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  guideMode: boolean;
  guideTip: GuideTip | null;

  notify: (text: string, err?: boolean) => void;
  goBack: () => void;
  goForward: () => void;
  openProjectsHub: () => void;
  openPicker: (mode: PickerMode) => void;
  openProjectById: (id: string) => void;
  openEditorPanel: (panel: EditorPanel) => void;
  setChatFullScreen: (v: boolean) => void;
  setActiveModal: (modal: ModalKind) => void;
  setTheme: (theme: 'dark' | 'light') => void;
  toggleTheme: () => void;
  setLoop: (v: boolean) => void;
  setFocusMode: (v: boolean) => void;
  setShowSafeZone: (v: boolean) => void;
  setDragYMode: (v: boolean) => void;
  setGuideMode: (v: boolean) => void;
  setGuideTip: (tip: GuideTip | null) => void;
  setSelectedTrackId: (id: string | null) => void;
  setSelectedTransitionId: (id: string | null) => void;
  setInspectorOpen: (v: boolean) => void;
  setInspectorTab: (tab: InspectorTab) => void;
  setAiSubTab: (tab: AiSubTab) => void;
  openClipInspector: (id: string, tab?: InspectorTab) => void;
  setSelectedOverlayId: (id: string | null) => void;
  setEditingCustomFxId: (id: string | null) => void;
  setExportOptions: React.Dispatch<React.SetStateAction<ExportOptions>>;

  createProjectFromAssets: (
    selected: AssetMeta[],
    opts?: { title?: string; replaceHistory?: boolean }
  ) => string;
  createBlankProjectAndEdit: (opts?: { replaceHistory?: boolean }) => string;
  createFromTemplate: (templateId: string) => string;
  appendAssetsToActiveProject: (selected: AssetMeta[], closePickerViaBack?: boolean) => void;
  renameProjectById: (id: string, title: string) => void;
  duplicateProjectById: (id: string) => void;
  deleteProjectById: (id: string) => void;

  updateProject: (updater: (draft: Project) => void, recordUndo?: boolean) => void;
  replaceProject: (next: Project, recordUndo?: boolean) => void;
  adaptActiveRatio: (targetRatio: AspectRatio, smartFit?: boolean) => void;
  saveUndoCheckpoint: () => void;
  undo: () => void;
  redo: () => void;
  seek: (t: number) => void;
  togglePlay: (force?: boolean) => void;
  previewScene: (start: number, end: number) => void;
  renderFrameNow: (t?: number) => Promise<void>;
  renderCanvasAt: (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
    override?: {
      project?: Project;
      fxVault?: Record<string, CustomFxDef>;
      animVault?: Record<string, CustomAnimDef>;
      transVault?: Record<string, CustomTransDef>;
      pausedPreview?: boolean;
    }
  ) => Promise<void>;

  importFilesToLibrary: (files: FileList | File[]) => Promise<AssetMeta[]>;
  handleUploadedFiles: (files: FileList | File[]) => Promise<AssetMeta[]>;
  importProjectZip: (file: File) => Promise<boolean>;
  pickAudioSlot: (slot: 'voice' | 'bgm', file: File) => Promise<void>;
  attachAudioAsset: (slot: 'voice' | 'bgm', asset: AssetMeta) => void;
  saveAudioBlobToSlot: (slot: 'voice' | 'bgm', blob: Blob, name: string) => Promise<void>;
  addBlankCard: () => void;
  splitAtPlayhead: () => void;
  duplicateTrack: (id: string) => void;
  deleteTrack: (id: string) => void;
  moveTrack: (index: number, delta: number) => void;
  useAssetFromPool: (asset: AssetMeta) => void;
  purgeUnusedMedia: () => Promise<void>;

  scanAllMedia: (silent?: boolean) => Promise<void>;
  autoPlaceCaptionsY: () => Promise<void>;
  runVisionDescribe: () => Promise<void>;
  cutLongPauses: () => void;
  normalizeLoudness: () => Promise<void>;

  toggleAiRef: (item: Omit<AiReference, 'id'> & { id?: string }) => void;
  removeAiRef: (id: string) => void;
  clearAiRefs: () => void;
  applyPastedSnippetToTrack: (trackId: string, rawCode: string) => boolean;

  addSkill: (name?: string, content?: string) => string;
  updateSkill: (id: string, patch: Partial<SkillDoc>) => void;
  toggleSkill: (id: string) => void;
  deleteSkill: (id: string) => void;
  resetDefaultSkills: () => void;

  setByok: (next: ByokConfig) => void;
  setReviewBeforeApply: (v: boolean) => void;
  fetchModels: (overrideBase?: string, overrideKey?: string) => Promise<string[]>;
  sendAiPrompt: (
    text: string,
    imageDataUrl?: string | null,
    opts?: { refs?: AiReference[]; replaceErrorId?: string }
  ) => Promise<void>;
  attachFilesToChat: (files: FileList | File[], note?: string) => Promise<void>;
  applyAiJsonText: (raw: string, existingEntryId?: string, opts?: { forceApply?: boolean }) => boolean;
  tweakProposalParam: (entryId: string, paramKey: string, value: number) => void;
  commitAiProposal: (entryId: string, saveVaultOnly?: boolean) => void;
  dismissAiProposal: (entryId: string) => void;
  renderEntryVideo: (entryId: string) => Promise<void>;
  jumpToClipEdit: (focusSpan: FocusSpan) => void;
  clearChat: () => void;
  newChat: () => string;
  selectThread: (threadId: string) => void;
  deleteThread: (threadId: string) => void;
  stopAiRequest: () => void;
  restoreToEntry: (entryId: string) => Promise<boolean>;
  saveCustomFx: (id: string, params: Record<string, number>, code: string) => void;
  deleteCustomFx: (id: string) => void;
  saveCustomAnim: (id: string, def: CustomAnimDef) => void;
  deleteCustomAnim: (id: string) => void;
  saveCustomTrans: (id: string, def: CustomTransDef) => void;
  deleteCustomTrans: (id: string) => void;
  resetDisabledCustomFx: () => void;
  saveReusableBlock: (name: string, text: string) => void;
  deleteReusableBlock: (index: number) => void;
  restoreSnapshot: (snap: ProjectSnapshot) => void;
  saveSnapshotNow: () => void;

  startExport: () => Promise<void>;
  cancelExport: () => void;
  exportPng: () => Promise<void>;
  exportWav: () => Promise<void>;
  copyBriefText: (request?: string) => Promise<boolean>;
  copyRawText: (text: string) => Promise<boolean>;
}

const StudioContext = createContext<StudioContextValue | null>(null);

function pickShowcaseTime(proj: Project, span: FocusSpan): number {
  const s = Math.max(0, span.start);
  const e = Math.max(s + 0.2, span.end);
  const ovInside = (proj.overlays || []).find((o) => {
    const os = o.start ?? 0;
    const oe = o.end ?? 9999;
    return oe > s + 0.05 && os < e - 0.05;
  });
  if (ovInside) {
    const os = ovInside.start ?? 0;
    const oe = ovInside.end ?? e;
    const target = Math.max(s + 0.35, os + 0.25);
    return Math.min(Math.max(s + 0.05, Math.min(e, oe) - 0.06), target);
  }
  const capInside = (proj.captions?.items || []).find((c) => c.end > s + 0.05 && c.start < e - 0.05);
  if (capInside) {
    const target = Math.max(s + 0.3, capInside.start + 0.2);
    return Math.min(Math.max(s + 0.05, Math.min(e, capInside.end) - 0.05), target);
  }
  return Math.min(e - 0.06, s + Math.min(0.42, (e - s) * 0.28));
}

function isLegacyStarterTemplate(p: Project | null | undefined): boolean {
  if (!p?.tracks || p.tracks.length !== 3) return false;
  return (
    p.tracks[0]?.id === 't1' &&
    p.tracks[0]?.label === 'Hook' &&
    p.tracks[1]?.id === 't2' &&
    p.tracks[1]?.label === 'Build' &&
    p.tracks[2]?.id === 't3' &&
    p.tracks[2]?.label === 'Ship'
  );
}

function summarizeProjectRecord(
  id: string,
  proj: Project,
  assetMap: Map<string, AssetMeta>,
  existing?: SavedProjectRecord,
  updatedAt = Date.now()
): SavedProjectRecord {
  const { total } = computeTimeline(proj);
  let thumbUrl = existing?.thumbUrl || '';
  for (const tr of proj.tracks) {
    if (tr.asset) {
      const m = assetMap.get(tr.asset);
      if (m?.thumbUrl) {
        thumbUrl = m.thumbUrl;
        break;
      }
    }
  }
  return {
    id,
    title: proj.meta.title || 'Untitled Project',
    updatedAt,
    createdAt: existing?.createdAt || updatedAt,
    duration: proj.tracks.length ? Number(total.toFixed(2)) : 0,
    clipCount: proj.tracks.length,
    ratio: proj.meta.ratio || '9:16',
    thumbUrl: thumbUrl || undefined,
    templateId: existing?.templateId,
    templatePreview: existing?.templatePreview,
    project: proj,
  };
}

function inferRatioFromAssets(list: AssetMeta[]): AspectRatio {
  const visual = list.find((a) => (a.type === 'video' || a.type === 'image') && a.width > 0 && a.height > 0);
  if (!visual) return '9:16';
  return detectClosestProjectRatio(visual.width, visual.height, '9:16');
}

function buildTrackFromAsset(
  asset: AssetMeta,
  hasPrev: boolean,
  fillScreen = true,
  canvasRatio?: AspectRatio
): Track | null {
  const lbl = asset.name.replace(/\.[^.]+$/, '');
  const fit = canvasRatio
    ? chooseAdaptiveFit(asset.width, asset.height, canvasRatio, fillScreen)
    : fillScreen
      ? 'cover'
      : 'contain';
  if (asset.type === 'video') {
    return {
      id: 't_' + Math.random().toString(36).slice(2, 7),
      type: 'video',
      asset: asset.id,
      label: lbl,
      in: 0,
      out: Number(Math.min(asset.duration || 4, 10).toFixed(2)),
      speed: 1,
      vol: asset.hasAudio ? 1 : 0,
      fit,
      look: 'none',
      brightness: 0,
      contrast: 0,
      anim: defAnim('linear', 1),
      transition: { type: 'cut', sec: 0 },
      fx: [],
    };
  }
  if (asset.type === 'image') {
    return {
      id: 't_' + Math.random().toString(36).slice(2, 7),
      type: 'image',
      asset: asset.id,
      label: lbl,
      duration: 2.8,
      fit,
      look: 'none',
      brightness: 0,
      contrast: 0,
      anim: defAnim(),
      transition: { type: hasPrev ? 'fade' : 'cut', sec: hasPrev ? 0.25 : 0 },
      fx: [],
    };
  }
  return null;
}

async function makePreviewBitmap(blob: Blob, maxE = 720): Promise<ImageBitmap> {
  const full = await createImageBitmap(blob);
  const sc = Math.min(1, maxE / Math.max(full.width, full.height));
  if (sc >= 0.99) return full;
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.round(full.width * sc));
  c.height = Math.max(2, Math.round(full.height * sc));
  c.getContext('2d')!.drawImage(full, 0, 0, c.width, c.height);
  full.close();
  return createImageBitmap(c);
}

function makeThumbDataUrl(src: CanvasImageSource, sw: number, sh: number): string {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 160;
  const s = Math.max(160 / Math.max(1, sw), 160 / Math.max(1, sh));
  c.getContext('2d')!.drawImage(src, (160 - sw * s) / 2, (160 - sh * s) / 2, sw * s, sh * s);
  return c.toDataURL('image/jpeg', 0.78);
}

async function extractVideoMeta(file: File): Promise<{
  vw: number;
  vh: number;
  dur: number;
  thumbUrl: string;
  url: string;
  audioBuf?: AudioBuffer;
}> {
  const url = URL.createObjectURL(file);
  const v = document.createElement('video');
  v.preload = 'metadata';
  v.muted = true;
  v.playsInline = true;
  v.src = url;
  await new Promise<void>((r) => {
    const tm = setTimeout(r, 4000);
    v.onloadeddata = () => {
      clearTimeout(tm);
      r();
    };
    v.onloadedmetadata = () => {
      v.currentTime = Math.min(0.25, (v.duration || 1) * 0.2);
    };
    v.onseeked = () => {
      clearTimeout(tm);
      r();
    };
    v.onerror = () => {
      clearTimeout(tm);
      r();
    };
  });
  let vw = v.videoWidth || 720;
  let vh = v.videoHeight || 1280;
  let dur = Math.max(0.4, Number(v.duration) || 4);
  let thumbUrl = '';
  try {
    if (v.readyState >= 2) thumbUrl = makeThumbDataUrl(v, vw, vh);
  } catch {}
  let audioBuf: AudioBuffer | undefined;
  try {
    const buf = await getAudioCtx().decodeAudioData(await file.arrayBuffer());
    if (buf?.duration > 0.05) audioBuf = buf;
  } catch {}
  // Mediabunny fallback for containers the <video> element cannot read
  // (MOV/MKV/odd codecs): probe gives real size/duration, decode gives audio.
  if (!v.videoWidth || !Number.isFinite(Number(v.duration)) || !audioBuf) {
    try {
      const media = await loadMedia();
      const probe = await media.probeMedia(file);
      if (probe) {
        if (probe.width) vw = probe.width;
        if (probe.height) vh = probe.height;
        if (probe.duration > 0) dur = Math.max(0.4, probe.duration);
        if ((!thumbUrl || !v.videoWidth) && probe.hasVideo) {
          const frame = await media.grabFrame(file).catch(() => undefined);
          if (frame) thumbUrl = makeThumbDataUrl(frame.canvas, frame.width, frame.height);
        }
        if (!audioBuf && probe.hasAudio) {
          audioBuf = await media.decodeAudioTrack(file).catch(() => undefined);
        }
      }
    } catch {}
  }
  return { vw, vh, dur, thumbUrl, url, audioBuf };
}

function navHashFor(snap: Pick<NavSnapshot, 'screen' | 'projectId' | 'editorPanel'>): string {
  if (snap.screen === 'projects') return '#projects';
  if (snap.screen === 'picker') return '#add';
  const pid = snap.projectId || 'draft';
  return snap.editorPanel === 'timeline' ? `#edit/${pid}` : `#edit/${pid}/${snap.editorPanel}`;
}

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [fxVault, setFxVault] = useState<Record<string, CustomFxDef>>(() => {
    try {
      const r = localStorage.getItem(LS.V);
      return r ? { ...DEFAULT_VAULT, ...JSON.parse(r) } : structuredClone(DEFAULT_VAULT);
    } catch {
      return structuredClone(DEFAULT_VAULT);
    }
  });

  const [animVault, setAnimVault] = useState<Record<string, CustomAnimDef>>(() => {
    try {
      const r = localStorage.getItem(LS.ANIM_VAULT);
      return r ? { ...DEFAULT_ANIM_VAULT, ...JSON.parse(r) } : structuredClone(DEFAULT_ANIM_VAULT);
    } catch {
      return structuredClone(DEFAULT_ANIM_VAULT);
    }
  });

  const [transVault, setTransVault] = useState<Record<string, CustomTransDef>>(() => {
    try {
      const r = localStorage.getItem(LS.TRANS_VAULT);
      return r ? { ...DEFAULT_TRANS_VAULT, ...JSON.parse(r) } : structuredClone(DEFAULT_TRANS_VAULT);
    } catch {
      return structuredClone(DEFAULT_TRANS_VAULT);
    }
  });

  const [reviewBeforeApply, setReviewBeforeApplyState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LS.REVIEW_MODE) === '1';
    } catch {
      return false;
    }
  });

  const [savedProjects, setSavedProjects] = useState<SavedProjectRecord[]>(() => {
    try {
      const raw = localStorage.getItem(LS.PROJECTS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed
            .filter((item) => item && item.id && item.project)
            .map((item) => ({
              ...item,
              project: Object.assign(emptyProject(), item.project),
            }))
            .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        }
      }
      // Migrate legacy user-edited project ONLY if it is non-empty and not an untouched starter template
      const legacyRaw = localStorage.getItem(LS.P);
      if (legacyRaw) {
        const legacy = Object.assign(emptyProject(), JSON.parse(legacyRaw));
        if (legacy.tracks?.length > 0 && !isLegacyStarterTemplate(legacy)) {
          const id = 'proj_' + Date.now().toString(36);
          const now = Date.now();
          const { total } = computeTimeline(legacy);
          return [
            {
              id,
              title: legacy.meta?.title || 'Recovered Project',
              updatedAt: now,
              createdAt: now,
              duration: Number(total.toFixed(2)),
              clipCount: legacy.tracks.length,
              ratio: legacy.meta?.ratio || '9:16',
              project: legacy,
            },
          ];
        }
      }
    } catch {}
    return [];
  });
  const savedProjectsRef = useRef(savedProjects);
  savedProjectsRef.current = savedProjects;

  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const activeProjectIdRef = useRef<string | null>(activeProjectId);
  activeProjectIdRef.current = activeProjectId;

  const [project, setProject] = useState<Project>(() => emptyProject());
  const projectRef = useRef(project);
  projectRef.current = project;

  const [screen, setScreen] = useState<AppScreen>('projects');
  const [pickerMode, setPickerMode] = useState<PickerMode>('new');
  const [editorPanel, setEditorPanel] = useState<EditorPanel>('timeline');
  const [chatFullScreen, setChatFullScreenState] = useState(false);

  const [assets, setAssets] = useState<AssetMeta[]>([]);
  const assetMetaMapRef = useRef<Map<string, AssetMeta>>(new Map());
  const previewBitmapCacheRef = useRef<Map<string, ImageBitmap>>(new Map());
  const audioBufferCacheRef = useRef<Map<string, AudioBuffer>>(new Map());
  const videoUrlCacheRef = useRef<Map<string, string>>(new Map());

  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const undoStackRef = useRef<string[]>([]);
  const redoStackRef = useRef<string[]>([]);

  const [playhead, setPlayhead] = useState(0);
  const playheadRef = useRef(0);
  const lastPlayheadUiRef = useRef(0);
  const [playing, setPlaying] = useState(false);
  const playingRef = useRef(false);
  const [playingTrackIndex, setPlayingTrackIndex] = useState(-1);

  const [loop, setLoopState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LS.L) === '1';
    } catch {
      return false;
    }
  });
  const loopRef = useRef(loop);

  const [theme, setThemeState] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem(LS.T);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {}
    return 'dark';
  });

  const [focusMode, setFocusModeState] = useState(false);
  const [showSafeZone, setShowSafeZone] = useState(false);
  const [dragYMode, setDragYMode] = useState(false);
  const [guideMode, setGuideMode] = useState(false);
  const [guideTip, setGuideTip] = useState<GuideTip | null>(null);
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [selectedTransitionId, setSelectedTransitionId] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpenState] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('basics');
  const [aiSubTab, setAiSubTab] = useState<AiSubTab>(() => {
    try {
      const p = new URLSearchParams(window.location.search).get('aiTab');
      if (p === 'skills' || p === 'provider') return p;
    } catch {}
    return 'chat';
  });
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [editingCustomFxId, setEditingCustomFxId] = useState<string | null>(null);
  const [activeModal, setActiveModalState] = useState<ModalKind>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (aiSubTab === 'chat') params.delete('aiTab');
      else params.set('aiTab', aiSubTab);
      const urlModals = new Set<string>([
        'pool',
        'pasteAi',
        'json',
        'palette',
        'health',
        'stats',
        'snapshots',
        'shortcuts',
        'rename',
        'iosInstall',
      ]);
      if (activeModal && urlModals.has(activeModal)) params.set('modal', activeModal);
      else params.delete('modal');
      const qs = params.toString();
      const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
      if (nextUrl !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
        window.history.replaceState(window.history.state, '', nextUrl);
      }
    } catch {}
  }, [activeModal, aiSubTab]);

  // History navigation state
  const [navIdx, setNavIdx] = useState(0);
  const [navMax, setNavMax] = useState(0);
  const navIdxRef = useRef(0);
  const navMaxRef = useRef(0);
  const navSnapRef = useRef<NavSnapshot>({
    rcNav: true,
    idx: 0,
    layer: 'screen',
    screen: 'projects',
    pickerMode: 'new',
    projectId: null,
    editorPanel: 'timeline',
    selectedTrackId: null,
    inspectorOpen: false,
    focusMode: false,
    chatFullScreen: false,
    activeModal: null,
  });

  const [skills, setSkills] = useState<SkillDoc[]>(() => {
    try {
      const r = localStorage.getItem(LS.SKILLS);
      if (r) {
        const parsed = JSON.parse(r) as SkillDoc[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          const cineticSkill = DEFAULT_SKILLS.find((s) => s.id === 'skill_cinetic');
          const cineticRefs = DEFAULT_SKILLS.find((s) => s.id === 'skill_cinetic_refs');
          let next = parsed.map((s) => {
            if (!s || s.id !== 'skill_cinetic' || !cineticSkill) return s;
            const isLegacySummary =
              s.content.startsWith('# Cinetic — Film & Motion Craft Skill (Leonxlnx/cinetic)') ||
              s.content.startsWith('# Cinetic — Complete Motion Direction Skill (Leonxlnx/cinetic)');
            return isLegacySummary ? { ...s, content: cineticSkill.content } : s;
          });
          if (cineticSkill && !next.some((s) => s && s.id === 'skill_cinetic')) {
            next = [structuredClone(cineticSkill), ...next];
          }
          if (cineticRefs && !next.some((s) => s && s.id === 'skill_cinetic_refs')) {
            const idx = next.findIndex((s) => s && s.id === 'skill_cinetic');
            const copy = structuredClone(cineticRefs);
            if (idx >= 0) {
              next = [...next.slice(0, idx + 1), copy, ...next.slice(idx + 1)];
            } else {
              next = [copy, ...next];
            }
          }
          const flyerSkill = DEFAULT_SKILLS.find((s) => s.id === FLYER_CAROUSEL_SKILL_ID);
          const unvibeSkill = DEFAULT_SKILLS.find((s) => s.id === UNVIBE_SKILL_ID);
          if (flyerSkill && !next.some((s) => s && s.id === FLYER_CAROUSEL_SKILL_ID)) {
            next = [...next, structuredClone(flyerSkill)];
          }
          if (unvibeSkill && !next.some((s) => s && s.id === UNVIBE_SKILL_ID)) {
            next = [...next, structuredClone(unvibeSkill)];
          }
          return next;
        }
      }
    } catch {}
    return structuredClone(DEFAULT_SKILLS);
  });
  const skillsRef = useRef(skills);
  skillsRef.current = skills;

  const [slideDeck, setSlideDeck] = useState<SlideDeck>(() => {
    try {
      const raw = localStorage.getItem(LS.SLIDE_DECK);
      if (raw) {
        const parsed = sanitizeSlideDeck(JSON.parse(raw));
        if (parsed) return parsed;
      }
    } catch {}
    return createStarterSlideDeck('swiss-grid', '4:5');
  });
  const slideDeckRef = useRef(slideDeck);
  slideDeckRef.current = slideDeck;

  useEffect(() => {
    try {
      localStorage.setItem(LS.SLIDE_DECK, JSON.stringify(slideDeck));
    } catch {}
  }, [slideDeck]);

  const [aiRefs, setAiRefs] = useState<AiReference[]>([]);
  const aiRefsRef = useRef(aiRefs);
  aiRefsRef.current = aiRefs;

  const [byok, setByokState] = useState<ByokConfig>(() => {
    const fallback: ByokConfig = {
      provider: 'openai',
      model: DEFAULT_AI_MODEL,
      baseUrl: TOKENHARBOR_BASE_URL,
      apiKey: '',
    };
    try {
      const r = JSON.parse(localStorage.getItem(LS.K) || '{}');
      const baseUrl = typeof r.baseUrl === 'string' && r.baseUrl.trim() ? r.baseUrl : TOKENHARBOR_BASE_URL;
      const model =
        typeof r.model === 'string' && AI_MODEL_IDS.includes(r.model.trim()) ? r.model.trim() : DEFAULT_AI_MODEL;
      // Migrate the old stock default (OpenAI + gpt-4o-mini + no key) to Token Harbor free.
      const isOldStockDefault =
        !r.apiKey &&
        normBaseUrl(baseUrl) === 'https://api.openai.com/v1' &&
        (!r.model || r.model === 'gpt-4o-mini');
      if (isOldStockDefault) return fallback;
      return {
        provider: r.provider === 'gemini' ? 'gemini' : 'openai',
        model,
        baseUrl,
        apiKey: typeof r.apiKey === 'string' ? r.apiKey : '',
      };
    } catch {
      return fallback;
    }
  });
  const byokRef = useRef(byok);
  byokRef.current = byok;

  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);

  const [chatThreads, setChatThreads] = useState<AiChatThread[]>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(LS.THREADS) || '[]');
      if (Array.isArray(raw) && raw.length) return raw;
    } catch {}
    try {
      const legacy: AiChatEntry[] = JSON.parse(localStorage.getItem(LS.C) || '[]');
      if (Array.isArray(legacy) && legacy.length) {
        const now = Date.now();
        return [
          {
            id: 'thread_legacy',
            title: (legacy.find((m) => m.kind === 'me')?.text || 'Earlier chat').slice(0, 48),
            projectId: null,
            createdAt: now,
            updatedAt: now,
            entryCount: legacy.length,
          },
        ];
      }
    } catch {}
    return [];
  });
  const [activeThreadId, setActiveThreadId] = useState<string | null>(() => {
    try {
      const saved = localStorage.getItem(LS.ACTIVE_THREAD);
      if (saved) return saved;
    } catch {}
    return null;
  });
  const activeThreadIdRef = useRef<string | null>(activeThreadId);
  activeThreadIdRef.current = activeThreadId;
  const chatThreadsRef = useRef<AiChatThread[]>(chatThreads);
  chatThreadsRef.current = chatThreads;
  const [chatLog, setChatLog] = useState<AiChatEntry[]>(() => {
    try {
      const raw: AiChatEntry[] = JSON.parse(localStorage.getItem(LS.C) || '[]');
      const tid = activeThreadIdRef.current;
      if (!tid) return Array.isArray(raw) ? raw : [];
      // Untagged (legacy) entries belong to the legacy thread only — never to
      // every thread. Stamp them once so they stop leaking across chats.
      return raw
        .map((m) => (!m.threadId ? { ...m, threadId: 'thread_legacy' } : m))
        .filter((m) => m.threadId === tid);
    } catch {
      return [];
    }
  });
  const chatLogRef = useRef(chatLog);
  chatLogRef.current = chatLog;

  // Hydrate chat from IndexedDB (authoritative store); localStorage is the
  // fast mirror written on every persist. Legacy untagged entries are stamped
  // to the legacy thread exactly once here.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [idbThreads, idbEntries] = await Promise.all([idbLoadThreads(), idbLoadEntries()]);
        if (cancelled) return;
        const threads = idbThreads && idbThreads.length ? idbThreads : null;
        const entries = idbEntries && idbEntries.length ? idbEntries : null;
        if (threads) setChatThreads(threads);
        if (entries) {
          const stamped = entries.map((m) =>
            !m.threadId ? { ...m, threadId: 'thread_legacy' } : m
          );
          const tid = activeThreadIdRef.current;
          if (tid) {
            const forThread = stamped.filter((m) => m.threadId === tid);
            chatLogRef.current = forThread.slice(-200);
            setChatLog(forThread.slice(-200));
          }
          const activeTid = activeThreadIdRef.current;
          if (activeTid) {
            const cps = await idbLoadCheckpointsForThread(activeTid);
            if (!cancelled && cps.length) {
              const cpIds = new Set(cps.map((c) => c.entryId));
              setChatLog((prev) =>
                prev.map((m) => (cpIds.has(m.id) ? { ...m, hasCheckpoint: true } : m))
              );
            }
          }
        }
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const [aiStreamingText, setAiStreamingText] = useState('');
  const [aiThinkingStep, setAiThinkingStep] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const aiAbortRef = useRef<AbortController | null>(null);

  const [savedBlocks, setSavedBlocks] = useState<SavedBlock[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(LS.B) || '[]');
    } catch {
      return [];
    }
  });

  const [snapshots, setSnapshots] = useState<ProjectSnapshot[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(LS.S) || '[]');
    } catch {
      return [];
    }
  });

  const [exportOptions, setExportOptions] = useState<ExportOptions>({
    format: 'auto',
    quality: 'balanced',
    res: project.meta.res || '720p',
    fps: project.meta.fps || 30,
  });
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportResult, setExportResult] = useState<{ url: string; file: File; ext: string; metaText: string } | null>(
    null
  );
  const exportCancelledRef = useRef(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const poolARef = useRef<HTMLVideoElement | null>(null);
  const poolBRef = useRef<HTMLVideoElement | null>(null);
  const expVidRef = useRef<HTMLVideoElement | null>(null);
  const chatVidRef = useRef<HTMLVideoElement | null>(null);
  const poolMapRef = useRef<WeakMap<HTMLVideoElement, string>>(new WeakMap());
  const previewBusyRef = useRef(false);
  const pendingRenderRef = useRef<number | null>(null);
  const renderFrameNowRef = useRef<(t?: number) => void>(() => {});
  const rafIdRef = useRef<number | null>(null);
  const playAnchorRef = useRef(0);
  const wallAnchorRef = useRef(0);
  const audioClockStartRef = useRef(0);
  const previewTimerRef = useRef<number | null>(null);
  const fxVaultRef = useRef(fxVault);
  fxVaultRef.current = fxVault;
  const animVaultRef = useRef(animVault);
  animVaultRef.current = animVault;
  const transVaultRef = useRef(transVault);
  transVaultRef.current = transVault;
  const reviewBeforeApplyRef = useRef(reviewBeforeApply);
  reviewBeforeApplyRef.current = reviewBeforeApply;

  // Initialize hidden video elements for preview pooling & exact export seeking
  useEffect(() => {
    const mkVid = () => {
      const v = document.createElement('video');
      v.preload = 'auto';
      v.playsInline = true;
      v.muted = true;
      v.setAttribute('playsinline', 'true');
      v.setAttribute('muted', '');
      v.crossOrigin = 'anonymous';
      v.style.cssText = 'position:fixed;left:-9999px;width:16px;height:16px;opacity:0.001;pointer-events:none';
      document.body.appendChild(v);
      return v;
    };
    poolARef.current = mkVid();
    poolBRef.current = mkVid();
    expVidRef.current = mkVid();
    chatVidRef.current = mkVid();
    return () => {
      poolARef.current?.remove();
      poolBRef.current?.remove();
      expVidRef.current?.remove();
      chatVidRef.current?.remove();
    };
  }, []);

  // Theme sync on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0B0D12' : '#F8FAFC');
    try {
      localStorage.setItem(LS.T, theme);
    } catch {}
  }, [theme]);

  const setTheme = useCallback((t: 'dark' | 'light') => setThemeState(t), []);
  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const toastTimerRef = useRef<number | null>(null);
  const notify = useCallback((text: string, err = false) => {
    setToast({ id: Date.now(), text, err });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Persist savedProjects to localStorage
  const writeSavedProjectsLS = useCallback((list: SavedProjectRecord[]) => {
    try {
      localStorage.setItem(LS.PROJECTS, JSON.stringify(list));
    } catch {}
  }, []);

  const flushActiveProject = useCallback(
    (projOverride?: Project, idOverride?: string | null) => {
      const pid = idOverride ?? activeProjectIdRef.current;
      if (!pid) return;
      const curProj = projOverride ?? projectRef.current;
      setSavedProjects((prev) => {
        const existing = prev.find((r) => r.id === pid);
        const updated = summarizeProjectRecord(pid, curProj, assetMetaMapRef.current, existing, Date.now());
        const next = [updated, ...prev.filter((r) => r.id !== pid)].sort((a, b) => b.updatedAt - a.updatedAt);
        savedProjectsRef.current = next;
        writeSavedProjectsLS(next);
        return next;
      });
    },
    [writeSavedProjectsLS]
  );

  // Save active project continuously when inside editor
  useEffect(() => {
    if (!activeProjectId) return;
    try {
      localStorage.setItem(LS.P, JSON.stringify(project));
    } catch {}
    setSavedProjects((prev) => {
      const existing = prev.find((r) => r.id === activeProjectId);
      const updated = summarizeProjectRecord(
        activeProjectId,
        project,
        assetMetaMapRef.current,
        existing,
        existing ? Date.now() : Date.now()
      );
      const next = [updated, ...prev.filter((r) => r.id !== activeProjectId)].sort((a, b) => b.updatedAt - a.updatedAt);
      savedProjectsRef.current = next;
      writeSavedProjectsLS(next);
      return next;
    });
  }, [activeProjectId, project, writeSavedProjectsLS]);

  useEffect(() => {
    try {
      localStorage.setItem(LS.V, JSON.stringify(fxVault));
    } catch {}
  }, [fxVault]);

  useEffect(() => {
    try {
      localStorage.setItem(LS.ANIM_VAULT, JSON.stringify(animVault));
    } catch {}
  }, [animVault]);

  useEffect(() => {
    try {
      localStorage.setItem(LS.TRANS_VAULT, JSON.stringify(transVault));
    } catch {}
  }, [transVault]);

  const setReviewBeforeApply = useCallback((v: boolean) => {
    setReviewBeforeApplyState(v);
    reviewBeforeApplyRef.current = v;
    try {
      localStorage.setItem(LS.REVIEW_MODE, v ? '1' : '0');
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LS.SKILLS, JSON.stringify(skills));
    } catch {}
  }, [skills]);

  // Hydrate assets from IndexedDB on mount
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const list = await idbAllAssets();
        if (!active) return;
        for (const r of list) {
          assetMetaMapRef.current.set(r.id, r);
          if (r.type === 'image' && r.blob && !previewBitmapCacheRef.current.has(r.id)) {
            try {
              previewBitmapCacheRef.current.set(r.id, await makePreviewBitmap(r.blob));
            } catch {}
          } else if (r.type === 'video' && r.blob) {
            videoUrlCacheRef.current.set(r.id, URL.createObjectURL(r.blob));
            if (r.hasAudio) {
              r.blob
                .arrayBuffer()
                .then((ab) => getAudioCtx().decodeAudioData(ab))
                .then((b) => audioBufferCacheRef.current.set(r.id, b))
                .catch(() => {});
            }
          } else if (r.type === 'audio' && r.blob) {
            r.blob
              .arrayBuffer()
              .then((ab) => getAudioCtx().decodeAudioData(ab))
              .then((b) => audioBufferCacheRef.current.set(r.id, b))
              .catch(() => {});
          }
        }
        setAssets(list);
        if (activeProjectIdRef.current) {
          setProject((prev) => sanitizeProject(prev, assetMetaMapRef.current).project);
        }
        requestAnimationFrame(() => {
          if (active && !playingRef.current) renderFrameNowRef.current(playheadRef.current);
        });
      } catch {}
    })();
    return () => {
      active = false;
    };
  }, []);

  // Re-render once custom web fonts finish loading (invalidating stale metric caches)
  useEffect(() => {
    let active = true;
    const redrawWithFonts = () => {
      clearRendererTextCaches();
      if (active && !playingRef.current) {
        renderFrameNowRef.current(playheadRef.current);
      }
    };
    document.fonts?.ready?.then(redrawWithFonts).catch(() => {});
    document.fonts?.addEventListener?.('loadingdone', redrawWithFonts);
    return () => {
      active = false;
      document.fonts?.removeEventListener?.('loadingdone', redrawWithFonts);
    };
  }, []);

  const { spans, total: totalDuration } = useMemo(() => computeTimeline(project), [project]);
  const layoutReport = useMemo(() => analyzeProjectLayout(project), [project]);

  const getPreviewDrawable = useCallback((tr: Track, lt: number) => {
    if (!tr.asset) return null;
    const m = assetMetaMapRef.current.get(tr.asset);
    if (!m) return null;
    if (tr.type === 'image') {
      const b = previewBitmapCacheRef.current.get(tr.asset);
      return b ? { el: b, w: b.width, h: b.height } : null;
    }
    const poolA = poolARef.current;
    const poolB = poolBRef.current;
    if (!poolA || !poolB) return null;
    let el =
      poolMapRef.current.get(poolA) === tr.asset
        ? poolA
        : poolMapRef.current.get(poolB) === tr.asset
        ? poolB
        : null;
    if (!el) {
      el = !poolMapRef.current.get(poolA) ? poolA : poolB;
      const u = videoUrlCacheRef.current.get(tr.asset);
      if (u) {
        poolMapRef.current.set(el, tr.asset);
        el.preload = 'auto';
        el.src = u;
        try {
          el.load();
        } catch {}
      }
    }
    if (!el?.src) return null;
    const tgt = Math.max(0, (tr.in || 0) + lt * (tr.speed || 1));
    el.playbackRate = tr.speed || 1;
    if (playingRef.current && el.paused) el.play().catch(() => {});
    if (!playingRef.current && !el.paused) el.pause();

    const notifyReady = () => {
      if (!playingRef.current) renderFrameNowRef.current(playheadRef.current);
    };

    if (el.readyState < 2) {
      if (!el.dataset.rcReadyListen) {
        el.dataset.rcReadyListen = '1';
        const onMeta = () => {
          if (!playingRef.current && tgt > 0.02) {
            try {
              el!.currentTime = tgt;
            } catch {}
          }
        };
        const onReady = () => {
          delete el!.dataset.rcReadyListen;
          notifyReady();
        };
        el.addEventListener('loadedmetadata', onMeta, { once: true });
        el.addEventListener('loadeddata', onReady, { once: true });
        el.addEventListener('canplay', onReady, { once: true });
      }
      return null;
    }

    const needsSeek = Math.abs((el.currentTime || 0) - tgt) > (playingRef.current ? 0.28 : 0.04);
    if (needsSeek) {
      if (!playingRef.current) {
        el.addEventListener('seeked', notifyReady, { once: true });
      }
      try {
        el.currentTime = tgt;
      } catch {}
    }
    return { el, w: m.width || el.videoWidth || 720, h: m.height || el.videoHeight || 1280 };
  }, []);

  const renderFrameNow = useCallback(
    async (tOverride?: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const t = tOverride ?? playheadRef.current;
      if (previewBusyRef.current) {
        pendingRenderRef.current = t;
        // Playback parity: never let a busy frame silently swallow the
        // overlays/captions update. The in-flight frame finishes with the
        // time it started at; force one settled redraw at the latest time
        // once it lands, so live playback matches pause/export.
        if (playingRef.current) {
          queueMicrotask(() => {
            if (!previewBusyRef.current) renderFrameNowRef.current(playheadRef.current);
          });
        }
        return;
      }
      const proj = projectRef.current;
      const [cw, ch] = RATIOS[proj.meta.ratio || '9:16'];
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      const pctx = canvas.getContext('2d');
      if (!pctx) return;

      previewBusyRef.current = true;
      try {
        const { curIndex } = await drawSceneFrame(
          pctx,
          proj,
          fxVaultRef.current,
          cw,
          ch,
          t,
          Math.floor(t * (proj.meta.fps || 30)),
          getPreviewDrawable,
          null,
          -1,
          notify,
          !playingRef.current,
          animVaultRef.current,
          transVaultRef.current
        );
        setPlayingTrackIndex(curIndex);
        if (showSafeZone) {
          pctx.save();
          pctx.strokeStyle = 'rgba(239,68,68,.85)';
          pctx.setLineDash([8, 6]);
          pctx.lineWidth = 2;
          pctx.strokeRect(cw * 0.06, ch * 0.11, cw * 0.78, ch * 0.7);
          pctx.fillStyle = 'rgba(239,68,68,.12)';
          pctx.fillRect(0, ch * 0.82, cw, ch * 0.18);
          pctx.restore();
        }
        if (dragYMode) {
          const cy = ch * (proj.captions.style.y ?? 0.78);
          pctx.save();
          pctx.strokeStyle = '#FACC15';
          pctx.lineWidth = 3;
          pctx.setLineDash([6, 4]);
          pctx.beginPath();
          pctx.moveTo(0, cy);
          pctx.lineTo(cw, cy);
          pctx.stroke();
          pctx.restore();
        }
      } finally {
        previewBusyRef.current = false;
        const queued = pendingRenderRef.current;
        if (queued !== null) {
          pendingRenderRef.current = null;
          queueMicrotask(() => renderFrameNowRef.current(playingRef.current ? playheadRef.current : queued));
        }
      }
    },
    [dragYMode, getPreviewDrawable, notify, showSafeZone]
  );

  renderFrameNowRef.current = renderFrameNow;

  const getChatDrawable = useCallback((tr: Track, lt: number) => {
    if (!tr.asset) return null;
    const m = assetMetaMapRef.current.get(tr.asset);
    if (!m) return null;
    if (tr.type === 'image') {
      const b = previewBitmapCacheRef.current.get(tr.asset);
      return b ? { el: b, w: b.width, h: b.height } : null;
    }
    const el = chatVidRef.current;
    if (!el) return null;
    const u = videoUrlCacheRef.current.get(tr.asset);
    if (u && poolMapRef.current.get(el) !== tr.asset) {
      poolMapRef.current.set(el, tr.asset);
      el.src = u;
      try {
        el.load();
      } catch {}
    }
    if (!el.src || el.readyState < 2) return null;
    const tgt = Math.max(0, (tr.in || 0) + lt * (tr.speed || 1));
    if (Math.abs((el.currentTime || 0) - tgt) > 0.08) {
      try {
        el.currentTime = tgt;
      } catch {}
    }
    return { el, w: m.width || el.videoWidth || 720, h: m.height || el.videoHeight || 1280 };
  }, []);

  const renderCanvasAt = useCallback(
    async (
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      t: number,
      override?: {
        project?: Project;
        fxVault?: Record<string, CustomFxDef>;
        animVault?: Record<string, CustomAnimDef>;
        transVault?: Record<string, CustomTransDef>;
        pausedPreview?: boolean;
      }
    ) => {
      const targetProj = override?.project || projectRef.current;
      const targetFx = override?.fxVault || fxVaultRef.current;
      const targetAnim = override?.animVault || animVaultRef.current;
      const targetTrans = override?.transVault || transVaultRef.current;
      await drawSceneFrame(
        ctx,
        targetProj,
        targetFx,
        w,
        h,
        t,
        Math.floor(t * (targetProj.meta.fps || 30)),
        getChatDrawable,
        null,
        -1,
        undefined,
        Boolean(override?.pausedPreview),
        targetAnim,
        targetTrans
      );
    },
    [getChatDrawable]
  );

  useEffect(() => {
    if (screen !== 'editor') return;
    renderFrameNow(playheadRef.current);
    if (!playingRef.current) {
      const t = window.setTimeout(() => {
        if (!playingRef.current) renderFrameNowRef.current(playheadRef.current);
      }, 140);
      return () => window.clearTimeout(t);
    }
  }, [project, assets, fxVault, animVault, transVault, showSafeZone, dragYMode, screen, renderFrameNow]);

  const togglePlay = useCallback(
    (force?: boolean) => {
      const next = typeof force === 'boolean' ? force : !playingRef.current;
      playingRef.current = next;
      setPlaying(next);

      if (next) {
        const { spans: curSpans, total } = computeTimeline(projectRef.current);
        if (playheadRef.current >= total - 0.05) {
          playheadRef.current = 0;
          setPlayhead(0);
        }
        const startWall = performance.now() / 1000;
        wallAnchorRef.current = startWall - playheadRef.current;
        lastPlayheadUiRef.current = 0; // first readout after resume must land

        const ctx = getAudioCtx();
        audioClockStartRef.current = ctx.currentTime;
        playAnchorRef.current = ctx.currentTime - playheadRef.current;
        if (ctx.state === 'suspended') {
          ctx
            .resume()
            .then(() => {
              if (!playingRef.current) return;
              audioClockStartRef.current = ctx.currentTime;
              playAnchorRef.current = ctx.currentTime - playheadRef.current;
              const s = computeTimeline(projectRef.current);
              scheduleLiveAudio(projectRef.current, s.spans, s.total, audioBufferCacheRef.current, playheadRef.current);
            })
            .catch(() => {});
        } else {
          scheduleLiveAudio(projectRef.current, curSpans, total, audioBufferCacheRef.current, playheadRef.current);
        }

        const step = () => {
          if (!playingRef.current) return;
          const nowTotal = computeTimeline(projectRef.current).total;
          const useAudioClock = ctx.state === 'running' && ctx.currentTime > audioClockStartRef.current + 0.002;
          const nextT = useAudioClock
            ? ctx.currentTime - playAnchorRef.current
            : performance.now() / 1000 - wallAnchorRef.current;

          if (nextT >= nowTotal) {
            if (loopRef.current) {
              playheadRef.current = 0;
              setPlayhead(0);
              wallAnchorRef.current = performance.now() / 1000;
              audioClockStartRef.current = ctx.currentTime;
              playAnchorRef.current = ctx.currentTime;
              const s = computeTimeline(projectRef.current);
              scheduleLiveAudio(projectRef.current, s.spans, s.total, audioBufferCacheRef.current, 0);
              renderFrameNow(0);
              rafIdRef.current = requestAnimationFrame(step);
              return;
            }
            playheadRef.current = 0;
            setPlayhead(0);
            playingRef.current = false;
            setPlaying(false);
            stopLiveAudio();
            poolARef.current?.pause();
            poolBRef.current?.pause();
            renderFrameNow(0);
            return;
          }
          playheadRef.current = nextT;
          // Throttle React state: the canvas renders from nextT directly, so
          // the readout only needs ~15fps — at 60fps every context consumer
          // re-rendered each frame (163-field value object).
          const nowMs = performance.now();
          if (nowMs - lastPlayheadUiRef.current >= 66) {
            lastPlayheadUiRef.current = nowMs;
            setPlayhead(nextT);
          }
          renderFrameNow(nextT);
          rafIdRef.current = requestAnimationFrame(step);
        };
        rafIdRef.current = requestAnimationFrame(step);
      } else {
        if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
        stopLiveAudio();
        poolARef.current?.pause();
        poolBRef.current?.pause();
        // Sync React state to the final ref position (throttle may lag 66ms).
        lastPlayheadUiRef.current = performance.now();
        setPlayhead(playheadRef.current);
        renderFrameNow(playheadRef.current);
      }
    },
    [renderFrameNow]
  );

  const seek = useCallback(
    (t: number) => {
      if (playingRef.current) togglePlay(false);
      const total = computeTimeline(projectRef.current).total;
      const clamped = Math.max(0, Math.min(total, t));
      playheadRef.current = clamped;
      setPlayhead(clamped);
      renderFrameNow(clamped);
    },
    [renderFrameNow, togglePlay]
  );

  const previewScene = useCallback(
    (start: number, end: number) => {
      if (previewTimerRef.current) {
        window.clearTimeout(previewTimerRef.current);
        previewTimerRef.current = null;
      }
      const total = computeTimeline(projectRef.current).total;
      const s = Math.max(0, Math.min(total, start));
      const e = Math.max(s + 0.3, Math.min(total, end));
      seek(s);
      togglePlay(true);
      previewTimerRef.current = window.setTimeout(() => {
        togglePlay(false);
        previewTimerRef.current = null;
      }, Math.min(6000, (e - s) * 1000 + 250));
    },
    [seek, togglePlay]
  );

  const setLoop = useCallback((v: boolean) => {
    loopRef.current = v;
    setLoopState(v);
    try {
      localStorage.setItem(LS.L, v ? '1' : '0');
    } catch {}
  }, []);

  // ---------- History-Backed Mobile & Desktop Back / Forward Navigation ----------
  const applyNavSnapshot = useCallback(
    (snap: NavSnapshot) => {
      // Stop playback on major view changes
      if (playingRef.current && snap.screen !== navSnapRef.current.screen) {
        togglePlay(false);
      }

      // If switching away from an active project to projects or another project, flush first
      if (activeProjectIdRef.current && snap.projectId !== activeProjectIdRef.current) {
        flushActiveProject();
      }

      if (snap.projectId && snap.projectId !== activeProjectIdRef.current) {
        const rec = savedProjectsRef.current.find((r) => r.id === snap.projectId);
        if (rec) {
          const sanitized = sanitizeProject(rec.project, assetMetaMapRef.current).project;
          activeProjectIdRef.current = rec.id;
          setActiveProjectId(rec.id);
          projectRef.current = sanitized;
          setProject(sanitized);
          undoStackRef.current = [];
          redoStackRef.current = [];
          setUndoStack([]);
          setRedoStack([]);
          playheadRef.current = 0;
          setPlayhead(0);
        } else {
          // Project was deleted; fallback safely to Projects hub
          activeProjectIdRef.current = null;
          setActiveProjectId(null);
          setScreen('projects');
          return;
        }
      } else if (!snap.projectId && snap.screen === 'projects') {
        activeProjectIdRef.current = null;
        setActiveProjectId(null);
      }

      navSnapRef.current = snap;
      navIdxRef.current = snap.idx;
      setNavIdx(snap.idx);
      setScreen(snap.screen);
      setPickerMode(snap.pickerMode);
      setEditorPanel(snap.editorPanel);
      setSelectedTrackId(snap.selectedTrackId);
      setInspectorOpenState(snap.inspectorOpen);
      setFocusModeState(snap.focusMode);
      setChatFullScreenState(snap.chatFullScreen);
      setActiveModalState(snap.activeModal);
    },
    [flushActiveProject, togglePlay]
  );

  const commitNav = useCallback(
    (patch: Partial<NavSnapshot>, opts: { replace?: boolean } = {}) => {
      const prev = navSnapRef.current;
      const nextIdx = opts.replace ? prev.idx : prev.idx + 1;
      const nextSnap: NavSnapshot = {
        ...prev,
        ...patch,
        rcNav: true,
        idx: nextIdx,
      };
      const hash = navHashFor(nextSnap);

      // Flush current project if leaving editor
      if (activeProjectIdRef.current && nextSnap.projectId !== activeProjectIdRef.current) {
        flushActiveProject();
      }

      navSnapRef.current = nextSnap;
      navIdxRef.current = nextIdx;
      setNavIdx(nextIdx);
      if (opts.replace) {
        if (nextIdx > navMaxRef.current) {
          navMaxRef.current = nextIdx;
          setNavMax(nextIdx);
        }
      } else {
        navMaxRef.current = nextIdx;
        setNavMax(nextIdx);
      }

      setScreen(nextSnap.screen);
      setPickerMode(nextSnap.pickerMode);
      setEditorPanel(nextSnap.editorPanel);
      setSelectedTrackId(nextSnap.selectedTrackId);
      setInspectorOpenState(nextSnap.inspectorOpen);
      setFocusModeState(nextSnap.focusMode);
      setChatFullScreenState(nextSnap.chatFullScreen);
      setActiveModalState(nextSnap.activeModal);

      try {
        if (opts.replace) window.history.replaceState(nextSnap, '', hash);
        else window.history.pushState(nextSnap, '', hash);
      } catch {}
    },
    [flushActiveProject]
  );

  // Initialize first history entry & listen to hardware Back / Forward (popstate + nav keys)
  useEffect(() => {
    const initial: NavSnapshot = {
      rcNav: true,
      idx: 0,
      layer: 'screen',
      screen: 'projects',
      pickerMode: 'new',
      projectId: null,
      editorPanel: 'timeline',
      selectedTrackId: null,
      inspectorOpen: false,
      focusMode: false,
      chatFullScreen: false,
      activeModal: null,
    };
    navSnapRef.current = initial;
    navIdxRef.current = 0;
    navMaxRef.current = 0;
    try {
      window.history.replaceState(initial, '', '#projects');
    } catch {}

    const onPopState = (ev: PopStateEvent) => {
      const st = ev.state as NavSnapshot | null;
      if (st && st.rcNav) {
        if (st.idx > navMaxRef.current) {
          navMaxRef.current = st.idx;
          setNavMax(st.idx);
        }
        applyNavSnapshot(st);
      }
    };

    const onNavMouse = (e: MouseEvent) => {
      if (e.button === 3 && navIdxRef.current > 0) {
        e.preventDefault();
        window.history.back();
      } else if (e.button === 4 && navIdxRef.current < navMaxRef.current) {
        e.preventDefault();
        window.history.forward();
      }
    };

    window.addEventListener('popstate', onPopState);
    window.addEventListener('mouseup', onNavMouse);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('mouseup', onNavMouse);
    };
  }, [applyNavSnapshot]);

  const goBack = useCallback(() => {
    if (navIdxRef.current > 0) {
      window.history.back();
    } else if (navSnapRef.current.screen !== 'projects') {
      commitNav({
        layer: 'screen',
        screen: 'projects',
        projectId: null,
        selectedTrackId: null,
        inspectorOpen: false,
        focusMode: false,
        chatFullScreen: false,
        activeModal: null,
      });
    }
  }, [commitNav]);

  const goForward = useCallback(() => {
    if (navIdxRef.current < navMaxRef.current) {
      window.history.forward();
    }
  }, []);

  const openProjectsHub = useCallback(() => {
    if (playingRef.current) togglePlay(false);
    flushActiveProject();
    if (navSnapRef.current.screen === 'projects') return;
    commitNav({
      layer: 'screen',
      screen: 'projects',
      projectId: null,
      editorPanel: 'timeline',
      selectedTrackId: null,
      inspectorOpen: false,
      focusMode: false,
      chatFullScreen: false,
      activeModal: null,
    });
  }, [commitNav, flushActiveProject, togglePlay]);

  const openPicker = useCallback(
    (mode: PickerMode) => {
      if (playingRef.current) togglePlay(false);
      commitNav({
        layer: 'screen',
        screen: 'picker',
        pickerMode: mode,
        projectId: mode === 'append' ? activeProjectIdRef.current : null,
        inspectorOpen: false,
        focusMode: false,
        chatFullScreen: false,
        activeModal: null,
      });
    },
    [commitNav, togglePlay]
  );

  const openEditorPanel = useCallback(
    (panel: EditorPanel) => {
      const cur = navSnapRef.current;
      if (cur.screen === 'editor' && cur.editorPanel === panel && !cur.inspectorOpen && !cur.activeModal) return;
      commitNav(
        {
          layer: panel === 'timeline' ? 'screen' : 'panel',
          screen: 'editor',
          editorPanel: panel,
          inspectorOpen: false,
          focusMode: false,
          chatFullScreen: false,
          activeModal: null,
        },
        { replace: cur.screen === 'editor' && cur.editorPanel !== 'timeline' && panel !== 'timeline' }
      );
    },
    [commitNav]
  );

  const setActiveModal = useCallback(
    (modal: ModalKind) => {
      const cur = navSnapRef.current;
      if (modal === cur.activeModal) return;
      if (modal === null) {
        if (cur.layer === 'modal' && navIdxRef.current > 0) {
          setActiveModalState(null);
          window.history.back();
        } else {
          commitNav({ activeModal: null }, { replace: true });
        }
        return;
      }
      commitNav({ layer: 'modal', activeModal: modal });
    },
    [commitNav]
  );

  const setFocusMode = useCallback(
    (v: boolean) => {
      const cur = navSnapRef.current;
      if (v === cur.focusMode) return;
      if (!v) {
        if (cur.layer === 'focus' && navIdxRef.current > 0) {
          setFocusModeState(false);
          window.history.back();
        } else {
          commitNav({ focusMode: false }, { replace: true });
        }
        return;
      }
      commitNav({ layer: 'focus', focusMode: true });
    },
    [commitNav]
  );

  const setChatFullScreen = useCallback(
    (v: boolean) => {
      const cur = navSnapRef.current;
      if (v === cur.chatFullScreen) return;
      if (!v) {
        if (cur.layer === 'chatFull' && navIdxRef.current > 0) {
          setChatFullScreenState(false);
          window.history.back();
        } else {
          commitNav({ chatFullScreen: false }, { replace: true });
        }
        return;
      }
      commitNav({ layer: 'chatFull', chatFullScreen: true });
    },
    [commitNav]
  );

  const setInspectorOpen = useCallback(
    (v: boolean) => {
      const cur = navSnapRef.current;
      if (v === cur.inspectorOpen) return;
      if (!v) {
        if (cur.layer === 'inspector' && navIdxRef.current > 0) {
          setInspectorOpenState(false);
          window.history.back();
        } else {
          commitNav({ inspectorOpen: false }, { replace: true });
        }
        return;
      }
      commitNav({ layer: 'inspector', inspectorOpen: true });
    },
    [commitNav]
  );

  const openClipInspector = useCallback(
    (id: string, tab: InspectorTab = 'basics') => {
      setSelectedTransitionId(null);
      setSelectedTrackId(id);
      setInspectorTab(tab);
      const cur = navSnapRef.current;
      if (!cur.inspectorOpen) {
        commitNav({ layer: 'inspector', selectedTrackId: id, inspectorOpen: true });
      } else {
        commitNav({ selectedTrackId: id }, { replace: true });
      }
    },
    [commitNav]
  );

  const openProjectById = useCallback(
    (id: string) => {
      const rec = savedProjectsRef.current.find((r) => r.id === id);
      if (!rec) {
        notify('Project not found', true);
        return;
      }
      if (playingRef.current) togglePlay(false);
      flushActiveProject();
      const next = sanitizeProject(rec.project, assetMetaMapRef.current).project;
      activeProjectIdRef.current = id;
      setActiveProjectId(id);
      projectRef.current = next;
      setProject(next);
      undoStackRef.current = [];
      redoStackRef.current = [];
      setUndoStack([]);
      setRedoStack([]);
      playheadRef.current = 0;
      setPlayhead(0);
      setSelectedTransitionId(null);
      // Continue this project's own chat: pick its most recent thread, or
      // start a fresh session scoped to this project. New Chat in the panel
      // then creates another session in this project only.
      (() => {
        const mine = chatThreadsRef.current
          .filter((t) => t.projectId === id)
          .sort((a, b) => b.updatedAt - a.updatedAt);
        const cur = activeThreadIdRef.current;
        const curThread = chatThreadsRef.current.find((t) => t.id === cur);
        if (mine.length && (!curThread || curThread.projectId !== id)) {
          const pick = mine[0];
          activeThreadIdRef.current = pick.id;
          setActiveThreadId(pick.id);
          try {
            localStorage.setItem(LS.ACTIVE_THREAD, pick.id);
          } catch {}
          void (async () => {
            try {
              const idbEntries = await idbLoadEntries();
              const source: AiChatEntry[] =
                idbEntries && idbEntries.length
                  ? idbEntries
                  : JSON.parse(localStorage.getItem(LS.C) || '[]');
              const stamped = source.map((m) =>
                !m.threadId ? { ...m, threadId: 'thread_legacy' } : m
              );
              setChatLog(stamped.filter((m) => m.threadId === pick.id).slice(-200));
              const cps = await idbLoadCheckpointsForThread(pick.id);
              if (cps.length) {
                const cpIds = new Set(cps.map((c) => c.entryId));
                setChatLog((prev) =>
                  prev.map((m) => (cpIds.has(m.id) ? { ...m, hasCheckpoint: true } : m))
                );
              }
            } catch {}
          })();
        } else if (!mine.length && curThread && curThread.projectId && curThread.projectId !== id) {
          activeThreadIdRef.current = null;
          setActiveThreadId(null);
          setChatLog([]);
          try {
            localStorage.removeItem(LS.ACTIVE_THREAD);
          } catch {}
        }
      })();
      commitNav({
        layer: 'screen',
        screen: 'editor',
        pickerMode: 'new',
        projectId: id,
        editorPanel: 'timeline',
        selectedTrackId: null,
        inspectorOpen: false,
        focusMode: false,
        chatFullScreen: false,
        activeModal: null,
      });
    },
    [commitNav, flushActiveProject, notify, togglePlay]
  );

  const createProjectFromAssets = useCallback(
    (selected: AssetMeta[], opts?: { title?: string; replaceHistory?: boolean }): string => {
      if (playingRef.current) togglePlay(false);
      flushActiveProject();
      const id = 'proj_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5);
      const next = emptyProject();
      const firstVisual = selected.find((a) => a.type === 'video' || a.type === 'image');
      const fallbackTitle = firstVisual
        ? firstVisual.name.replace(/\.[^.]+$/, '').slice(0, 36)
        : new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
      next.meta.title = opts?.title?.trim() || fallbackTitle || 'Untitled Project';
      next.meta.ratio = inferRatioFromAssets(selected);

      for (const a of selected) {
        if (a.type === 'audio') {
          if (!next.audio.voice) {
            next.audio.voice = {
              asset: a.id,
              vol: 1,
              offset: 0,
              fade: 0.08,
              fadeIn: 0.08,
              fadeOut: 0.12,
              in: 0,
              out: Number((a.duration || 10).toFixed(2)),
              speed: 1,
              muted: false,
            };
          } else {
            next.audio.bgm = {
              asset: a.id,
              vol: 0.2,
              duck: true,
              loop: true,
              offset: 0,
              fadeIn: 0.25,
              fadeOut: 0.8,
              in: 0,
              out: Number((a.duration || 30).toFixed(2)),
              speed: 1,
              muted: false,
            };
          }
        } else {
          const tr = buildTrackFromAsset(a, next.tracks.length > 0, true, next.meta.ratio);
          if (tr) next.tracks.push(tr);
        }
      }

      const sanitized = sanitizeProject(next, assetMetaMapRef.current).project;
      const now = Date.now();
      const rec = summarizeProjectRecord(id, sanitized, assetMetaMapRef.current, undefined, now);

      activeProjectIdRef.current = id;
      setActiveProjectId(id);
      projectRef.current = sanitized;
      setProject(sanitized);
      setSavedProjects((prev) => {
        const list = [rec, ...prev];
        savedProjectsRef.current = list;
        writeSavedProjectsLS(list);
        return list;
      });
      undoStackRef.current = [];
      redoStackRef.current = [];
      setUndoStack([]);
      setRedoStack([]);
      playheadRef.current = 0;
      setPlayhead(0);
      setSelectedTransitionId(null);

      commitNav(
        {
          layer: 'screen',
          screen: 'editor',
          pickerMode: 'new',
          projectId: id,
          editorPanel: 'timeline',
          selectedTrackId: sanitized.tracks[0]?.id || null,
          inspectorOpen: false,
          focusMode: false,
          chatFullScreen: false,
          activeModal: null,
        },
        { replace: Boolean(opts?.replaceHistory) }
      );
      if (selected.length) notify(`Created project with ${selected.length} item${selected.length > 1 ? 's' : ''}`);
      return id;
    },
    [commitNav, flushActiveProject, notify, togglePlay, writeSavedProjectsLS]
  );

  const createBlankProjectAndEdit = useCallback(
    (opts?: { replaceHistory?: boolean }): string => {
      return createProjectFromAssets([], {
        title: `Project ${savedProjectsRef.current.length + 1}`,
        replaceHistory: opts?.replaceHistory,
      });
    },
    [createProjectFromAssets]
  );

  const createFromTemplate = useCallback(
    (templateId: string): string => {
      const tpl = templateById(templateId);
      if (!tpl) return createBlankProjectAndEdit();
      if (playingRef.current) togglePlay(false);
      flushActiveProject();
      const id = 'proj_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5);
      const built = sanitizeProject(tpl.build(), assetMetaMapRef.current).project;
      activeProjectIdRef.current = id;
      setActiveProjectId(id);
      projectRef.current = built;
      setProject(built);
      undoStackRef.current = [];
      redoStackRef.current = [];
      setUndoStack([]);
      setRedoStack([]);
      playheadRef.current = 0;
      setPlayhead(0);
      const tplPrev = getTemplatePreview(tpl);
      const firstCard = tplPrev.track.type === 'card' ? tplPrev.track.card : undefined;
      const rec: SavedProjectRecord = {
        id,
        title: built.meta.title || tpl.name,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        duration: Number(computeTimeline(built).total.toFixed(2)),
        clipCount: built.tracks.length,
        ratio: built.meta.ratio,
        templateId: tpl.id,
        templatePreview: {
          templateId: tpl.id,
          headline: tplPrev.beats[0]?.text || firstCard?.headline || tpl.name,
          badge: firstCard?.badge || '',
          bg1: firstCard?.bg1 || '#070B19',
          bg2: firstCard?.bg2 || '#143296',
          accent: firstCard?.accent || '#38BDF8',
          textColor: firstCard?.textColor || '#FFFFFF',
          duration: tplPrev.duration,
          beats: tplPrev.beats.map((b) => ({ duration: b.duration })),
        },
        project: built,
      };
      const next = [rec, ...savedProjectsRef.current];
      savedProjectsRef.current = next;
      setSavedProjects(next);
      writeSavedProjectsLS(next);
      // Fresh project = fresh chat session scope.
      activeThreadIdRef.current = null;
      setActiveThreadId(null);
      setChatLog([]);
      try {
        localStorage.removeItem(LS.ACTIVE_THREAD);
      } catch {}
      commitNav({
        layer: 'screen',
        screen: 'editor',
        pickerMode: 'new',
        projectId: id,
        editorPanel: 'timeline',
        selectedTrackId: built.tracks[0]?.id || null,
        inspectorOpen: false,
        focusMode: false,
        chatFullScreen: false,
        activeModal: null,
      });
      notify(`Started from “${tpl.name}” — make it yours`);
      return id;
    },
    [commitNav, createBlankProjectAndEdit, flushActiveProject, notify, setChatLog, togglePlay, writeSavedProjectsLS]
  );

  // Undo & project mutations
  const pushUndoSnapshot = useCallback((prevProj: Project) => {
    const snap = JSON.stringify(prevProj);
    const cur = undoStackRef.current;
    if (cur[cur.length - 1] !== snap) {
      const nextUndo = [...cur.slice(-24), snap];
      undoStackRef.current = nextUndo;
      setUndoStack(nextUndo);
    }
    if (redoStackRef.current.length) {
      redoStackRef.current = [];
      setRedoStack([]);
    }
  }, []);

  const saveUndoCheckpoint = useCallback(() => {
    pushUndoSnapshot(projectRef.current);
  }, [pushUndoSnapshot]);

  const updateProject = useCallback(
    (updater: (draft: Project) => void, recordUndo = true) => {
      const prev = projectRef.current;
      if (recordUndo) pushUndoSnapshot(prev);
      const draft = structuredClone(prev);
      updater(draft);
      const next = sanitizeProject(draft, assetMetaMapRef.current).project;
      projectRef.current = next;
      setProject(next);
    },
    [pushUndoSnapshot]
  );

  const replaceProject = useCallback(
    (nextProj: Project, recordUndo = true) => {
      const prev = projectRef.current;
      if (recordUndo) pushUndoSnapshot(prev);
      const next = sanitizeProject(nextProj, assetMetaMapRef.current).project;
      projectRef.current = next;
      setProject(next);
    },
    [pushUndoSnapshot]
  );

  const adaptActiveRatio = useCallback(
    (targetRatio: AspectRatio, smartFit = true) => {
      const prev = projectRef.current;
      if (prev.meta.ratio === targetRatio) return;
      const adapted = adaptProjectToRatio(prev, targetRatio, assetMetaMapRef.current, {
        fromRatio: prev.meta.ratio,
        smartFit,
      });
      replaceProject(adapted, true);
      notify(`Adapted layout & framing for ${targetRatio}`);
    },
    [notify, replaceProject]
  );

  const appendAssetsToActiveProject = useCallback(
    (selected: AssetMeta[], closePickerViaBack = true) => {
      if (!selected.length) return;
      let adaptedToRatio: AspectRatio | null = null;
      let blurredFitCount = 0;
      const curProj = projectRef.current;
      const hasExistingVisuals = curProj.tracks.length > 0;
      const firstVisual = selected.find(
        (a) => (a.type === 'video' || a.type === 'image') && a.width > 0 && a.height > 0
      );

      let workingBase = curProj;
      if (!hasExistingVisuals && firstVisual) {
        const detected = detectClosestProjectRatio(firstVisual.width, firstVisual.height, curProj.meta.ratio);
        if (detected !== curProj.meta.ratio) {
          workingBase = adaptProjectToRatio(curProj, detected, assetMetaMapRef.current, {
            fromRatio: curProj.meta.ratio,
            smartFit: true,
          });
          adaptedToRatio = detected;
        }
      }

      const targetRatio = workingBase.meta.ratio;
      const nextDraft = structuredClone(workingBase);
      for (const a of selected) {
        if (a.type === 'audio') {
          if (!nextDraft.audio.voice) {
            nextDraft.audio.voice = {
              asset: a.id,
              vol: 1,
              offset: 0,
              fade: 0.08,
              fadeIn: 0.08,
              fadeOut: 0.12,
              in: 0,
              out: Number((a.duration || 10).toFixed(2)),
              speed: 1,
              muted: false,
            };
          } else {
            nextDraft.audio.bgm = {
              asset: a.id,
              vol: 0.2,
              duck: true,
              loop: true,
              offset: 0,
              fadeIn: 0.25,
              fadeOut: 0.8,
              in: 0,
              out: Number((a.duration || 30).toFixed(2)),
              speed: 1,
              muted: false,
            };
          }
        } else {
          const tr = buildTrackFromAsset(a, nextDraft.tracks.length > 0, nextDraft.meta.fill !== false, targetRatio);
          if (tr) {
            if (tr.fit === 'contain-blur') blurredFitCount++;
            nextDraft.tracks.push(tr);
          }
        }
      }

      replaceProject(nextDraft, true);
      flushActiveProject(projectRef.current);
      const countLabel = `${selected.length} item${selected.length > 1 ? 's' : ''}`;
      if (adaptedToRatio) {
        notify(`Added ${countLabel} and adapted canvas to ${adaptedToRatio}`);
      } else if (blurredFitCount > 0) {
        notify(`Added ${countLabel} (auto-fitted to ${targetRatio})`);
      } else {
        notify(`Added ${countLabel} to timeline`);
      }
      if (closePickerViaBack) {
        if (navSnapRef.current.screen === 'picker' && navIdxRef.current > 0) {
          window.history.back();
        } else {
          commitNav({ layer: 'screen', screen: 'editor', editorPanel: 'timeline' }, { replace: true });
        }
      }
    },
    [commitNav, flushActiveProject, notify, replaceProject]
  );

  const renameProjectById = useCallback(
    (id: string, title: string) => {
      const clean = title.trim() || 'Untitled Project';
      if (activeProjectIdRef.current === id) {
        updateProject((d) => {
          d.meta.title = clean;
        });
      }
      setSavedProjects((prev) => {
        const next = prev.map((r) => {
          if (r.id !== id) return r;
          const p = structuredClone(r.project);
          p.meta.title = clean;
          return { ...r, title: clean, updatedAt: Date.now(), project: p };
        });
        savedProjectsRef.current = next;
        writeSavedProjectsLS(next);
        return next;
      });
      notify(`Renamed to "${clean}"`);
    },
    [notify, updateProject, writeSavedProjectsLS]
  );

  const duplicateProjectById = useCallback(
    (id: string) => {
      const src = savedProjectsRef.current.find((r) => r.id === id);
      if (!src) return;
      const copyId = 'proj_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5);
      const copyProj = structuredClone(src.project);
      copyProj.meta.title = `${src.title} Copy`;
      const now = Date.now();
      const rec = summarizeProjectRecord(copyId, copyProj, assetMetaMapRef.current, undefined, now);
      setSavedProjects((prev) => {
        const next = [rec, ...prev];
        savedProjectsRef.current = next;
        writeSavedProjectsLS(next);
        return next;
      });
      notify(`Duplicated "${src.title}"`);
    },
    [notify, writeSavedProjectsLS]
  );

  const deleteProjectById = useCallback(
    (id: string) => {
      setSavedProjects((prev) => {
        const next = prev.filter((r) => r.id !== id);
        savedProjectsRef.current = next;
        writeSavedProjectsLS(next);
        return next;
      });
      if (activeProjectIdRef.current === id) {
        activeProjectIdRef.current = null;
        setActiveProjectId(null);
        setProject(emptyProject());
      }
      notify('Deleted project');
    },
    [notify, writeSavedProjectsLS]
  );

  const undo = useCallback(() => {
    const u = undoStackRef.current;
    if (!u.length) return;
    const last = u[u.length - 1];
    const nextUndo = u.slice(0, -1);
    const nextRedo = [...redoStackRef.current.slice(-24), JSON.stringify(projectRef.current)];
    undoStackRef.current = nextUndo;
    redoStackRef.current = nextRedo;
    setUndoStack(nextUndo);
    setRedoStack(nextRedo);
    const next = sanitizeProject(JSON.parse(last), assetMetaMapRef.current).project;
    projectRef.current = next;
    setProject(next);
    requestAnimationFrame(() => renderFrameNowRef.current(playheadRef.current));
    notify('Undid change');
  }, [notify]);

  const redo = useCallback(() => {
    const r = redoStackRef.current;
    if (!r.length) return;
    const last = r[r.length - 1];
    const nextRedo = r.slice(0, -1);
    const nextUndo = [...undoStackRef.current.slice(-24), JSON.stringify(projectRef.current)];
    redoStackRef.current = nextRedo;
    undoStackRef.current = nextUndo;
    setRedoStack(nextRedo);
    setUndoStack(nextUndo);
    const next = sanitizeProject(JSON.parse(last), assetMetaMapRef.current).project;
    projectRef.current = next;
    setProject(next);
    requestAnimationFrame(() => renderFrameNowRef.current(playheadRef.current));
    notify('Redid change');
  }, [notify]);

  // Rolling crash-recovery snapshots
  const saveSnapshotNow = useCallback(() => {
    const j = JSON.stringify(projectRef.current);
    if (j.length > 400000) return;
    setSnapshots((prev) => {
      const next: ProjectSnapshot[] = [
        {
          t: Date.now(),
          title: projectRef.current.meta.title || 'Videen',
          clips: projectRef.current.tracks.length,
          j,
        },
        ...prev,
      ].slice(0, 6);
      try {
        localStorage.setItem(LS.S, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden && activeProjectIdRef.current) {
        flushActiveProject();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [flushActiveProject]);

  const scanAllMedia = useCallback(
    async (silent = false) => {
      const ids = [...new Set(projectRef.current.tracks.map((t) => t.asset).filter((x): x is string => Boolean(x)))];
      let scanned = 0;
      const newNotes: Record<string, Project['notes'][string]> = { ...(projectRef.current.notes || {}) };
      for (const id of ids) {
        if (!silent || !newNotes[id]?.freeRects) {
          const meta = assetMetaMapRef.current.get(id);
          if (meta) {
            let vidUrl = meta.type === 'video' ? videoUrlCacheRef.current.get(id) : undefined;
            let revokeTmp = false;
            if (meta.type === 'video' && !vidUrl && meta.blob) {
              vidUrl = URL.createObjectURL(meta.blob);
              revokeTmp = true;
            }
            try {
              const note = await scanAssetSceneNote(
                meta,
                previewBitmapCacheRef.current.get(id),
                newNotes[id],
                vidUrl
              );
              if (note) {
                newNotes[id] = note;
                scanned++;
              }
            } finally {
              if (revokeTmp && vidUrl) URL.revokeObjectURL(vidUrl);
            }
          }
        }
      }
      if (scanned > 0) {
        updateProject((d) => {
          d.notes = newNotes;
        }, false);
      }
      if (!silent) notify(scanned ? `Analyzed free space & motion zones on ${scanned} clip(s)` : 'All clips already scanned');
    },
    [notify, updateProject]
  );

  // Automatic silent spatial free-space & motion scan
  useEffect(() => {
    if (!assets.length || screen !== 'editor') return;
    const missing = project.tracks.some((t) => t.asset && assetMetaMapRef.current.has(t.asset) && !project.notes?.[t.asset]?.freeRects);
    if (!missing) return;
    const timer = window.setTimeout(() => {
      scanAllMedia(true);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [assets, project.tracks, project.notes, scanAllMedia, screen]);

  const importFilesToLibrary = useCallback(
    async (fileList: FileList | File[]): Promise<AssetMeta[]> => {
      const files = Array.from(fileList || []);
      if (!files.length) return [];
      navigator.storage?.persist?.().catch(() => {});
      const newAssets: AssetMeta[] = [];

      for (const f of files) {
        const uid = 'a_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
        const m = f.type || '';
        const ext = (f.name.split('.').pop() || '').toLowerCase();

        if (m.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext)) {
          try {
            const b = await createImageBitmap(f);
            const th = makeThumbDataUrl(b, b.width, b.height);
            const rec: AssetMeta = {
              id: uid,
              type: 'image',
              name: f.name,
              mime: m || 'image/png',
              blob: f,
              width: b.width,
              height: b.height,
              duration: 2.8,
              thumbUrl: th,
              hasAudio: false,
            };
            b.close();
            await idbPutAsset(rec);
            assetMetaMapRef.current.set(uid, rec);
            previewBitmapCacheRef.current.set(uid, await makePreviewBitmap(f));
            newAssets.push(rec);
          } catch {
            notify(`Skipped ${f.name}`, true);
          }
        } else if (m.startsWith('video/') || ['mp4', 'mov', 'webm', 'm4v'].includes(ext)) {
          const inf = await extractVideoMeta(f);
          const rec: AssetMeta = {
            id: uid,
            type: 'video',
            name: f.name,
            mime: m || 'video/mp4',
            blob: f,
            width: inf.vw,
            height: inf.vh,
            duration: inf.dur,
            thumbUrl: inf.thumbUrl,
            hasAudio: Boolean(inf.audioBuf),
          };
          await idbPutAsset(rec);
          assetMetaMapRef.current.set(uid, rec);
          videoUrlCacheRef.current.set(uid, inf.url);
          if (inf.audioBuf) audioBufferCacheRef.current.set(uid, inf.audioBuf);
          newAssets.push(rec);
        } else if (m.startsWith('audio/') || ['mp3', 'wav', 'm4a', 'ogg', 'aac', 'flac'].includes(ext)) {
          try {
            const buf = await getAudioCtx().decodeAudioData(await f.arrayBuffer());
            const rec: AssetMeta = {
              id: uid,
              type: 'audio',
              name: f.name,
              mime: m || 'audio/mpeg',
              blob: f,
              width: 0,
              height: 0,
              duration: buf.duration,
              thumbUrl: '',
              hasAudio: true,
            };
            await idbPutAsset(rec);
            assetMetaMapRef.current.set(uid, rec);
            audioBufferCacheRef.current.set(uid, buf);
            newAssets.push(rec);
          } catch {
            notify(`Cannot decode ${f.name}`, true);
          }
        }
      }

      if (newAssets.length > 0) {
        setAssets((prev) => [...newAssets, ...prev]);
      }
      return newAssets;
    },
    [notify]
  );

  const importProjectZip = useCallback(
    async (file: File): Promise<boolean> => {
      const { parseProjectZip, bundleAssetToMeta } = await import('../engine/projectZip');
      const bundle = await parseProjectZip(new Uint8Array(await file.arrayBuffer()));
      if (!bundle.project || typeof bundle.project !== 'object') {
        throw new Error('Invalid project bundle');
      }

      const hydrated: AssetMeta[] = [];
      const importedIds = new Set<string>();

      for (const entry of bundle.assets) {
        const rec = bundleAssetToMeta(entry);
        if (rec.type === 'image') {
          try {
            const b = await createImageBitmap(rec.blob);
            rec.width = rec.width || b.width;
            rec.height = rec.height || b.height;
            rec.thumbUrl = makeThumbDataUrl(b, b.width, b.height);
            b.close();
            previewBitmapCacheRef.current.get(rec.id)?.close?.();
            previewBitmapCacheRef.current.set(rec.id, await makePreviewBitmap(rec.blob));
          } catch {}
        } else if (rec.type === 'video') {
          try {
            const prevUrl = videoUrlCacheRef.current.get(rec.id);
            if (prevUrl) URL.revokeObjectURL(prevUrl);
            const vFile = new File([rec.blob], rec.name, { type: rec.mime });
            const inf = await extractVideoMeta(vFile);
            rec.width = rec.width || inf.vw;
            rec.height = rec.height || inf.vh;
            rec.duration = rec.duration || inf.dur;
            rec.thumbUrl = inf.thumbUrl;
            rec.hasAudio = Boolean(inf.audioBuf ?? rec.hasAudio);
            videoUrlCacheRef.current.set(rec.id, inf.url);
            if (inf.audioBuf) audioBufferCacheRef.current.set(rec.id, inf.audioBuf);
          } catch {}
        } else if (rec.type === 'audio') {
          try {
            const buf = await getAudioCtx().decodeAudioData(await rec.blob.arrayBuffer());
            if (!rec.duration) rec.duration = buf.duration;
            rec.hasAudio = true;
            audioBufferCacheRef.current.set(rec.id, buf);
          } catch {}
        }

        await idbPutAsset(rec);
        assetMetaMapRef.current.set(rec.id, rec);
        hydrated.push(rec);
        importedIds.add(rec.id);
      }

      if (hydrated.length > 0) {
        setAssets((prev) => [...hydrated, ...prev.filter((a) => !importedIds.has(a.id))]);
      }

      const sanitized = sanitizeProject(bundle.project as Project, assetMetaMapRef.current);
      replaceProject(sanitized.project, true);
      setSelectedTrackId(sanitized.project.tracks[0]?.id || null);
      setSelectedTransitionId(null);
      seek(0);
      notify(`Imported bundle (${hydrated.length} file${hydrated.length === 1 ? '' : 's'})`);
      return true;
    },
    [notify, replaceProject, seek]
  );

  const handleUploadedFiles = useCallback(
    async (fileList: FileList | File[]): Promise<AssetMeta[]> => {
      const imported = await importFilesToLibrary(fileList);
      if (!imported.length) return [];
      if (navSnapRef.current.screen === 'projects') {
        createProjectFromAssets(imported);
      } else if (navSnapRef.current.screen === 'editor') {
        appendAssetsToActiveProject(imported, false);
        setTimeout(() => scanAllMedia(true), 50);
      }
      return imported;
    },
    [appendAssetsToActiveProject, createProjectFromAssets, importFilesToLibrary, scanAllMedia]
  );

  const attachAudioAsset = useCallback(
    (slot: 'voice' | 'bgm', asset: AssetMeta) => {
      const dur = Number((asset.duration || audioBufferCacheRef.current.get(asset.id)?.duration || 10).toFixed(2));
      updateProject((d) => {
        if (slot === 'voice') {
          d.audio.voice = {
            asset: asset.id,
            vol: 1,
            offset: 0,
            fade: 0.08,
            fadeIn: 0.08,
            fadeOut: 0.12,
            in: 0,
            out: dur,
            speed: 1,
            muted: false,
          };
        } else {
          d.audio.bgm = {
            asset: asset.id,
            vol: 0.2,
            duck: true,
            loop: true,
            offset: 0,
            fadeIn: 0.25,
            fadeOut: 0.8,
            in: 0,
            out: dur,
            speed: 1,
            muted: false,
          };
        }
      });
      notify(`Attached ${slot === 'voice' ? 'voiceover' : 'music'}`);
    },
    [notify, updateProject]
  );

  const saveAudioBlobToSlot = useCallback(
    async (slot: 'voice' | 'bgm', blob: Blob, name: string) => {
      try {
        const uid = 'a_' + Date.now().toString(36);
        const buf = await getAudioCtx().decodeAudioData(await blob.arrayBuffer());
        const rec: AssetMeta = {
          id: uid,
          type: 'audio',
          name,
          mime: blob.type || 'audio/webm',
          blob,
          width: 0,
          height: 0,
          duration: buf.duration,
          thumbUrl: '',
          hasAudio: true,
        };
        await idbPutAsset(rec);
        assetMetaMapRef.current.set(uid, rec);
        audioBufferCacheRef.current.set(uid, buf);
        setAssets((prev) => [rec, ...prev]);
        attachAudioAsset(slot, rec);
      } catch {
        notify(`Could not decode ${name}`, true);
      }
    },
    [attachAudioAsset, notify]
  );

  const pickAudioSlot = useCallback(
    async (slot: 'voice' | 'bgm', file: File) => {
      await saveAudioBlobToSlot(slot, file, file.name);
    },
    [saveAudioBlobToSlot]
  );

  const addBlankCard = useCallback(() => {
    const id = 't_' + Math.random().toString(36).slice(2, 7);
    updateProject((d) => {
      const hasPrev = d.tracks.length > 0;
      d.tracks.push({
        id,
        type: 'card',
        label: 'Title Card',
        duration: 2.6,
        fit: 'cover',
        look: 'none',
        brightness: 0,
        contrast: 0,
        card: {
          headline: 'YOUR HEADLINE\nGOES HERE',
          subtext: 'Customize text & colors',
          badge: 'NEW',
          bg1: '#070B19',
          bg2: '#143296',
          accent: '#EF4444',
          textColor: '#FFFFFF',
          layout: 'center',
        },
        anim: { ease: 'easeOut', ...structuredClone(ANIM_PRESETS.zoomIn) },
        transition: { type: hasPrev ? 'fade' : 'cut', sec: hasPrev ? 0.25 : 0 },
        fx: [],
      });
    });
    openClipInspector(id, 'basics');
  }, [openClipInspector, updateProject]);

  const splitAtPlayhead = useCallback(() => {
    const sp = computeTimeline(projectRef.current).spans.find(
      (s) => playheadRef.current > s.start + 0.15 && playheadRef.current < s.end - 0.15
    );
    if (!sp) {
      notify('Move playhead inside a clip to split', true);
      return;
    }
    updateProject((d) => {
      const tr = d.tracks[sp.index];
      const off = playheadRef.current - sp.start;
      const rt = structuredClone(tr);
      rt.id = 't_' + Math.random().toString(36).slice(2, 7);
      rt.label = (tr.label || 'Clip') + ' (2)';
      rt.transition = { type: 'cut', sec: 0 };
      if (tr.type === 'video') {
        const ss = (tr.in || 0) + off * (tr.speed || 1);
        rt.in = Number(ss.toFixed(2));
        tr.out = Number(ss.toFixed(2));
      } else {
        rt.duration = Number((sp.dur - off).toFixed(2));
        tr.duration = Number(off.toFixed(2));
      }
      d.tracks.splice(sp.index + 1, 0, rt);
    });
    notify('Split clip');
  }, [notify, updateProject]);

  const duplicateTrack = useCallback(
    (id: string) => {
      updateProject((d) => {
        const i = d.tracks.findIndex((t) => t.id === id);
        if (i < 0) return;
        const c = structuredClone(d.tracks[i]);
        c.id = 't_' + Date.now().toString(36).slice(-5);
        c.label += ' Copy';
        d.tracks.splice(i + 1, 0, c);
      });
      notify('Duplicated clip');
    },
    [notify, updateProject]
  );

  const deleteTrack = useCallback(
    (id: string) => {
      updateProject((d) => {
        d.tracks = d.tracks.filter((t) => t.id !== id);
      });
      setSelectedTrackId((prev) => {
        if (prev === id) {
          if (navSnapRef.current.inspectorOpen) setInspectorOpen(false);
          return null;
        }
        return prev;
      });
      notify('Removed clip');
    },
    [notify, setInspectorOpen, updateProject]
  );

  const moveTrack = useCallback(
    (index: number, delta: number) => {
      const tg = index + delta;
      if (tg < 0 || tg >= projectRef.current.tracks.length) return;
      updateProject((d) => {
        [d.tracks[index], d.tracks[tg]] = [d.tracks[tg], d.tracks[index]];
      });
    },
    [updateProject]
  );

  const useAssetFromPool = useCallback(
    (a: AssetMeta) => {
      appendAssetsToActiveProject([a], false);
    },
    [appendAssetsToActiveProject]
  );

  const purgeUnusedMedia = useCallback(async () => {
    const used = new Set<string>();
    const collect = (p: Project) => {
      p.tracks.forEach((t) => {
        if (t.asset) used.add(t.asset);
      });
      if (p.audio.voice?.asset) used.add(p.audio.voice.asset);
      if (p.audio.bgm?.asset) used.add(p.audio.bgm.asset);
    };
    collect(projectRef.current);
    savedProjectsRef.current.forEach((r) => collect(r.project));

    let n = 0;
    for (const id of Array.from(assetMetaMapRef.current.keys())) {
      if (!used.has(id)) {
        await idbDelAsset(id);
        assetMetaMapRef.current.delete(id);
        previewBitmapCacheRef.current.get(id)?.close?.();
        previewBitmapCacheRef.current.delete(id);
        audioBufferCacheRef.current.delete(id);
        const u = videoUrlCacheRef.current.get(id);
        if (u) {
          URL.revokeObjectURL(u);
          videoUrlCacheRef.current.delete(id);
        }
        n++;
      }
    }
    setAssets(Array.from(assetMetaMapRef.current.values()));
    notify(n ? `Freed ${n} unused file(s)` : 'All uploaded media is in use');
  }, [notify]);

  const cutLongPauses = useCallback(() => {
    const words = projectRef.current.captions.transcriptWords || [];
    if (words.length < 2) {
      notify('Transcribe your voice first (Auto-Transcribe), then pauses can be cut', true);
      return;
    }
    const gaps = findSilenceGaps(words);
    if (!gaps.length) {
      notify('No long pauses found — your speech is already tight');
      return;
    }
    const res = cutSilences(projectRef.current, gaps);
    if (!res.removedSec) {
      notify('No pauses could be cut from the clips', true);
      return;
    }
    replaceProject(res.project, true);
    notify(`Cut ${res.gapsRemoved} pause${res.gapsRemoved === 1 ? '' : 's'} (−${res.removedSec.toFixed(1)}s) — Undo brings them back`);
  }, [notify, replaceProject]);

  const normalizeLoudness = useCallback(async () => {
    try {
      const cur = structuredClone(projectRef.current);
      // Measure at unity master gain so the plan is absolute, not relative.
      cur.audio.masterGain = 1;
      const { spans, total } = computeTimeline(cur);
      const mixed = await mixProjectAudioOffline(cur, spans, total, audioBufferCacheRef.current);
      if (!mixed) {
        notify('Add voice, music, or video sound first', true);
        return;
      }
      const stats = measureLoudness(mixed);
      const plan = planNormalize(stats, -14);
      if (Math.abs(plan.gainDb) < 0.5) {
        notify(
          plan.ceilingLimited
            ? `Audio is ${stats.integratedLufs.toFixed(1)} LUFS but peaks are already at the ceiling — loudness can't rise without clipping`
            : `Audio is already at ${stats.integratedLufs.toFixed(1)} LUFS — nicely loud`
        );
        return;
      }
      updateProject((d) => {
        d.audio.masterGain = Number(plan.gain.toFixed(3));
      });
      notify(
        `Cleaned audio: ${stats.integratedLufs.toFixed(1)} → ~${plan.predictedLufs} LUFS (${plan.gainDb > 0 ? '+' : ''}${plan.gainDb} dB${plan.ceilingLimited ? ', peak-limited' : ''}) — Undo resets it`
      );
    } catch (e: unknown) {
      notify((e as Error)?.message || 'Loudness clean-up failed', true);
    }
  }, [notify, updateProject]);

  const autoPlaceCaptionsY = useCallback(async () => {
    await scanAllMedia(true);
    const votes: Record<number, number> = { 0.15: 0, 0.5: 0, 0.8: 0 };
    projectRef.current.tracks.forEach((t) => {
      const y = t.asset ? projectRef.current.notes?.[t.asset]?.bestTextY : undefined;
      if (y) votes[y] = (votes[y] || 0) + getTrackDuration(t);
    });
    const sorted = Object.entries(votes).sort((a, b) => b[1] - a[1]);
    if (!sorted[0][1]) {
      notify('Add photo or video clips first', true);
      return;
    }
    const bestY = Number(sorted[0][0]);
    updateProject((d) => {
      d.captions.style.y = bestY;
    });
    notify(`Moved captions to calmest band (Y=${bestY})`);
  }, [notify, scanAllMedia, updateProject]);

  const runVisionDescribe = useCallback(async () => {
    const ids = [...new Set(projectRef.current.tracks.map((t) => t.asset).filter((x): x is string => Boolean(x)))];
    if (!ids.length) {
      notify('Add photo or video clips first', true);
      return;
    }
    setAiBusy(true);
    let ok = 0;
    try {
      const nextNotes = { ...(projectRef.current.notes || {}) };
      for (const id of ids) {
        const m = assetMetaMapRef.current.get(id);
        let du = '';
        if (m?.type === 'image' && previewBitmapCacheRef.current.has(id)) {
          const bm = previewBitmapCacheRef.current.get(id)!;
          const c = document.createElement('canvas');
          const s = Math.min(1, 512 / Math.max(bm.width, bm.height));
          c.width = Math.round(bm.width * s);
          c.height = Math.round(bm.height * s);
          c.getContext('2d')!.drawImage(bm, 0, 0, c.width, c.height);
          du = c.toDataURL('image/jpeg', 0.8);
        } else if (m?.thumbUrl) {
          du = m.thumbUrl;
        }
        if (!du) continue;
        const r = await callServerAI(
          'JSON ONLY: {"desc":"max 16 words","mood":"1-2 words","textSpace":"top|middle|bottom|none"}',
          du,
          undefined,
          byokRef.current
        );
        const mat = r.match(/\{[\s\S]*\}/);
        if (mat) {
          const v = JSON.parse(mat[0]);
          nextNotes[id] = { ...(nextNotes[id] || {}), name: m?.name, desc: v.desc, mood: v.mood, aiTextSpace: v.textSpace };
          ok++;
        }
      }
      updateProject((d) => {
        d.notes = nextNotes;
      });
      notify(`AI described ${ok} scene(s)`);
    } catch (e: unknown) {
      notify((e as Error)?.message || 'Vision scan failed', true);
    } finally {
      setAiBusy(false);
    }
  }, [notify, updateProject]);

  const setByok = useCallback((next: ByokConfig) => {
    const prevBase = normBaseUrl(byokRef.current.baseUrl);
    const nextBase = normBaseUrl(next.baseUrl);
    setByokState(next);
    byokRef.current = next;
    if (prevBase !== nextBase) {
      setAvailableModels([]);
      setModelsError(null);
    }
    try {
      localStorage.setItem(LS.K, JSON.stringify(next));
    } catch {}
  }, []);

  const fetchModels = useCallback(
    async (overrideBase?: string, overrideKey?: string): Promise<string[]> => {
      const base = overrideBase ?? byokRef.current.baseUrl;
      const key = overrideKey ?? byokRef.current.apiKey;
      setModelsLoading(true);
      setModelsError(null);
      try {
        const list = await fetchProviderModels(base, key);
        setAvailableModels(list);
        if (list.length > 0 && !list.includes(byokRef.current.model)) {
          setByok({ ...byokRef.current, model: list[0] });
        }
        notify(`Loaded ${list.length} model(s)`);
        return list;
      } catch (e: unknown) {
        const msg = (e as Error)?.message || 'Could not list models';
        setModelsError(msg);
        notify(msg, true);
        return [];
      } finally {
        setModelsLoading(false);
      }
    },
    [notify, setByok]
  );

  const persistChat = useCallback((updater: (prev: AiChatEntry[]) => AiChatEntry[]) => {
    setChatLog((prev) => {
      const tid = activeThreadIdRef.current;
      const stamped = prev.map((m) => (tid && !m.threadId ? { ...m, threadId: tid } : m));
      const next = updater(stamped).slice(-200);
      try {
        const serializable = next.map(({ videoUrl: _v, ...rest }) => rest);
        localStorage.setItem(LS.C, JSON.stringify(serializable));
      } catch {}
      idbSaveEntries(next);
      const firstMe = next.find((m) => m.kind === 'me');
      if (tid && firstMe) {
        setChatThreads((threads) => {
          const exists = threads.some((t) => t.id === tid);
          const updated = exists
            ? threads.map((t) =>
                t.id === tid
                  ? { ...t, updatedAt: Date.now(), entryCount: next.length }
                  : t
              )
            : [
                {
                  id: tid,
                  title: firstMe.text.slice(0, 48),
                  projectId: activeProjectIdRef.current,
                  createdAt: Date.now(),
                  updatedAt: Date.now(),
                  entryCount: next.length,
                },
                ...threads,
              ];
          try {
            localStorage.setItem(LS.THREADS, JSON.stringify(updated));
          } catch {}
          idbSaveThreads(updated);
          return updated;
        });
      }
      return next;
    });
  }, []);

  const copyRawText = useCallback(async (text: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
    try {
      const a = document.createElement('textarea');
      a.value = text;
      a.setAttribute('readonly', '');
      a.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
      document.body.appendChild(a);
      a.focus();
      a.select();
      const ok = document.execCommand('copy');
      a.remove();
      if (ok) return true;
    } catch {}
    return false;
  }, []);

  const toggleAiRef = useCallback(
    (item: Omit<AiReference, 'id'> & { id?: string }) => {
      const refId =
        item.id ||
        `${item.kind}:${item.trackId || ''}:${item.overlayId || ''}:${item.clipIndex ?? ''}:${item.label}`;
      setAiRefs((prev) => {
        const exists = prev.some((r) => r.id === refId);
        if (exists) {
          notify(`Removed ${item.label} from AI refs`);
          return prev.filter((r) => r.id !== refId);
        }
        notify(`Pinned ${item.label} to AI context`);
        return [...prev.slice(-7), { ...item, id: refId }];
      });
    },
    [notify]
  );

  const removeAiRef = useCallback((id: string) => {
    setAiRefs((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const clearAiRefs = useCallback(() => {
    setAiRefs([]);
  }, []);

  const applyPastedSnippetToTrack = useCallback(
    (trackId: string, rawCode: string): boolean => {
      try {
        const parsed = parsePastedSnippet(rawCode);
        if (parsed.kind === 'fx') {
          disabledCustomFx.delete(parsed.id);
          setFxVault((prev) => ({ ...prev, [parsed.id]: parsed.def }));
          updateProject((d) => {
            d.customFx[parsed.id] = parsed.def;
            const t = d.tracks.find((x) => x.id === trackId);
            if (t) {
              t.fx = [...(t.fx || []).filter((f) => f.id !== parsed.id), { id: parsed.id, params: structuredClone(parsed.def.params) }];
            }
          });
        } else {
          updateProject((d) => {
            const t = d.tracks.find((x) => x.id === trackId);
            if (!t) return;
            if (parsed.kind === 'transition') t.transition = parsed.transition;
            else if (parsed.kind === 'motion') t.anim = parsed.anim;
            else if (parsed.kind === 'look') Object.assign(t, parsed.patch);
          });
        }
        notify(`Applied ${parsed.label}`);
        return true;
      } catch (e: unknown) {
        notify((e as Error)?.message || 'Could not parse snippet', true);
        return false;
      }
    },
    [notify, updateProject]
  );

  const addSkill = useCallback((name = 'custom-skill.md', content = '# Custom Editing Rule\n- '): string => {
    const id = 'skill_' + Date.now().toString(36).slice(-5);
    setSkills((prev) => [...prev, { id, name, content, enabled: true }]);
    return id;
  }, []);

  const updateSkill = useCallback((id: string, patch: Partial<SkillDoc>) => {
    setSkills((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }, []);

  const toggleSkill = useCallback((id: string) => {
    setSkills((prev) => prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)));
  }, []);

  const deleteSkill = useCallback((id: string) => {
    setSkills((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const resetDefaultSkills = useCallback(() => {
    setSkills(structuredClone(DEFAULT_SKILLS));
    notify('Restored default skills.md prompts');
  }, [notify]);

  const copyBriefText = useCallback(
    async (request?: string) => {
      const brief = buildCompactBrief(projectRef.current, assetMetaMapRef.current, {
        includeSkill: true,
        skills: skillsRef.current,
        pinnedRefs: aiRefsRef.current,
        availableCustomFx: Object.keys(fxVaultRef.current),
        availableCustomAnims: Object.keys(animVaultRef.current),
        availableCustomTransitions: Object.keys(transVaultRef.current),
      });
      const recent = chatLog
        .filter((m) => m.kind === 'me' || (m.kind === 'ai' && !m.err))
        .slice(-6)
        .map((m) => `${m.kind === 'me' ? 'user' : 'assistant'}: ${m.text}`)
        .join('\n');
      const full =
        brief +
        (recent ? `\n\n## Conversation\n${recent}` : '') +
        (request ? `\n\n## Request\n${request}` : '');
      const ok = await copyRawText(full);
      if (ok) notify('Copied AI Brief to clipboard');
      else notify('Clipboard blocked — copy manually from Paste modal', true);
      return ok;
    },
    [chatLog, copyRawText, notify]
  );

  const renderEntryClip = useCallback(
    async (
      entryId: string,
      nextProj: Project,
      nextVault: Record<string, CustomFxDef>,
      focusSpan: FocusSpan,
      nextAnimVault: Record<string, CustomAnimDef> = animVaultRef.current,
      nextTransVault: Record<string, CustomTransDef> = transVaultRef.current
    ) => {
      const expVid = expVidRef.current;
      if (!expVid || !nextProj.tracks.length) {
        persistChat((prev) => prev.map((m) => (m.id === entryId ? { ...m, status: 'done', renderPct: 100 } : m)));
        return;
      }
      try {
        const seg = await (await loadExporter()).renderSegmentPreview({
          project: nextProj,
          fxVault: nextVault,
          animVault: nextAnimVault,
          transVault: nextTransVault,
          assetMetaMap: assetMetaMapRef.current,
          videoUrlCache: videoUrlCacheRef.current,
          audioBufferCache: audioBufferCacheRef.current,
          expVid,
          startSec: focusSpan.start,
          endSec: focusSpan.end,
          onProgress: (pct) => {
            setChatLog((prev) => prev.map((m) => (m.id === entryId ? { ...m, renderPct: pct } : m)));
          },
        });
        persistChat((prev) =>
          prev.map((m) =>
            m.id === entryId
              ? {
                  ...m,
                  status: 'done',
                  videoUrl: seg.videoUrl,
                  poster: seg.poster || m.poster,
                  renderPct: 100,
                }
              : m
          )
        );
      } catch {
        setTimeout(() => {
          const c = canvasRef.current;
          let poster: string | undefined;
          try {
            poster = c?.toDataURL('image/jpeg', 0.65);
          } catch {}
          persistChat((prev) =>
            prev.map((m) => (m.id === entryId ? { ...m, status: 'done', poster: poster || m.poster, renderPct: 100 } : m))
          );
        }, 120);
      }
    },
    [persistChat]
  );

  const jumpToClipEdit = useCallback(
    (focusSpan: FocusSpan) => {
      const exists = focusSpan.trackId && projectRef.current.tracks.some((t) => t.id === focusSpan.trackId);
      seek(focusSpan.start + 0.02);
      if (exists && focusSpan.trackId) {
        openClipInspector(focusSpan.trackId, 'basics');
      } else {
        openEditorPanel('timeline');
      }
    },
    [openClipInspector, openEditorPanel, seek]
  );

  const applyAiJsonText = useCallback(
    (raw: string, existingEntryId?: string, opts?: { forceApply?: boolean }): boolean => {
      try {
        const slidePayload = parseAiSlideDeckPayload(raw);
        if (slidePayload) {
          const entryId = existingEntryId || 'res_' + Date.now();
          setSlideDeck(slidePayload.slideDeck);
          persistChat((prev) => {
            const base = prev.map((m) =>
              m.kind === 'req' && m.state !== 'done' ? { ...m, state: 'done' as const } : m
            );
            const payload: AiChatEntry = {
              id: entryId,
              kind: 'ai',
              intent: 'slides',
              text: slidePayload.summary,
              status: 'done',
              slideDeck: slidePayload.slideDeck,
              actions: [{ label: 'Open Social Slides', kind: 'open_slides' }],
            };
            if (existingEntryId && base.some((m) => m.id === existingEntryId)) {
              return base.map((m) => (m.id === existingEntryId ? payload : m));
            }
            return [...base, payload];
          });
          notify('Slide storyboard ready in Social Slides');
          return true;
        }

        // Fast conversational path: plain text or JSON with ops: [] never mutates the project,
        // never moves the playhead, and never mounts a heavy video preview card.
        const chatReply = parseConversationalAiReply(raw);
        if (chatReply) {
          const entryId = existingEntryId || 'ai_' + Date.now();
          persistChat((prev) => {
            const base = prev.map((m) =>
              m.kind === 'req' && m.state !== 'done' ? { ...m, state: 'done' as const } : m
            );
            const payload: AiChatEntry = {
              id: entryId,
              kind: 'ai',
              intent: 'chat',
              text: chatReply.text,
              status: 'done',
              ...(chatReply.question ? { question: chatReply.question } : {}),
              ...(chatReply.choices ? { choices: chatReply.choices } : {}),
              ...(chatReply.actions ? { actions: chatReply.actions } : {}),
            };
            if (existingEntryId && base.some((m) => m.id === existingEntryId)) {
              return base.map((m) => (m.id === existingEntryId ? payload : m));
            }
            return [...base, payload];
          });
          return true;
        }

        const res = applyAiOps(
          raw,
          projectRef.current,
          assetMetaMapRef.current,
          fxVaultRef.current,
          animVaultRef.current,
          transVaultRef.current
        );

        // Guard against any empty-ops JSON payload reaching the mutation/player path.
        if (!res.hasMutations) {
          const entryId = existingEntryId || 'ai_' + Date.now();
          persistChat((prev) => {
            const base = prev.map((m) =>
              m.kind === 'req' && m.state !== 'done' ? { ...m, state: 'done' as const } : m
            );
            const payload: AiChatEntry = {
              id: entryId,
              kind: 'ai',
              intent: 'chat',
              text: res.summary,
              status: 'done',
              ...(res.proposalMeta.question ? { question: res.proposalMeta.question } : {}),
              ...(res.proposalMeta.choices ? { choices: res.proposalMeta.choices } : {}),
            };
            if (existingEntryId && base.some((m) => m.id === existingEntryId)) {
              return base.map((m) => (m.id === existingEntryId ? payload : m));
            }
            return [...base, payload];
          });
          return true;
        }

        const shouldStage = !opts?.forceApply && (res.proposalMeta.mode === 'proposal' || reviewBeforeApplyRef.current);
        const entryId = existingEntryId || 'res_' + Date.now();

        if (shouldStage) {
          const { sampleProject, sampleSpan } = buildSamplePreviewProject(
            res.project,
            res.nextAnimVault,
            res.nextTransVault,
            res.nextVault,
            res.proposalMeta
          );
          const payload: AiChatEntry = {
            id: entryId,
            kind: 'res',
            text: res.summary,
            status: 'proposal',
            renderPct: 100,
            tags: res.tags,
            scratchpad: res.scratchpad,
            ratio: sampleProject.meta.ratio,
            focusSpan: sampleSpan,
            question: res.proposalMeta.question,
            choices: res.proposalMeta.choices,
            proposal: {
              raw,
              ...res.proposalMeta,
              stagedProject: sampleProject,
              stagedFxVault: res.nextVault,
              stagedAnimVault: res.nextAnimVault,
              stagedTransVault: res.nextTransVault,
            },
          };
          persistChat((prev) => {
            const base = prev.map((m) =>
              m.kind === 'req' && m.state !== 'done'
                ? { ...m, state: 'done' as const }
                : m.kind === 'res'
                ? { ...m, undone: false }
                : m
            );
            if (existingEntryId && base.some((m) => m.id === existingEntryId)) {
              return base.map((m) => (m.id === existingEntryId ? payload : m));
            }
            return [...base, payload];
          });
          notify('Sample ready to review in chat');
          return true;
        }

        fxVaultRef.current = res.nextVault;
        animVaultRef.current = res.nextAnimVault;
        transVaultRef.current = res.nextTransVault;
        setFxVault(res.nextVault);
        setAnimVault(res.nextAnimVault);
        setTransVault(res.nextTransVault);
        replaceProject(res.project, true);
        seek(pickShowcaseTime(res.project, res.focusSpan));
        notify(res.fixed ? `${res.summary} (${res.fixed} auto-fixed)` : res.summary);

        persistChat((prev) => {
          const base = prev.map((m) =>
            m.kind === 'req' && m.state !== 'done'
              ? { ...m, state: 'done' as const }
              : m.kind === 'res'
              ? { ...m, undone: false }
              : m
          );
          const payload: AiChatEntry = {
            id: entryId,
            kind: 'res',
            text: res.summary,
            status: 'done',
            renderPct: 100,
            tags: res.tags,
            scratchpad: res.scratchpad,
            ratio: res.project.meta.ratio,
            focusSpan: res.focusSpan,
            question: res.proposalMeta.question,
            choices: res.proposalMeta.choices,
          };
          if (existingEntryId && base.some((m) => m.id === existingEntryId)) {
            return base.map((m) => (m.id === existingEntryId ? payload : m));
          }
          return [...base, payload];
        });
        return true;
      } catch (e: unknown) {
        const msg = (e as Error)?.message || 'Invalid JSON reply';
        persistChat((prev) => {
          const cleaned = existingEntryId ? prev.filter((m) => m.id !== existingEntryId) : prev;
          return [
            ...cleaned,
            { id: 'err_' + Date.now(), kind: 'ai', text: `${msg}. Ask the AI to return a single JSON block.`, err: true },
          ];
        });
        notify(msg, true);
        return false;
      }
    },
    [notify, persistChat, replaceProject, seek]
  );

  const tweakProposalParam = useCallback(
    (entryId: string, paramKey: string, value: number) => {
      persistChat((prev) =>
        prev.map((m) => {
          if (m.id !== entryId || !m.proposal?.stagedProject) return m;
          const tw = m.proposal.tweakables || [];
          const targetParam = tw.find((p) => p.key === paramKey);
          if (!targetParam) return m;
          const nextTw = tw.map((p) => (p.key === paramKey ? { ...p, value } : p));
          const updated = applyTweakParamToProject(
            m.proposal.stagedProject,
            m.proposal.stagedAnimVault || animVaultRef.current,
            m.proposal.stagedTransVault || transVaultRef.current,
            m.proposal.stagedFxVault || fxVaultRef.current,
            targetParam,
            value
          );
          return {
            ...m,
            proposal: {
              ...m.proposal,
              tweakables: nextTw,
              stagedProject: updated.project,
              stagedAnimVault: updated.animVault,
              stagedTransVault: updated.transVault,
              stagedFxVault: updated.fxVault,
            },
          };
        })
      );
    },
    [persistChat]
  );

  const commitAiProposal = useCallback(
    (entryId: string, saveVaultOnly = false) => {
      const target = chatLog.find((m) => m.id === entryId);
      const prop = target?.proposal;
      if (!target || !prop) return;

      if (saveVaultOnly) {
        if (prop.stagedFxVault) setFxVault(prop.stagedFxVault);
        if (prop.stagedAnimVault) setAnimVault(prop.stagedAnimVault);
        if (prop.stagedTransVault) setTransVault(prop.stagedTransVault);
        updateProject((d) => {
          for (const id of prop.createdCustomAnims || []) {
            const def = prop.stagedAnimVault?.[id] || prop.stagedProject?.customAnims?.[id];
            if (def) {
              d.customAnims = d.customAnims || {};
              d.customAnims[id] = structuredClone(def);
            }
          }
          for (const id of prop.createdCustomTransitions || []) {
            const def = prop.stagedTransVault?.[id] || prop.stagedProject?.customTransitions?.[id];
            if (def) {
              d.customTransitions = d.customTransitions || {};
              d.customTransitions[id] = structuredClone(def);
            }
          }
          for (const id of prop.createdCustomFx || []) {
            const def = prop.stagedFxVault?.[id] || prop.stagedProject?.customFx?.[id];
            if (def) {
              d.customFx[id] = structuredClone(def);
            }
          }
        });
        persistChat((prev) =>
          prev.map((m) =>
            m.id === entryId ? { ...m, status: 'done', appliedFromProposal: true } : m
          )
        );
        notify('Saved custom preset(s) to library');
        return;
      }

      if (prop.stagedFxVault) {
        fxVaultRef.current = prop.stagedFxVault;
        setFxVault(prop.stagedFxVault);
      }
      if (prop.stagedAnimVault) {
        animVaultRef.current = prop.stagedAnimVault;
        setAnimVault(prop.stagedAnimVault);
      }
      if (prop.stagedTransVault) {
        transVaultRef.current = prop.stagedTransVault;
        setTransVault(prop.stagedTransVault);
      }
      if (prop.stagedProject) {
        replaceProject(prop.stagedProject, true);
      }
      if (target.focusSpan) {
        seek(pickShowcaseTime(prop.stagedProject || projectRef.current, target.focusSpan));
      }
      persistChat((prev) =>
        prev.map((m) =>
          m.id === entryId ? { ...m, status: 'done', appliedFromProposal: true } : m
        )
      );
      notify('Applied & saved preview');
    },
    [chatLog, notify, persistChat, replaceProject, seek, updateProject]
  );

  const dismissAiProposal = useCallback(
    (entryId: string) => {
      persistChat((prev) =>
        prev.map((m) =>
          m.id === entryId && m.status === 'proposal'
            ? { ...m, status: 'done', proposal: undefined, text: `${m.text} (Discarded)` }
            : m
        )
      );
      notify('Discarded preview');
    },
    [notify, persistChat]
  );

  const renderEntryVideo = useCallback(
    async (entryId: string) => {
      const target = chatLog.find((m) => m.id === entryId);
      if (!target) return;
      const projToRender = target.proposal?.stagedProject || projectRef.current;
      const fxToRender = target.proposal?.stagedFxVault || fxVaultRef.current;
      const animToRender = target.proposal?.stagedAnimVault || animVaultRef.current;
      const transToRender = target.proposal?.stagedTransVault || transVaultRef.current;
      const { total, spans: curSpans } = computeTimeline(projToRender);
      if (!curSpans.length) return;
      const span = target.focusSpan || {
        start: 0,
        end: Math.min(total, 4),
        trackId: curSpans[0].track.id,
        clipIndex: 0,
        label: curSpans[0].track.label || 'Clip 1',
      };
      setChatLog((prev) => prev.map((m) => (m.id === entryId ? { ...m, status: 'rendering', renderPct: 8 } : m)));
      await renderEntryClip(entryId, projToRender, fxToRender, span, animToRender, transToRender);
    },
    [chatLog, renderEntryClip]
  );

  const loadThreadEntries = useCallback(async (threadId: string) => {
    try {
      const idbEntries = await idbLoadEntries();
      const source: AiChatEntry[] =
        idbEntries && idbEntries.length
          ? idbEntries
          : JSON.parse(localStorage.getItem(LS.C) || '[]');
      const stamped = source.map((m) =>
        !m.threadId ? { ...m, threadId: 'thread_legacy' } : m
      );
      const mine = stamped.filter((m) => m.threadId === threadId);
      setChatLog(mine.slice(-200));
      const cps = await idbLoadCheckpointsForThread(threadId);
      if (cps.length) {
        const cpIds = new Set(cps.map((c) => c.entryId));
        setChatLog((prev) =>
          prev.map((m) => (cpIds.has(m.id) ? { ...m, hasCheckpoint: true } : m))
        );
      }
    } catch {
      setChatLog([]);
    }
  }, []);

  const newChat = useCallback((): string => {
    const id = 'thread_' + Date.now().toString(36);
    setActiveThreadId(id);
    activeThreadIdRef.current = id;
    try {
      localStorage.setItem(LS.ACTIVE_THREAD, id);
    } catch {}
    setChatLog([]);
    const thread: AiChatThread = {
      id,
      title: 'New chat',
      projectId: activeProjectIdRef.current,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      entryCount: 0,
    };
    setChatThreads((prev) => {
      const next = [thread, ...prev];
      try {
        localStorage.setItem(LS.THREADS, JSON.stringify(next));
      } catch {}
      idbSaveThreads(next);
      return next;
    });
    return id;
  }, []);

  const selectThread = useCallback(
    (threadId: string) => {
      setActiveThreadId(threadId);
      activeThreadIdRef.current = threadId;
      try {
        localStorage.setItem(LS.ACTIVE_THREAD, threadId);
      } catch {}
      void loadThreadEntries(threadId);
    },
    [loadThreadEntries]
  );

  const deleteThread = useCallback(
    (threadId: string) => {
      setChatThreads((prev) => {
        const next = prev.filter((t) => t.id !== threadId);
        try {
          localStorage.setItem(LS.THREADS, JSON.stringify(next));
        } catch {}
        idbSaveThreads(next);
        return next;
      });
      try {
        const all: AiChatEntry[] = JSON.parse(localStorage.getItem(LS.C) || '[]');
        const kept = all.filter((m) => m.threadId !== threadId);
        localStorage.setItem(LS.C, JSON.stringify(kept.map(({ videoUrl: _v, ...r }) => r)));
        idbSaveEntries(kept);
        idbDeleteCheckpointsForEntries(all.filter((m) => m.threadId === threadId).map((m) => m.id));
      } catch {}
      if (activeThreadIdRef.current === threadId) {
        setChatLog([]);
        setActiveThreadId(null);
        activeThreadIdRef.current = null;
        try {
          localStorage.removeItem(LS.ACTIVE_THREAD);
        } catch {}
      }
      notify('Chat deleted');
    },
    [notify]
  );

  const stopAiRequest = useCallback(() => {
    aiAbortRef.current?.abort();
    aiAbortRef.current = null;
    setAiBusy(false);
    setAiStreamingText('');
    setAiThinkingStep('');
  }, []);

  // Git-like restore: put the project back exactly as it was before this
  // user message was sent. Later messages stay in the log, so restoring a
  // later message is the way forward again.
  const restoreToEntry = useCallback(
    async (entryId: string): Promise<boolean> => {
      const cp: ChatCheckpoint | undefined = await idbGetCheckpoint(entryId);
      if (!cp) {
        notify('No saved checkpoint for that message yet', true);
        return false;
      }
      try {
        const restored = sanitizeProject(JSON.parse(cp.json), assetMetaMapRef.current).project;
        replaceProject(restored, true);
        notify('Restored the project to before that message');
        return true;
      } catch {
        notify('Could not restore that checkpoint', true);
        return false;
      }
    },
    [notify, replaceProject]
  );

  const sendAiPrompt = useCallback(
    async (
      text: string,
      imageDataUrl: string | null = null,
      opts?: { refs?: AiReference[]; replaceErrorId?: string }
    ) => {
      const clean = text.trim();
      if (!clean || aiBusy) return;
      const replaceId = opts?.replaceErrorId;
      const reqId = 'me_' + Date.now();
      const workId = replaceId || 'res_' + (Date.now() + 1);
      const pinned = opts?.refs !== undefined ? opts.refs : aiRefsRef.current;
      const intent = classifyAiIntent(clean, pinned.length > 0);
      const isEditIntent = intent === 'edit';
      let tid = activeThreadIdRef.current;
      if (!tid) {
        tid = 'thread_' + Date.now().toString(36);
        activeThreadIdRef.current = tid;
        setActiveThreadId(tid);
        try {
          localStorage.setItem(LS.ACTIVE_THREAD, tid);
        } catch {}
      }

      if (replaceId) {
        persistChat((prev) =>
          prev.map((m) =>
            m.id === replaceId
              ? isEditIntent
                ? { id: workId, threadId: tid, kind: 'res', intent, text: '', status: 'working', renderPct: 0 }
                : { id: workId, threadId: tid, kind: 'ai', intent, text: '', status: 'working' }
              : m
          )
        );
      } else {
        // Only snapshot a heavy project checkpoint when the request is actually an edit.
        if (isEditIntent) {
          try {
            const cpJson = JSON.stringify(projectRef.current);
            if (cpJson.length < 2_000_000) {
              idbSaveCheckpoint({
                entryId: reqId,
                threadId: tid,
                projectId: activeProjectIdRef.current,
                at: Date.now(),
                json: cpJson,
              });
            }
          } catch {}
        }
        persistChat((prev) => [
          ...prev,
          {
            id: reqId,
            threadId: tid,
            kind: 'me',
            text: clean,
            hasCheckpoint: isEditIntent,
            refs: pinned.length ? pinned : undefined,
          },
          isEditIntent
            ? { id: workId, threadId: tid, kind: 'res', intent, text: '', status: 'working', renderPct: 0 }
            : { id: workId, threadId: tid, kind: 'ai', intent, text: '', status: 'working' },
        ]);
        if (opts?.refs === undefined && pinned.length) setAiRefs([]);
      }

      setAiBusy(true);
      setAiStreamingText('');
      setAiThinkingStep(
        intent === 'chat'
          ? 'Replying…'
          : intent === 'slides'
            ? 'Drafting storyboard…'
            : intent === 'audit'
              ? 'Reviewing design…'
              : 'Reading your video…'
      );
      const ctrl = new AbortController();
      aiAbortRef.current = ctrl;
      try {
        const sysPrompt = buildSystemSkillPrompt(skillsRef.current, clean, intent);
        const curProj = projectRef.current;
        const curDeck = slideDeckRef.current;
        const contextBlock =
          intent === 'chat'
            ? `Active project summary: ratio ${curProj.meta.ratio}, ${curProj.tracks.length} clip(s), ${curProj.captions.items.length} caption(s), slide deck "${curDeck.title}" (${curDeck.format}, ${curDeck.slides.length} slides, ${curDeck.status}).`
            : intent === 'slides'
              ? `Current slide deck: ${JSON.stringify({
                  title: curDeck.title,
                  format: curDeck.format,
                  lookName: curDeck.lookName,
                  fontFamily: curDeck.fontFamily,
                  status: curDeck.status,
                  slides: curDeck.slides.map((s) => ({ name: s.name, layout: s.layout, headline: s.headline, bg1: s.bg1, ink: s.ink, accent: s.accent })),
                })}`
              : intent === 'audit'
                ? `Design context: video ratio ${curProj.meta.ratio}, ${curProj.tracks.length} clip(s), slide deck "${curDeck.title}" (${curDeck.format}, ${curDeck.lookName}, slides=${curDeck.slides.length}).`
                : buildCompactBrief(curProj, assetMetaMapRef.current, {
                    includeSkill: false,
                    pinnedRefs: pinned,
                    availableCustomFx: Object.keys(fxVaultRef.current),
                    availableCustomAnims: Object.keys(animVaultRef.current),
                    availableCustomTransitions: Object.keys(transVaultRef.current),
                  });

        const refNote = pinned.length
          ? `\n\n## Target References\nOnly/primarily apply this request to: ${pinned
              .map((r) => `${r.label}${r.trackId ? ` (track ${r.trackId})` : ''}${r.detail ? ` [${r.detail}]` : ''}`)
              .join(', ')}`
          : '';
        const modeHint =
          isEditIntent && reviewBeforeApplyRef.current
            ? '\n\n## Review Mode Active\nReturn `"mode": "proposal"` with `"tweakables"` so the user can review and adjust the live sample before applying.'
            : '';

        const historySource = replaceId
          ? chatLogRef.current.filter((m) => m.id !== replaceId)
          : chatLogRef.current;
        const historyMsgs: AiChatMessage[] = historySource
          .filter((m) => m.kind === 'me' || (m.kind === 'ai' && !m.err && m.status !== 'working') || (m.kind === 'res' && m.status === 'done'))
          .slice(isEditIntent ? -12 : -8)
          .map((m) => {
            const summary = m.kind === 'res' ? m.text : '';
            const body =
              summary && summary.length >= 8 ? summary : m.scratchpad?.plan || m.text;
            const tags = m.tags?.length ? ` [${m.tags.join(', ')}]` : '';
            return {
              role: m.kind === 'me' ? ('user' as const) : ('assistant' as const),
              content: `${body.slice(0, isEditIntent ? 1200 : 700)}${tags}`,
            };
          });

        const messages: AiChatMessage[] = [
          { role: 'system', content: sysPrompt },
          { role: 'user', content: contextBlock },
          ...historyMsgs,
          { role: 'user', content: `${refNote}${modeHint}\n\n## Request\n${clean}`.trim() },
        ];

        if (isEditIntent) setAiThinkingStep('Planning your edit…');
        const raw = await callServerAIMessages(messages, imageDataUrl, byokRef.current, {
          signal: ctrl.signal,
          stream: true,
          onDelta: (acc) => {
            setAiStreamingText(acc);
            if (isEditIntent) setAiThinkingStep('Writing the edit…');
          },
        });
        if (isEditIntent) setAiThinkingStep('Applying to your video…');
        setAiStreamingText('');
        applyAiJsonText(raw, workId);
        setAiThinkingStep('');
      } catch (e: unknown) {
        setAiStreamingText('');
        setAiThinkingStep('');
        const rawMsg = (e as Error)?.message || 'AI service unavailable offline.';
        const msg = /this operation was aborted|aborted/i.test(rawMsg)
          ? 'Request timed out or was aborted. Tap Retry to run it again.'
          : rawMsg;
        persistChat((prev) =>
          prev.map((m) =>
            m.id === workId
              ? {
                  id: workId,
                  threadId: tid,
                  kind: 'ai',
                  text: msg,
                  err: true,
                  status: 'clipboard',
                  retryPrompt: clean,
                  retryRefs: pinned.length ? pinned : undefined,
                }
              : m
          )
        );
      } finally {
        setAiBusy(false);
        if (aiAbortRef.current === ctrl) aiAbortRef.current = null;
      }
    },
    [aiBusy, applyAiJsonText, persistChat]
  );

  const attachFilesToChat = useCallback(
    async (files: FileList | File[], note?: string) => {
      const list = Array.from(files || []);
      if (!list.length || aiBusy) return;

      const images = list.filter(
        (f) =>
          (f.type || '').startsWith('image/') ||
          ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(
            (f.name.split('.').pop() || '').toLowerCase()
          )
      );

      const describe = (f: File) => {
        const t = f.type || '';
        const kind = t.startsWith('audio/') ? 'audio' : t.startsWith('video/') ? 'video' : 'image';
        return `${f.name} (${kind})`;
      };

      const ask = (note && note.trim()) || `Add ${list.map(describe).join(', ')} to the project.`;

      let imageDataUrl: string | null = null;
      if (images.length && aiModelSupportsVision(byokRef.current.model)) {
        try {
          const b = await createImageBitmap(images[0]);
          const maxW = 768;
          const scale = Math.min(1, maxW / Math.max(1, b.width));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(b.width * scale));
          c.height = Math.max(1, Math.round(b.height * scale));
          const cx = c.getContext('2d');
          if (cx) {
            cx.drawImage(b, 0, 0, c.width, c.height);
            imageDataUrl = c.toDataURL('image/jpeg', 0.7);
          }
          b.close();
        } catch {
          imageDataUrl = null;
        }
      }

      await handleUploadedFiles(list);
      await sendAiPrompt(ask, imageDataUrl);
    },
    [aiBusy, handleUploadedFiles, sendAiPrompt]
  );

  const importSlidesToTimeline = useCallback(
    async (deck: SlideDeck) => {
      if (!deck.slides.length) return;
      try {
        const files: File[] = [];
        for (let i = 0; i < deck.slides.length; i++) {
          const slide = deck.slides[i];
          const blob = await exportSlideAsPngBlob(slide, deck, 1);
          const name = `${String(i + 1).padStart(2, '0')}-${slide.name || 'slide'}.png`;
          files.push(new File([blob], name, { type: 'image/png' }));
        }
        const imported = await importFilesToLibrary(files);
        if (!imported.length) {
          notify('Could not import slides onto timeline', true);
          return;
        }
        appendAssetsToActiveProject(imported, false);
        openEditorPanel('timeline');
        notify(`Added ${imported.length} slide${imported.length === 1 ? '' : 's'} to timeline`);
      } catch (e: unknown) {
        notify((e as Error)?.message || 'Failed to add slides to timeline', true);
      }
    },
    [appendAssetsToActiveProject, importFilesToLibrary, notify, openEditorPanel]
  );

  const loadSlidesAsEditableTracks = useCallback(
    (deck: SlideDeck) => {
      if (!deck.slides.length) return;
      const ratioMap: Record<SlideDeck['format'], AspectRatio> = {
        '4:5': '4:5',
        '3:4': '4:5',
        '1:1': '1:1',
        '9:16': '9:16',
        '16:9': '16:9',
      };
      const fontCss = slideFontCss(deck.fontFamily);
      const tracks: Track[] = deck.slides.map((s, idx) => ({
        id: 'sltr_' + Date.now().toString(36) + '_' + idx,
        type: 'card',
        label: s.name || `Slide ${idx + 1}`,
        duration: 3.5,
        fit: 'cover',
        look: 'none',
        brightness: 0,
        contrast: 0,
        anim: {
          ease: 'expoOut',
          from: { scale: 1, x: 0, y: 0, rot: 0, opacity: 1 },
          to: { scale: 1.02, x: 0, y: 0, rot: 0, opacity: 1 },
        },
        transition: { type: idx === 0 ? 'cut' : 'slideLeft', sec: idx === 0 ? 0 : 0.28 },
        fx: [],
        card: {
          headline: s.headline,
          subtext: s.body,
          badge: s.cta || s.handle || '',
          bg1: s.bg1,
          bg2: s.bgKind === 'gradient' ? s.bg2 : s.bg1,
          accent: s.accent,
          textColor: s.ink,
          layout: s.layout === 'editorial' || s.layout === 'split' ? 'editorial' : s.layout === 'poster' ? 'bold' : 'center',
          font: fontCss,
        },
      }));
      updateProject((draft) => {
        draft.meta.ratio = ratioMap[deck.format] || '4:5';
        draft.meta.title = deck.title || draft.meta.title;
        draft.tracks = tracks;
      }, true);
      setSlideDeck(deck);
      seek(0);
      openClipInspector(tracks[0].id, 'basics');
      notify(`Loaded ${tracks.length} editable slide${tracks.length === 1 ? '' : 's'} onto timeline`);
    },
    [notify, openClipInspector, seek, updateProject]
  );

  const updateChatSlideDeck = useCallback(
    (entryId: string, next: SlideDeck) => {
      setSlideDeck(next);
      persistChat((prev) =>
        prev.map((m) => (m.id === entryId ? { ...m, slideDeck: next } : m))
      );
    },
    [persistChat]
  );

  const openSlideBriefInChat = useCallback(() => {
    let tid = activeThreadIdRef.current;
    if (!tid) {
      tid = 'thread_' + Date.now().toString(36);
      activeThreadIdRef.current = tid;
      setActiveThreadId(tid);
      try {
        localStorage.setItem(LS.ACTIVE_THREAD, tid);
      } catch {}
    }
    const id = 'brief_' + Date.now();
    persistChat((prev) => [
      ...prev.filter((m) => !m.slideBrief),
      {
        id,
        threadId: tid,
        kind: 'ai',
        intent: 'slides',
        text: '',
        status: 'done',
        slideBrief: true,
      },
    ]);
  }, [persistChat]);

  const dismissChatEntry = useCallback(
    (entryId: string) => {
      persistChat((prev) => prev.filter((m) => m.id !== entryId));
    },
    [persistChat]
  );

  const clearChat = useCallback(() => {
    const tid = activeThreadIdRef.current;
    persistChat(() => []);
    if (tid) {
      try {
        const all: AiChatEntry[] = JSON.parse(localStorage.getItem(LS.C) || '[]');
        const kept = all.filter((m) => m.threadId && m.threadId !== tid);
        localStorage.setItem(LS.C, JSON.stringify(kept.map(({ videoUrl: _v, ...r }) => r)));
        idbSaveEntries(kept);
        idbDeleteCheckpointsForEntries(all.filter((m) => m.threadId === tid).map((m) => m.id));
      } catch {}
      setChatThreads((prev) => {
        const next = prev.filter((t) => t.id !== tid);
        try {
          localStorage.setItem(LS.THREADS, JSON.stringify(next));
        } catch {}
        idbSaveThreads(next);
        return next;
      });
      setActiveThreadId(null);
      activeThreadIdRef.current = null;
      try {
        localStorage.removeItem(LS.ACTIVE_THREAD);
      } catch {}
    }
  }, [persistChat]);

  const saveCustomFx = useCallback(
    (id: string, params: Record<string, number>, code: string) => {
      const bad = checkUnsafeFxCode(code);
      if (bad) {
        notify(`Forbidden API in FX code: ${bad}`, true);
        return;
      }
      disabledCustomFx.delete(id);
      const def: CustomFxDef = { params, code };
      setFxVault((prev) => ({ ...prev, [id]: def }));
      updateProject((d) => {
        d.customFx[id] = def;
        const target = d.tracks.find((x) => x.id === selectedTrackId) || d.tracks[0];
        if (target && !(target.fx || []).some((f) => f.id === id)) {
          target.fx = [...(target.fx || []), { id, params: structuredClone(params) }];
        }
      });
      notify(`Saved custom FX "${id}"`);
    },
    [notify, selectedTrackId, updateProject]
  );

  const deleteCustomFx = useCallback(
    (id: string) => {
      setFxVault((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      notify(`Removed "${id}" from vault`);
    },
    [notify]
  );

  const saveCustomAnim = useCallback(
    (id: string, def: CustomAnimDef) => {
      setAnimVault((prev) => ({ ...prev, [id]: def }));
      updateProject((d) => {
        d.customAnims = d.customAnims || {};
        d.customAnims[id] = structuredClone(def);
      });
      notify(`Saved animation "${def.name || id}"`);
    },
    [notify, updateProject]
  );

  const deleteCustomAnim = useCallback(
    (id: string) => {
      setAnimVault((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      notify(`Removed animation "${id}"`);
    },
    [notify]
  );

  const saveCustomTrans = useCallback(
    (id: string, def: CustomTransDef) => {
      setTransVault((prev) => ({ ...prev, [id]: def }));
      updateProject((d) => {
        d.customTransitions = d.customTransitions || {};
        d.customTransitions[id] = structuredClone(def);
      });
      notify(`Saved transition "${def.name || id}"`);
    },
    [notify, updateProject]
  );

  const deleteCustomTrans = useCallback(
    (id: string) => {
      setTransVault((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      notify(`Removed transition "${id}"`);
    },
    [notify]
  );

  const resetDisabledCustomFx = useCallback(() => {
    disabledCustomFx.clear();
    renderFrameNow(playheadRef.current);
    notify('Re-enabled all custom effects');
  }, [notify, renderFrameNow]);

  const saveReusableBlock = useCallback(
    (name: string, text: string) => {
      setSavedBlocks((prev) => {
        const next = [...prev, { name, text }];
        try {
          localStorage.setItem(LS.B, JSON.stringify(next));
        } catch {}
        return next;
      });
      notify(`Saved block "${name}"`);
    },
    [notify]
  );

  const deleteReusableBlock = useCallback((index: number) => {
    setSavedBlocks((prev) => {
      const next = prev.filter((_, i) => i !== index);
      try {
        localStorage.setItem(LS.B, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const restoreSnapshot = useCallback(
    (snap: ProjectSnapshot) => {
      try {
        const parsed = JSON.parse(snap.j);
        replaceProject(Object.assign(emptyProject(), parsed));
        setSelectedTrackId(null);
        setInspectorOpen(false);
        seek(0);
        notify('Restored project snapshot');
      } catch {
        notify('Snapshot data invalid', true);
      }
    },
    [notify, replaceProject, seek, setInspectorOpen]
  );

  const startExport = useCallback(async () => {
    if (exporting) return;
    if (!projectRef.current.tracks.length) {
      notify('Add clips before exporting', true);
      return;
    }
    if (playingRef.current) togglePlay(false);
    exportCancelledRef.current = false;
    setExporting(true);
    setExportProgress({ pct: 0, status: 'Initializing...' });

    try {
      const res = await (await loadExporter()).runVideoExport({
        project: projectRef.current,
        fxVault: fxVaultRef.current,
        animVault: animVaultRef.current,
        transVault: transVaultRef.current,
        assetMetaMap: assetMetaMapRef.current,
        videoUrlCache: videoUrlCacheRef.current,
        audioBufferCache: audioBufferCacheRef.current,
        expVid: expVidRef.current ?? undefined,
        options: exportOptions,
        isCancelled: () => exportCancelledRef.current,
        onProgress: setExportProgress,
        onNotify: notify,
      });

      const prevUrl = exportResult?.url;
      const url = URL.createObjectURL(res.blob);
      const file = new File([res.blob], `royalcut-${Date.now()}.${res.ext}`, { type: res.mime });
      const metaText = `${res.ext.toUpperCase()}, ${res.width}×${res.height}, ${(res.blob.size / 1048576).toFixed(2)} MB`;
      setExportResult({ url, file, ext: res.ext, metaText });
      if (prevUrl) setTimeout(() => URL.revokeObjectURL(prevUrl), 500);
      setActiveModal('exportDone');
      notify(`Exported ${res.ext.toUpperCase()}!`);
    } catch (e: unknown) {
      const msg = (e as Error)?.message || String(e);
      if (msg === 'Export cancelled') notify('Export cancelled');
      else notify(`Export error: ${msg}`, true);
    } finally {
      setExporting(false);
      setExportProgress(null);
    }
  }, [exportOptions, exportResult, exporting, notify, setActiveModal, togglePlay]);

  const cancelExport = useCallback(() => {
    exportCancelledRef.current = true;
  }, []);

  const exportPng = useCallback(async () => {
    try {
      const blob = await (await loadExporter()).exportCurrentFramePng({
        project: projectRef.current,
        fxVault: fxVaultRef.current,
        animVault: animVaultRef.current,
        transVault: transVaultRef.current,
        assetMetaMap: assetMetaMapRef.current,
        videoUrlCache: videoUrlCacheRef.current,
        expVid: expVidRef.current ?? undefined,
        playhead: playheadRef.current,
        res: exportOptions.res,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `royalcut-frame-${Date.now()}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      notify('Saved PNG frame');
    } catch (e: unknown) {
      notify((e as Error)?.message || 'PNG export failed', true);
    }
  }, [exportOptions.res, notify]);

  const exportWav = useCallback(async () => {
    try {
      const blob = await (await loadExporter()).exportProjectAudioWav(projectRef.current, audioBufferCacheRef.current);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `royalcut-audio-${Date.now()}.wav`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      notify('Saved WAV audio mix');
    } catch (e: unknown) {
      notify((e as Error)?.message || 'No audio to export', true);
    }
  }, [notify]);

  // Global keyboard & hardware Back/Forward nav-key shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'BrowserBack' || e.key === 'GoBack' || (e.altKey && e.key === 'ArrowLeft')) {
        e.preventDefault();
        goBack();
        return;
      }
      if (e.key === 'BrowserForward' || e.key === 'GoForward' || (e.altKey && e.key === 'ArrowRight')) {
        e.preventDefault();
        goForward();
        return;
      }
      if (screen !== 'editor') return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setActiveModal(activeModal === 'palette' ? null : 'palette');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
        return;
      }
      if (e.key === 'Escape' && activeModal) {
        setActiveModal(null);
        return;
      }
      if (activeModal) return;
      const tag = document.activeElement?.tagName;
      if (tag && ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const k = e.key;
      const { spans: curSpans, total } = computeTimeline(projectRef.current);
      if (e.code === 'Space' || k === 'k' || k === 'K') {
        e.preventDefault();
        togglePlay();
      } else if (k === 'ArrowLeft') {
        seek(playheadRef.current - 0.1);
      } else if (k === 'ArrowRight') {
        seek(playheadRef.current + 0.1);
      } else if (k === 'j' || k === 'J') {
        seek(playheadRef.current - 1);
      } else if (k === 'l' || k === 'L') {
        seek(playheadRef.current + 1);
      } else if (k === 'Home') {
        seek(0);
      } else if (k === 'End') {
        seek(total);
      } else if (k === '[') {
        const p = [...curSpans].reverse().find((s) => s.start < playheadRef.current - 0.3);
        seek(p ? p.start : 0);
      } else if (k === ']') {
        const n = curSpans.find((s) => s.start > playheadRef.current + 0.05);
        if (n) seek(n.start);
      } else if (k === 's' || k === 'S') {
        splitAtPlayhead();
      } else if (k === 'z' || k === 'Z') {
        setFocusMode(!focusMode);
      } else if (k === '?') {
        setActiveModal('shortcuts');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal, focusMode, goBack, goForward, redo, screen, seek, setActiveModal, setFocusMode, splitAtPlayhead, togglePlay, undo]);

  const value: StudioContextValue = useMemo(
    () => ({
      project,
      savedProjects,
      activeProjectId,
      screen,
      pickerMode,
      editorPanel,
      chatFullScreen,
      canGoBack: navIdx > 0 || screen !== 'projects',
      canGoForward: navIdx < navMax,

      fxVault,
      animVault,
      transVault,
      reviewBeforeApply,
      assets,
      assetMetaMap: assetMetaMapRef.current,
      audioBufferCache: audioBufferCacheRef.current,
      spans,
      totalDuration,
      playhead,
      playing,
      playingTrackIndex,
      loop,
      focusMode,
      showSafeZone,
      dragYMode,
      theme,
      selectedTrackId,
      selectedTransitionId,
      inspectorOpen,
      inspectorTab,
      aiSubTab,
      selectedOverlayId,
      editingCustomFxId,
      activeModal,
      undoCount: undoStack.length,
      redoCount: redoStack.length,
      toast,
      byok,
      availableModels,
      modelsLoading,
      modelsError,
      chatLog,
      chatThreads,
      activeThreadId,
      aiStreamingText,
      aiThinkingStep,
      aiBusy,
      skills,
      aiRefs,
      layoutReport,
      savedBlocks,
      snapshots,
      exporting,
      exportProgress,
      exportResult,
      exportOptions,
      canvasRef,
      guideMode,
      guideTip,

      notify,
      goBack,
      goForward,
      openProjectsHub,
      openPicker,
      openProjectById,
      openEditorPanel,
      setChatFullScreen,
      setActiveModal,
      setTheme,
      toggleTheme,
      setLoop,
      setFocusMode,
      setShowSafeZone,
      setDragYMode,
      setGuideMode,
      setGuideTip,
      setSelectedTrackId,
      setSelectedTransitionId,
      setInspectorOpen,
      setInspectorTab,
      setAiSubTab,
      openClipInspector,
      setSelectedOverlayId,
      setEditingCustomFxId,
      setExportOptions,

      createProjectFromAssets,
      createBlankProjectAndEdit,
      createFromTemplate,
      appendAssetsToActiveProject,
      renameProjectById,
      duplicateProjectById,
      deleteProjectById,

      updateProject,
      replaceProject,
      adaptActiveRatio,
      saveUndoCheckpoint,
      undo,
      redo,
      seek,
      togglePlay,
      previewScene,
      renderFrameNow,
      renderCanvasAt,

      importFilesToLibrary,
      handleUploadedFiles,
      importProjectZip,
      pickAudioSlot,
      attachAudioAsset,
      saveAudioBlobToSlot,
      addBlankCard,
      splitAtPlayhead,
      duplicateTrack,
      deleteTrack,
      moveTrack,
      useAssetFromPool,
      purgeUnusedMedia,

      scanAllMedia,
      autoPlaceCaptionsY,
      runVisionDescribe,
      cutLongPauses,
      normalizeLoudness,

      toggleAiRef,
      removeAiRef,
      clearAiRefs,
      applyPastedSnippetToTrack,

      addSkill,
      updateSkill,
      toggleSkill,
      deleteSkill,
      resetDefaultSkills,
      slideDeck,
      setSlideDeck,
      importSlidesToTimeline,
      loadSlidesAsEditableTracks,
      updateChatSlideDeck,
      openSlideBriefInChat,
      dismissChatEntry,

      setByok,
      setReviewBeforeApply,
      fetchModels,
      sendAiPrompt,
      attachFilesToChat,
      applyAiJsonText,
      tweakProposalParam,
      commitAiProposal,
      dismissAiProposal,
      renderEntryVideo,
      jumpToClipEdit,
      clearChat,
      newChat,
      selectThread,
      deleteThread,
      stopAiRequest,
      restoreToEntry,
      saveCustomFx,
      deleteCustomFx,
      saveCustomAnim,
      deleteCustomAnim,
      saveCustomTrans,
      deleteCustomTrans,
      resetDisabledCustomFx,
      saveReusableBlock,
      deleteReusableBlock,
      restoreSnapshot,
      saveSnapshotNow,

      startExport,
      cancelExport,
      exportPng,
      exportWav,
      copyBriefText,
      copyRawText,
    }),
    [
      activeModal,
      activeProjectId,
      activeThreadId,
      adaptActiveRatio,
      addBlankCard,
      addSkill,
      aiBusy,
      aiRefs,
      aiStreamingText,
      aiSubTab,
      aiThinkingStep,
      animVault,
      appendAssetsToActiveProject,
      applyAiJsonText,
      applyPastedSnippetToTrack,
      assets,
      attachAudioAsset,
      attachFilesToChat,
      autoPlaceCaptionsY,
      availableModels,
      byok,
      cancelExport,
      chatFullScreen,
      chatLog,
      chatThreads,
      clearAiRefs,
      clearChat,
      commitAiProposal,
      copyBriefText,
      copyRawText,
      createBlankProjectAndEdit,
      createFromTemplate,
      createProjectFromAssets,
      cutLongPauses,
      deleteCustomAnim,
      deleteCustomFx,
      deleteCustomTrans,
      deleteProjectById,
      deleteReusableBlock,
      deleteSkill,
      deleteThread,
      deleteTrack,
      dismissAiProposal,
      dragYMode,
      duplicateProjectById,
      duplicateTrack,
      editingCustomFxId,
      editorPanel,
      exportOptions,
      exportPng,
      exportProgress,
      exportResult,
      exportWav,
      exporting,
      fetchModels,
      focusMode,
      fxVault,
      goBack,
      goForward,
      guideMode,
      guideTip,
      handleUploadedFiles,
      importFilesToLibrary,
      importProjectZip,
      inspectorOpen,
      inspectorTab,
      jumpToClipEdit,
      layoutReport,
      loop,
      modelsError,
      modelsLoading,
      moveTrack,
      navIdx,
      navMax,
      newChat,
      normalizeLoudness,
      notify,
      openClipInspector,
      openEditorPanel,
      openPicker,
      openProjectById,
      openProjectsHub,
      pickAudioSlot,
      pickerMode,
      playhead,
      playing,
      playingTrackIndex,
      previewScene,
      project,
      purgeUnusedMedia,
      redo,
      redoStack.length,
      removeAiRef,
      renameProjectById,
      renderCanvasAt,
      renderEntryVideo,
      renderFrameNow,
      replaceProject,
      resetDefaultSkills,
      resetDisabledCustomFx,
      restoreSnapshot,
      restoreToEntry,
      reviewBeforeApply,
      runVisionDescribe,
      saveAudioBlobToSlot,
      saveCustomAnim,
      saveCustomFx,
      saveCustomTrans,
      saveReusableBlock,
      saveSnapshotNow,
      saveUndoCheckpoint,
      savedBlocks,
      savedProjects,
      scanAllMedia,
      screen,
      seek,
      selectThread,
      selectedOverlayId,
      selectedTrackId,
      selectedTransitionId,
      sendAiPrompt,
      setActiveModal,
      setByok,
      setChatFullScreen,
      setFocusMode,
      setLoop,
      setReviewBeforeApply,
      setTheme,
      showSafeZone,
      skills,
      slideDeck,
      setSlideDeck,
      importSlidesToTimeline,
      loadSlidesAsEditableTracks,
      updateChatSlideDeck,
      openSlideBriefInChat,
      dismissChatEntry,
      snapshots,
      spans,
      splitAtPlayhead,
      startExport,
      theme,
      toast,
      toggleAiRef,
      togglePlay,
      toggleSkill,
      toggleTheme,
      totalDuration,
      transVault,
      tweakProposalParam,
      undo,
      undoStack.length,
      updateProject,
      updateSkill,
      useAssetFromPool,
    ]
  );

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
};

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used inside StudioProvider');
  return ctx;
}

export { formatTC };
