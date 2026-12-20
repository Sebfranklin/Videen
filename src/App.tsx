import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Film,
  LayoutGrid,
  Layers,
  Move,
  Music,
  Palette,
  Plus,
  Scissors,
  Sliders,
  Bot,
  Type,
  Wand2,
} from 'lucide-react';
import { StudioProvider, useStudio } from './hooks/useStudioStore';
import { GuideOverlay } from './components/GuideOverlay';
import { OfflineIndicator } from './components/PWAInstallButton';
import { PreviewStage, StageLayoutMode } from './components/PreviewStage';
import { ProjectsHub } from './components/ProjectsHub';
import { TimelinePanel } from './components/TimelinePanel';
import { TopBar } from './components/TopBar';

const AiStudioPanel = lazy(() => import('./components/AiStudioPanel').then((m) => ({ default: m.AiStudioPanel })));
const CaptionsAudioPanel = lazy(() => import('./components/CaptionsAudioPanel').then((m) => ({ default: m.CaptionsAudioPanel })));
const ClipInspector = lazy(() => import('./components/ClipInspector').then((m) => ({ default: m.ClipInspector })));
const ExportPanel = lazy(() => import('./components/ExportPanel').then((m) => ({ default: m.ExportPanel })));
const MediaSelectView = lazy(() => import('./components/MediaSelectView').then((m) => ({ default: m.MediaSelectView })));
const Modals = lazy(() => import('./components/Modals').then((m) => ({ default: m.Modals })));
const SlidesPanel = lazy(() => import('./components/SlidesPanel').then((m) => ({ default: m.SlidesPanel })));

const SPLIT_LS_KEY = 'videen_split_v1';
const LEGACY_SPLIT_LS_KEY = 'royalcut_split_v1';
const DEFAULT_SPLIT_X = 58;

