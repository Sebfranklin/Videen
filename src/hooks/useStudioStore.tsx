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
  AiReference,
  AspectRatio,
  AssetMeta,
  ByokConfig,
  CustomFxDef,
  FocusSpan,
  Project,
  ProjectSnapshot,
  SavedBlock,
  SkillDoc,
  TimelineSpan,
  Track,
} from '../types/studio';
import {
  DEFAULT_SKILLS,
  ProjectLayoutReport,
  analyzeProjectLayout,
  applyAiOps,
  buildCompactBrief,
  buildSystemSkillPrompt,
  callServerAI,
  fetchProviderModels,
  formatTC,
  parsePastedSnippet,
  sanitizeProject,
  scanAssetSceneNote,
} from '../engine/aiBridge';
import { getAudioCtx, scheduleLiveAudio, stopLiveAudio } from '../engine/audio';
import {
  ExportOptions,
  ExportProgress,
  exportCurrentFramePng,
  exportProjectAudioWav,
  renderSegmentPreview,
  runVideoExport,
} from '../engine/exporter';
import { idbAllAssets, idbDelAsset, idbPutAsset } from '../engine/idb';
import {
  ANIM_PRESETS,
  RATIOS,
  STARTER_TEMPLATES,
  computeTimeline,
  defAnim,
  drawSceneFrame,
  emptyProject,
  getTrackDuration,
} from '../engine/renderer';
import { DEFAULT_VAULT, checkUnsafeFxCode, disabledCustomFx } from '../engine/sandboxFx';

const LS = {
  P: 'royalcut_project_v2',
  V: 'royalcut_vault_v2',
  K: 'royalcut_byok_v2',
  B: 'royalcut_blocks_v2',
  C: 'royalcut_chat_v3',
  S: 'royalcut_snaps_v1',
  T: 'royalcut_theme_v1',
  L: 'royalcut_loop_v1',
  SKILLS: 'royalcut_skills_v1',
};

export type ActiveTab = 'clips' | 'text' | 'ai' | 'export';
export type InspectorTab = 'basics' | 'color' | 'motion' | 'fx';
export type AiSubTab = 'chat' | 'skills' | 'provider';
export type ModalKind =
  | null
  | 'templates'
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

interface StudioContextValue {
  project: Project;
  fxVault: Record<string, CustomFxDef>;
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
  activeTab: ActiveTab;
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
  aiBusy: boolean;
  skills: SkillDoc[];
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
  setActiveTab: (tab: ActiveTab) => void;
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

  updateProject: (updater: (draft: Project) => void, recordUndo?: boolean) => void;
  replaceProject: (next: Project, recordUndo?: boolean) => void;
  saveUndoCheckpoint: () => void;
  undo: () => void;
  redo: () => void;
  seek: (t: number) => void;
  togglePlay: (force?: boolean) => void;
  renderFrameNow: (t?: number) => Promise<void>;

  handleUploadedFiles: (files: FileList | File[]) => Promise<void>;
  pickAudioSlot: (slot: 'voice' | 'bgm', file: File) => Promise<void>;
  addBlankCard: () => void;
  splitAtPlayhead: () => void;
  duplicateTrack: (id: string) => void;
  deleteTrack: (id: string) => void;
  moveTrack: (index: number, delta: number) => void;
  useAssetFromPool: (asset: AssetMeta) => void;
  purgeUnusedMedia: () => Promise<void>;
  loadTemplate: (tplId: string) => void;

  scanAllMedia: (silent?: boolean) => Promise<void>;
  autoPlaceCaptionsY: () => Promise<void>;
  runVisionDescribe: () => Promise<void>;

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
  fetchModels: (overrideBase?: string, overrideKey?: string) => Promise<string[]>;
  sendAiPrompt: (text: string) => Promise<void>;
  applyAiJsonText: (raw: string) => boolean;
  renderEntryVideo: (entryId: string) => Promise<void>;
  jumpToClipEdit: (focusSpan: FocusSpan) => void;
  clearChat: () => void;
  saveCustomFx: (id: string, params: Record<string, number>, code: string) => void;
  deleteCustomFx: (id: string) => void;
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
  c.width = 112;
  c.height = 112;
  const s = Math.max(112 / Math.max(1, sw), 112 / Math.max(1, sh));
  c.getContext('2d')!.drawImage(src, (112 - sw * s) / 2, (112 - sh * s) / 2, sw * s, sh * s);
  return c.toDataURL('image/jpeg', 0.75);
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
  const vw = v.videoWidth || 720;
  const vh = v.videoHeight || 1280;
  const dur = Math.max(0.4, Number(v.duration) || 4);
  let thumbUrl = '';
  try {
    if (v.readyState >= 2) thumbUrl = makeThumbDataUrl(v, vw, vh);
  } catch {}
  let audioBuf: AudioBuffer | undefined;
  try {
    const buf = await getAudioCtx().decodeAudioData(await file.arrayBuffer());
    if (buf?.duration > 0.05) audioBuf = buf;
  } catch {}
  return { vw, vh, dur, thumbUrl, url, audioBuf };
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