function useIsSplitViewport(): boolean {
  const [isSplit, setIsSplit] = useState(() => {
    if (typeof window === 'undefined') return true;
    const w = window.innerWidth;
    const h = window.innerHeight;
    return w >= 768 || (w >= 560 && w > h);
  });

  useEffect(() => {
    const check = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setIsSplit(w >= 768 || (w >= 560 && w > h));
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  return isSplit;
}

const EditorShell: React.FC = () => {
  const {
    project,
    editorPanel,
    selectedTrackId,
    inspectorOpen,
    focusMode,
    openEditorPanel,
    openPicker,
    openClipInspector,
    splitAtPlayhead,
    addBlankCard,
    scanAllMedia,
    goBack,
    notify,
  } = useStudio();

  const isSplitViewport = useIsSplitViewport();
  const layoutMode: StageLayoutMode = isSplitViewport ? 'split' : 'stacked';
  const showInspector = Boolean(inspectorOpen && selectedTrackId);
  useEffect(() => {
    if (!showInspector || isSplitViewport) return;
    const raf = requestAnimationFrame(() => {
      mobileInspectorRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(raf);
  }, [showInspector, isSplitViewport, selectedTrackId]);


  const mainRef = useRef<HTMLElement | null>(null);
  const mobileInspectorRef = useRef<HTMLDivElement | null>(null);
  const [splitX, setSplitX] = useState<number>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SPLIT_LS_KEY) || localStorage.getItem(LEGACY_SPLIT_LS_KEY) || '{}');
      const v = Number(saved.splitX);
      return Number.isFinite(v) ? Math.max(28, Math.min(76, v)) : DEFAULT_SPLIT_X;
    } catch {
      return DEFAULT_SPLIT_X;
    }
  });
  const [splitY, setSplitY] = useState<number | null>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SPLIT_LS_KEY) || localStorage.getItem(LEGACY_SPLIT_LS_KEY) || '{}');
      const v = Number(saved.splitY);
      return saved.splitY != null && Number.isFinite(v) ? Math.max(15, Math.min(60, v)) : null;
    } catch {
      return null;
    }
  });
  const [draggingSplit, setDraggingSplit] = useState(false);

  const dockScrollRef = useRef<HTMLDivElement | null>(null);
  const [dockEdges, setDockEdges] = useState({ left: false, right: false });

  const updateDockEdges = useCallback(() => {
    const el = dockScrollRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setDockEdges({ left: el.scrollLeft > 4, right: el.scrollLeft < max - 4 });
  }, []);

  useEffect(() => {
    const el = dockScrollRef.current;
    if (!el) {
      setDockEdges({ left: false, right: false });
      return;
    }
    updateDockEdges();
    el.addEventListener('scroll', updateDockEdges, { passive: true });
    const ro = new ResizeObserver(updateDockEdges);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', updateDockEdges);
      ro.disconnect();
    };
  }, [updateDockEdges, editorPanel, showInspector]);

  const scrollDock = useCallback((dir: 1 | -1) => {
    const el = dockScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_LS_KEY, JSON.stringify({ splitX, splitY }));
    } catch {}
  }, [splitX, splitY]);

  const startSplitDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      const container = mainRef.current;
      if (!container) return;
      setDraggingSplit(true);
      const startPointerId = e.pointerId;
      e.currentTarget.setPointerCapture?.(startPointerId);

      const updateFromPoint = (clientX: number, clientY: number) => {
        const rect = container.getBoundingClientRect();
        if (isSplitViewport) {
          const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
          setSplitX(Number(Math.max(28, Math.min(76, pct)).toFixed(1)));
        } else {
          const vh = Math.max(1, window.innerHeight);
          const targetViewportPx = clientY - rect.top - 84;
          const dvh = (targetViewportPx / vh) * 100;
          setSplitY(Number(Math.max(15, Math.min(60, dvh)).toFixed(1)));
        }
      };

      const onMove = (ev: PointerEvent) => {
        updateFromPoint(ev.clientX, ev.clientY);
      };
      const onUp = () => {
        setDraggingSplit(false);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [isSplitViewport]
  );

  const openTargetClipTab = (tab: 'basics' | 'color' | 'motion' | 'fx') => {
    const tid = selectedTrackId || project.tracks[0]?.id;
    if (!tid) {
      notify('Add a clip first', true);
      return;
    }
    openClipInspector(tid, tab);
  };

  // Reference-inspired Horizontally Scrollable Bottom Tool Dock
  const dockTools: Array<{
    id: string;
    label: string;
    Icon: React.FC<{ className?: string }>;
    accent?: boolean;
    active?: boolean;
    onClick: () => void;
  }> = [
    {
      id: 'add',
      label: 'Add',
      Icon: Plus,
      accent: true,
      onClick: () => openPicker('append'),
    },
    {
      id: 'ai',
      label: 'AI Studio',
      Icon: Bot,
      active: editorPanel === 'ai',
      onClick: () => openEditorPanel('ai'),
    },
    {
      id: 'text',
      label: 'Subtitle',
      Icon: Type,
      active: editorPanel === 'text',
      onClick: () => openEditorPanel('text'),
    },
    {
      id: 'audio',
      label: 'Audio',
      Icon: Music,
      active: editorPanel === 'audio',
      onClick: () => openEditorPanel('audio'),
    },
    {
      id: 'overlay',
      label: 'Overlay',
      Icon: Layers,
      active: editorPanel === 'overlay',
      onClick: () => openEditorPanel('overlay'),
    },
    {
      id: 'trim',
      label: 'Clip Edit',
      Icon: Sliders,
      onClick: () => openTargetClipTab('basics'),
    },
    {
      id: 'fx',
      label: 'FX',
      Icon: Wand2,
      onClick: () => openTargetClipTab('fx'),
    },
    {
      id: 'split',
      label: 'Split',
      Icon: Scissors,
      onClick: splitAtPlayhead,
    },
    {
      id: 'motion',
      label: 'Motion',
      Icon: Move,
      onClick: () => openTargetClipTab('motion'),
    },
    {
      id: 'color',
      label: 'Color',
      Icon: Palette,
      onClick: () => openTargetClipTab('color'),
    },
    {
      id: 'card',
      label: 'Title Card',
      Icon: Film,
      onClick: addBlankCard,
    },
    {
      id: 'scan',
      label: 'Scan',
      Icon: Eye,
      onClick: () => scanAllMedia(false),
    },
    {
      id: 'slides',
      label: 'Slides',
      Icon: LayoutGrid,
      active: editorPanel === 'slides',
      onClick: () => openEditorPanel('slides'),
    },
    {
      id: 'export',
      label: 'Export',
      Icon: Download,
      active: editorPanel === 'export',
      onClick: () => openEditorPanel('export'),
    },
  ];

  const subPanelLabel: Record<string, string> = {
    text: 'Subtitles & Text',
    audio: 'Voice & Music',
    overlay: 'Overlays & Stickers',
    ai: 'AI Studio',
    slides: 'Social Slides',
    export: 'Save & Export Video',
  };

  return (
    <div className="h-dvh w-full flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden">
      <a
        href="#workspace"
        className="sr-only focus:not-sr-only focus:absolute focus:z-[80] focus:top-2 focus:left-2 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-zinc-950 focus:shadow-lg"
      >
        Skip to editor workspace
      </a>
      <TopBar />

      {/* Main Responsive Workspace with Hand-Draggable Demarcation */}
      <main ref={mainRef} className={`flex-1 min-h-0 flex ${isSplitViewport ? 'flex-row' : 'flex-col'}`}>
        <div
          className={
            focusMode
              ? ''
              : isSplitViewport
              ? 'h-full min-h-0 min-w-[240px] max-w-[78%] shrink-0'
              : 'w-full shrink-0 min-h-0'
          }
          style={!focusMode && isSplitViewport ? { width: `${splitX}%` } : undefined}
        >
          <PreviewStage
            layoutMode={layoutMode}
            customViewportDvh={splitY}
            onResetCustomHeight={() => setSplitY(null)}
          />
        </div>

        {!focusMode && (
          <div
            role="separator"
            aria-orientation={isSplitViewport ? 'vertical' : 'horizontal'}
            aria-label="Drag to resize video player and editing panel"
            title="Drag to resize. Double-tap to reset"
            onPointerDown={startSplitDrag}
            onDoubleClick={() => (isSplitViewport ? setSplitX(DEFAULT_SPLIT_X) : setSplitY(null))}
            className={`touch-none select-none shrink-0 z-20 flex items-center justify-center transition-colors ${
              isSplitViewport
                ? 'w-2.5 h-full cursor-col-resize bg-zinc-200/70 dark:bg-zinc-900 hover:bg-blue-500/15'
                : 'w-full h-3.5 cursor-row-resize bg-zinc-200/70 dark:bg-zinc-900 hover:bg-blue-500/15'
            }`}
          >
            <div
              className={`rounded-full transition-colors ${
                isSplitViewport ? 'w-1 h-9' : 'w-10 h-1'
              } ${draggingSplit ? 'bg-blue-500' : 'bg-zinc-400/80 dark:bg-zinc-600'}`}
            />
          </div>
        )}

        <section id="workspace" tabIndex={-1} className="flex-1 min-w-0 min-h-0 flex flex-col bg-white dark:bg-zinc-950 overflow-hidden">
          {/* Sub-panel Navigation Bar (returns cleanly to Timeline via Back button or Hardware Back key) */}
          {!showInspector && editorPanel !== 'timeline' && (
            <div className="h-10 px-2.5 sm:px-4 border-b border-zinc-200/80 dark:border-zinc-800/70 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={goBack}
                className="min-h-[34px] px-2 -ml-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Timeline</span>
              </button>
              <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-300 truncate">
                {subPanelLabel[editorPanel] || ''}
              </span>
            </div>
          )}

          {/* Active Tool / Timeline Content */}
          <Suspense fallback={null}>
            {showInspector ? (
              isSplitViewport ? (
                <div className="flex flex-1 min-h-0 flex-col">
                  <ClipInspector inline />
                </div>
              ) : (
                <div className="flex-1 min-h-0 overflow-y-auto studio-scroll px-2.5 py-2">
                  <TimelinePanel />
                  <div ref={mobileInspectorRef}>
                    <ClipInspector />
                  </div>
                </div>
              )
            ) : (
              <div
                className={`flex-1 min-h-0 px-2.5 py-2 sm:p-4 ${
                  editorPanel === 'ai' ? 'flex flex-col overflow-hidden' : 'overflow-y-auto studio-scroll'
                }`}
              >
                {editorPanel === 'timeline' && <TimelinePanel />}
                {editorPanel === 'text' && <CaptionsAudioPanel initialSection="captions" />}
                {editorPanel === 'audio' && <CaptionsAudioPanel initialSection="audio" />}
                {editorPanel === 'overlay' && <CaptionsAudioPanel initialSection="overlays" />}
                {editorPanel === 'ai' && <AiStudioPanel />}
                {editorPanel === 'slides' && <SlidesPanel />}
                {editorPanel === 'export' && <ExportPanel />}
              </div>
            )}
          </Suspense>

          {/* Horizontally Scrollable Bottom Tool Dock (Reference Style — replaces static 4-tab bar) */}
          {!showInspector && editorPanel === 'timeline' && (
            <nav
              aria-label="Scrollable Editing Tools"
              className="border-t border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 px-1.5 py-1 pb-safe shrink-0 z-20"
            >
              <div className="flex items-center gap-0.5">
                {dockEdges.left && (
                  <button
                    type="button"
                    onClick={() => scrollDock(-1)}
                    aria-label="Show previous tools"
                    className="shrink-0 h-9 w-7 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                )}
                <div
                  ref={dockScrollRef}
                  className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar scroll-smooth"
                >
                  {dockTools.map(({ id, label, Icon, accent, active, onClick }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={onClick}
                      className={`min-w-[56px] min-h-[46px] px-2 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                        accent
                          ? 'text-blue-600 dark:text-blue-400 font-semibold hover:bg-blue-500/10'
                          : active
                          ? 'bg-zinc-100 dark:bg-zinc-900 text-blue-600 dark:text-blue-400'
                          : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
                {dockEdges.right && (
                  <button
                    type="button"
                    onClick={() => scrollDock(1)}
                    aria-label="Show more tools"
                    className="shrink-0 h-9 w-7 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </nav>
          )}
        </section>
      </main>
    </div>
  );
};

const StudioRouter: React.FC = () => {
  const { screen, toast } = useStudio();

  return (
    <>
      {screen === 'projects' && <ProjectsHub />}
      <Suspense fallback={null}>
        {screen === 'picker' && <MediaSelectView />}
        {screen === 'editor' && <EditorShell />}
        <Modals />
      </Suspense>
      <GuideOverlay />
      <OfflineIndicator />

      <div className="sr-only" role={toast?.err ? 'alert' : 'status'} aria-live={toast?.err ? 'assertive' : 'polite'} aria-atomic="true">
        {toast?.text || ''}
      </div>
      {toast && (
        <div
          aria-hidden="true"
          className={`fixed top-14 left-1/2 -translate-x-1/2 z-[70] px-3.5 py-2 rounded-xl text-xs font-medium shadow-lg border transition-opacity ${
            toast.err
              ? 'bg-zinc-950 border-red-500/60 text-red-300'
              : 'bg-zinc-950 border-zinc-800 text-zinc-100'
          }`}
        >
          {toast.text}
        </div>
      )}
    </>
  );
};

export default function App() {
  return (
    <StudioProvider>
      <StudioRouter />
    </StudioProvider>
  );
}