  const [project, setProject] = useState<Project>(() => {
    try {
      const r = localStorage.getItem(LS.P);
      if (r) return Object.assign(emptyProject(), JSON.parse(r));
    } catch {}
    return STARTER_TEMPLATES[0].build(DEFAULT_VAULT);
  });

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

  const [focusMode, setFocusMode] = useState(false);
  const [showSafeZone, setShowSafeZone] = useState(false);
  const [dragYMode, setDragYMode] = useState(false);
  const [guideMode, setGuideMode] = useState(false);
  const [guideTip, setGuideTip] = useState<GuideTip | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('clips');
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [selectedTransitionId, setSelectedTransitionId] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('basics');
  const [aiSubTab, setAiSubTab] = useState<AiSubTab>('chat');
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [editingCustomFxId, setEditingCustomFxId] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<ModalKind>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [skills, setSkills] = useState<SkillDoc[]>(() => {
    try {
      const r = localStorage.getItem(LS.SKILLS);
      if (r) {
        const parsed = JSON.parse(r);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return structuredClone(DEFAULT_SKILLS);
  });
  const skillsRef = useRef(skills);
  skillsRef.current = skills;

  const [aiRefs, setAiRefs] = useState<AiReference[]>([]);
  const aiRefsRef = useRef(aiRefs);
  aiRefsRef.current = aiRefs;

  const [byok, setByokState] = useState<ByokConfig>(() => {
    try {
      const r = JSON.parse(localStorage.getItem(LS.K) || '{}');
      return {
        provider: r.provider === 'openai' ? 'openai' : 'gemini',
        model: r.model || 'gpt-4o-mini',
        baseUrl: r.baseUrl || 'https://api.openai.com/v1',
        apiKey: r.apiKey || '',
      };
    } catch {
      return { provider: 'gemini', model: 'gpt-4o-mini', baseUrl: 'https://api.openai.com/v1', apiKey: '' };
    }
  });
  const byokRef = useRef(byok);
  byokRef.current = byok;

  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);

  const [chatLog, setChatLog] = useState<AiChatEntry[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(LS.C) || '[]');
    } catch {
      return [];
    }
  });
  const [aiBusy, setAiBusy] = useState(false);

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
  const poolMapRef = useRef<WeakMap<HTMLVideoElement, string>>(new WeakMap());
  const previewBusyRef = useRef(false);
  const pendingRenderRef = useRef<number | null>(null);
  const renderFrameNowRef = useRef<(t?: number) => void>(() => {});
  const rafIdRef = useRef<number | null>(null);
  const playAnchorRef = useRef(0);
  const projectRef = useRef(project);
  projectRef.current = project;
  const fxVaultRef = useRef(fxVault);
  fxVaultRef.current = fxVault;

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
    return () => {
      poolARef.current?.remove();
      poolBRef.current?.remove();
      expVidRef.current?.remove();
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

  // Save project to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(LS.P, JSON.stringify(project));
    } catch {}
  }, [project]);

  useEffect(() => {
    try {
      localStorage.setItem(LS.V, JSON.stringify(fxVault));
    } catch {}
  }, [fxVault]);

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
        setProject((prev) => sanitizeProject(prev, assetMetaMapRef.current).project);
        requestAnimationFrame(() => {
          if (active && !playingRef.current) renderFrameNowRef.current(playheadRef.current);
        });
      } catch {}
    })();
    return () => {
      active = false;
    };
  }, []);

  // Re-render once custom web fonts finish loading so text overlays & captions use exact metrics
  useEffect(() => {
    let active = true;
    document.fonts?.ready
      ?.then(() => {
        if (active && !playingRef.current) {
          renderFrameNowRef.current(playheadRef.current);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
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
        if (!playingRef.current) pendingRenderRef.current = t;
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
          !playingRef.current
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
        if (queued !== null && !playingRef.current) {
          pendingRenderRef.current = null;
          queueMicrotask(() => renderFrameNowRef.current(queued));
        }
      }
    },
    [dragYMode, getPreviewDrawable, notify, showSafeZone]
  );

  renderFrameNowRef.current = renderFrameNow;

  // Re-render whenever project, assets, safe zone, or dragY changes while paused
  useEffect(() => {
    if (!playingRef.current) {
      renderFrameNow(playheadRef.current);
      const t = window.setTimeout(() => {
        if (!playingRef.current) renderFrameNowRef.current(playheadRef.current);
      }, 140);
      return () => window.clearTimeout(t);
    }
  }, [project, assets, showSafeZone, dragYMode, renderFrameNow]);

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
        const ctx = getAudioCtx();
        if (ctx.state === 'suspended') ctx.resume();
        playAnchorRef.current = ctx.currentTime - playheadRef.current;
        scheduleLiveAudio(projectRef.current, curSpans, total, audioBufferCacheRef.current, playheadRef.current);

        const step = () => {
          if (!playingRef.current) return;
          const nowTotal = computeTimeline(projectRef.current).total;
          const nextT = ctx.currentTime - playAnchorRef.current;
          if (nextT >= nowTotal) {
            if (loopRef.current) {
              playheadRef.current = 0;
              setPlayhead(0);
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
          setPlayhead(nextT);
          renderFrameNow(nextT);
          rafIdRef.current = requestAnimationFrame(step);
        };
        rafIdRef.current = requestAnimationFrame(step);
      } else {
        if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
        stopLiveAudio();
        poolARef.current?.pause();
        poolBRef.current?.pause();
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

  const setLoop = useCallback((v: boolean) => {
    loopRef.current = v;
    setLoopState(v);
    try {
      localStorage.setItem(LS.L, v ? '1' : '0');
    } catch {}
  }, []);

  const openClipInspector = useCallback((id: string, tab: InspectorTab = 'basics') => {
    setSelectedTransitionId(null);
    setSelectedTrackId(id);
    setInspectorTab(tab);
    setInspectorOpen(true);
  }, []);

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
          title: projectRef.current.meta.title || 'RoyalCut',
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
      if (document.hidden) {
        try {
          localStorage.setItem(LS.P, JSON.stringify(projectRef.current));
        } catch {}
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const scanAllMedia = useCallback(
    async (silent = false) => {
      const ids = [...new Set(projectRef.current.tracks.map((t) => t.asset).filter((x): x is string => Boolean(x)))];
      let scanned = 0;
      const newNotes: Record<string, Project['notes'][string]> = { ...(projectRef.current.notes || {}) };
      for (const id of ids) {
        if (!silent || !newNotes[id]?.whiteSpace) {
          const meta = assetMetaMapRef.current.get(id);
          if (meta) {
            const note = await scanAssetSceneNote(meta, previewBitmapCacheRef.current.get(id), newNotes[id]);
            if (note) {
              newNotes[id] = note;
              scanned++;
            }
          }
        }
      }
      if (scanned > 0) {
        updateProject((d) => {
          d.notes = newNotes;
        }, false);
      }
      if (!silent) notify(scanned ? `Analyzed white space & safe text spots on ${scanned} clip(s)` : 'All clips already scanned');
    },
    [notify, updateProject]
  );

  // Automatic silent white-space & text spatial scan when assets or track list change
  useEffect(() => {
    if (!assets.length) return;
    const missing = project.tracks.some((t) => t.asset && assetMetaMapRef.current.has(t.asset) && !project.notes?.[t.asset]?.whiteSpace);
    if (!missing) return;
    const timer = window.setTimeout(() => {
      scanAllMedia(true);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [assets, project.tracks, project.notes, scanAllMedia]);

  const handleUploadedFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList || []);
      if (!files.length) return;
      navigator.storage?.persist?.().catch(() => {});
      const addedTracks: Track[] = [];
      let addedCount = 0;
      let nextVoice = projectRef.current.audio.voice;
      let nextBgm = projectRef.current.audio.bgm;
      const newAssets: AssetMeta[] = [];

      for (const f of files) {
        const uid = 'a_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
        const m = f.type || '';
        const ext = (f.name.split('.').pop() || '').toLowerCase();
        const lbl = f.name.replace(/\.[^.]+$/, '');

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
            const hasPrev = projectRef.current.tracks.length + addedTracks.length > 0;
            addedTracks.push({
              id: 't_' + uid.slice(-5),
              type: 'image',
              asset: uid,
              label: lbl,
              duration: 2.8,
              fit: projectRef.current.meta.fill === false ? 'contain' : 'cover',
              look: 'none',
              brightness: 0,
              contrast: 0,
              anim: defAnim(),
              transition: { type: hasPrev ? 'fade' : 'cut', sec: hasPrev ? 0.25 : 0 },
              fx: [],
            });
            addedCount++;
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
          addedTracks.push({
            id: 't_' + uid.slice(-5),
            type: 'video',
            asset: uid,
            label: lbl,
            in: 0,
            out: Number(Math.min(inf.dur, 10).toFixed(2)),
            speed: 1,
            vol: inf.audioBuf ? 1 : 0,
            fit: projectRef.current.meta.fill === false ? 'contain' : 'cover',
            look: 'none',
            brightness: 0,
            contrast: 0,
            anim: defAnim('linear', 1),
            transition: { type: 'cut', sec: 0 },
            fx: [],
          });
          addedCount++;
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
            if (!nextVoice) nextVoice = { asset: uid, vol: 1, offset: 0, fade: 0.08 };
            else nextBgm = { asset: uid, vol: 0.2, duck: true, loop: true };
            addedCount++;
          } catch {
            notify(`Cannot decode ${f.name}`, true);
          }
        }
      }

      if (addedCount > 0) {
        setAssets((prev) => [...prev, ...newAssets]);
        updateProject((d) => {
          d.tracks.push(...addedTracks);
          d.audio.voice = nextVoice;
          d.audio.bgm = nextBgm;
        });
        notify(`Added ${addedCount} file${addedCount > 1 ? 's' : ''}`);
        setTimeout(() => scanAllMedia(true), 50);
      }
    },
    [notify, scanAllMedia, updateProject]
  );

  const pickAudioSlot = useCallback(
    async (slot: 'voice' | 'bgm', file: File) => {
      try {
        const uid = 'a_' + Date.now().toString(36);
        const buf = await getAudioCtx().decodeAudioData(await file.arrayBuffer());
        const rec: AssetMeta = {
          id: uid,
          type: 'audio',
          name: file.name,
          mime: file.type || 'audio/mpeg',
          blob: file,
          width: 0,
          height: 0,
          duration: buf.duration,
          thumbUrl: '',
          hasAudio: true,
        };
        await idbPutAsset(rec);
        assetMetaMapRef.current.set(uid, rec);
        audioBufferCacheRef.current.set(uid, buf);
        setAssets((prev) => [...prev, rec]);
        updateProject((d) => {
          if (slot === 'voice') d.audio.voice = { asset: uid, vol: 1, offset: 0, fade: 0.08 };
          else d.audio.bgm = { asset: uid, vol: 0.2, duck: true, loop: true };
        });
        notify(`Attached ${slot === 'voice' ? 'voiceover' : 'music'}`);
      } catch {
        notify(`Could not decode ${file.name}`, true);
      }
    },
    [notify, updateProject]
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
    setSelectedTrackId(id);
    setInspectorOpen(true);
  }, [updateProject]);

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
          setInspectorOpen(false);
          return null;
        }
        return prev;
      });
      notify('Removed clip');
    },
    [notify, updateProject]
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
      updateProject((d) => {
        if (a.type === 'audio') {
          if (!d.audio.voice) d.audio.voice = { asset: a.id, vol: 1, offset: 0, fade: 0.08 };
          else d.audio.bgm = { asset: a.id, vol: 0.2, duck: true, loop: true };
        } else if (a.type === 'video') {
          d.tracks.push({
            id: 't_' + Math.random().toString(36).slice(2, 7),
            type: 'video',
            asset: a.id,
            label: a.name,
            in: 0,
            out: Number(Math.min(a.duration || 4, 10).toFixed(2)),
            speed: 1,
            vol: a.hasAudio ? 1 : 0,
            fit: 'cover',
            look: 'none',
            brightness: 0,
            contrast: 0,
            anim: defAnim('linear', 1),
            transition: { type: 'cut', sec: 0 },
            fx: [],
          });
        } else {
          d.tracks.push({
            id: 't_' + Math.random().toString(36).slice(2, 7),
            type: 'image',
            asset: a.id,
            label: a.name,
            duration: 2.8,
            fit: 'cover',
            look: 'none',
            brightness: 0,
            contrast: 0,
            anim: defAnim(),
            transition: { type: 'fade', sec: 0.25 },
            fx: [],
          });
        }
      });
      notify(`Added ${a.name}`);
    },
    [notify, updateProject]
  );

  const purgeUnusedMedia = useCallback(async () => {
    const used = new Set(projectRef.current.tracks.map((t) => t.asset).filter(Boolean));
    if (projectRef.current.audio.voice?.asset) used.add(projectRef.current.audio.voice.asset);
    if (projectRef.current.audio.bgm?.asset) used.add(projectRef.current.audio.bgm.asset);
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

  const loadTemplate = useCallback(
    (tplId: string) => {
      const tpl = STARTER_TEMPLATES.find((t) => t.id === tplId);
      if (!tpl) return;
      replaceProject(tpl.build(fxVaultRef.current));
      setSelectedTrackId(null);
      setInspectorOpen(false);
      seek(0);
      setActiveModal(null);
      notify(`Loaded "${tpl.title}"`);
    },
    [notify, replaceProject, seek]
  );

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
    setByokState(next);
    byokRef.current = next;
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
      const next = updater(prev).slice(-24);
      try {
        // Omit transient blob videoUrls from localStorage
        const serializable = next.map(({ videoUrl: _v, ...rest }) => rest);
        localStorage.setItem(LS.C, JSON.stringify(serializable));
      } catch {}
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
    async (entryId: string, nextProj: Project, nextVault: Record<string, CustomFxDef>, focusSpan: FocusSpan) => {
      const expVid = expVidRef.current;
      if (!expVid || !nextProj.tracks.length) {
        persistChat((prev) => prev.map((m) => (m.id === entryId ? { ...m, status: 'done', renderPct: 100 } : m)));
        return;
      }
      try {
        const seg = await renderSegmentPreview({
          project: nextProj,
          fxVault: nextVault,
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
        // Fallback to still canvas capture if segment encoding fails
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
        setSelectedTrackId(focusSpan.trackId);
        setInspectorOpen(true);
        setActiveTab('clips');
      } else {
        setActiveTab('clips');
      }
    },
    [seek]
  );

  const applyAiJsonText = useCallback(
    (raw: string, existingEntryId?: string): boolean => {
      try {
        const res = applyAiOps(raw, projectRef.current, assetMetaMapRef.current, fxVaultRef.current);
        replaceProject(res.project, true);
        setFxVault(res.nextVault);
        seek(res.focusSpan.start + 0.01);
        notify(res.fixed ? `${res.summary} (${res.fixed} auto-fixed)` : res.summary);

        const entryId = existingEntryId || 'res_' + Date.now();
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
            status: 'rendering',
            renderPct: 4,
            tags: res.tags,
            ratio: res.project.meta.ratio,
            focusSpan: res.focusSpan,
          };
          if (existingEntryId && base.some((m) => m.id === existingEntryId)) {
            return base.map((m) => (m.id === existingEntryId ? payload : m));
          }
          return [...base, payload];
        });

        renderEntryClip(entryId, res.project, res.nextVault, res.focusSpan);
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
    [notify, persistChat, renderEntryClip, replaceProject, seek]
  );

  const renderEntryVideo = useCallback(
    async (entryId: string) => {
      const target = chatLog.find((m) => m.id === entryId);
      if (!target) return;
      const { total, spans: curSpans } = computeTimeline(projectRef.current);
      if (!curSpans.length) return;
      const span = target.focusSpan || {
        start: 0,
        end: Math.min(total, 4),
        trackId: curSpans[0].track.id,
        clipIndex: 0,
        label: curSpans[0].track.label || 'Clip 1',
      };
      setChatLog((prev) => prev.map((m) => (m.id === entryId ? { ...m, status: 'rendering', renderPct: 8 } : m)));
      await renderEntryClip(entryId, projectRef.current, fxVaultRef.current, span);
    },
    [chatLog, renderEntryClip]
  );

  const sendAiPrompt = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean || aiBusy) return;
      const reqId = 'me_' + Date.now();
      const workId = 'res_' + (Date.now() + 1);
      const pinned = aiRefsRef.current;
      persistChat((prev) => [
        ...prev,
        { id: reqId, kind: 'me', text: clean, refs: pinned.length ? pinned : undefined },
        { id: workId, kind: 'res', text: "Okay, I'll work on this…", status: 'working', renderPct: 0 },
      ]);
      if (pinned.length) setAiRefs([]);

      setAiBusy(true);
      try {
        const brief = buildCompactBrief(projectRef.current, assetMetaMapRef.current, {
          includeSkill: false,
          pinnedRefs: pinned,
        });
        const sysPrompt = buildSystemSkillPrompt(skillsRef.current);
        const refNote = pinned.length
          ? `\n\n## Target References\nOnly/primarily apply this request to: ${pinned
              .map((r) => `${r.label}${r.trackId ? ` (track ${r.trackId})` : ''}${r.detail ? ` [${r.detail}]` : ''}`)
              .join(', ')}`
          : '';
        const prompt = `${brief}${refNote}\n\n## Request\n${clean}`;
        const raw = await callServerAI(prompt, null, sysPrompt, byokRef.current);
        applyAiJsonText(raw, workId);
      } catch (e: unknown) {
        const msg = (e as Error)?.message || 'AI service unavailable offline.';
        persistChat((prev) =>
          prev.map((m) =>
            m.id === workId
              ? {
                  id: workId,
                  kind: 'ai',
                  text: msg,
                  err: true,
                  status: 'clipboard',
                }
              : m
          )
        );
      } finally {
        setAiBusy(false);
      }
    },
    [aiBusy, applyAiJsonText, persistChat]
  );

  const clearChat = useCallback(() => {
    persistChat(() => []);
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
    [notify, replaceProject, seek]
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
      const res = await runVideoExport({
        project: projectRef.current,
        fxVault: fxVaultRef.current,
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
      const metaText = `${res.ext.toUpperCase()} · ${res.width}×${res.height} · ${(res.blob.size / 1048576).toFixed(2)} MB`;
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
  }, [exportOptions, exportResult, exporting, notify, togglePlay]);

  const cancelExport = useCallback(() => {
    exportCancelledRef.current = true;
  }, []);

  const exportPng = useCallback(async () => {
    try {
      const blob = await exportCurrentFramePng({
        project: projectRef.current,
        fxVault: fxVaultRef.current,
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
      const blob = await exportProjectAudioWav(projectRef.current, audioBufferCacheRef.current);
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

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setActiveModal((m) => (m === 'palette' ? null : 'palette'));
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
        setFocusMode((f) => !f);
      } else if (k === '?') {
        setActiveModal('shortcuts');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal, redo, seek, splitAtPlayhead, togglePlay, undo]);

  const value: StudioContextValue = {
    project,
    fxVault,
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
    activeTab,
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
    setActiveTab,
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
    updateProject,
    replaceProject,
    saveUndoCheckpoint,
    undo,
    redo,
    seek,
    togglePlay,
    renderFrameNow,
    handleUploadedFiles,
    pickAudioSlot,
    addBlankCard,
    splitAtPlayhead,
    duplicateTrack,
    deleteTrack,
    moveTrack,
    useAssetFromPool,
    purgeUnusedMedia,
    loadTemplate,
    scanAllMedia,
    autoPlaceCaptionsY,
    runVisionDescribe,
    toggleAiRef,
    removeAiRef,
    clearAiRefs,
    applyPastedSnippetToTrack,
    addSkill,
    updateSkill,
    toggleSkill,
    deleteSkill,
    resetDefaultSkills,
    setByok,
    fetchModels,
    sendAiPrompt,
    applyAiJsonText,
    renderEntryVideo,
    jumpToClipEdit,
    clearChat,
    saveCustomFx,
    deleteCustomFx,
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
  };

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
};

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used inside StudioProvider');
  return ctx;
}

export { formatTC };
