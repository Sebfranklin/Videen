import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Download,
  LayoutGrid,
  Layers,
  Music,
  Plus,
  Sliders,
  Type,
  X,
} from 'lucide-react';
import { StudioProvider, useStudio } from './hooks/useStudioStore';
import { GuideOverlay } from './components/GuideOverlay';
import { OfflineIndicator } from './components/PWAInstallButton';
import { PreviewStage, StageLayoutMode } from './components/PreviewStage';
import { ProjectsHub } from './components/ProjectsHub';
import { TimelinePanel } from './components/TimelinePanel';
import { ToolDock, DockTool } from './components/ToolDock';
import { TopBar } from './components/TopBar';

const AiStudioPanel = lazy(() => import('./components/AiStudioPanel').then((m) => ({ default: m.AiStudioPanel })));
const CaptionsAudioPanel = lazy(() => import('./components/CaptionsAudioPanel').then((m) => ({ default: m.CaptionsAudioPanel })));
const ClipInspector = lazy(() => import('./components/ClipInspector').then((m) => ({ default: m.ClipInspector })));
const ExportPanel = lazy(() => import('./components/ExportPanel').then((m) => ({ default: m.ExportPanel })));
const MediaSelectView = lazy(() => import('./components/MediaSelectView').then((m) => ({ default: m.MediaSelectView })));
const Modals = lazy(() => import('./components/Modals').then((m) => ({ default: m.Modals })));
const SlidesPanel = lazy(() => import('./components/SlidesPanel').then((m) => ({ default: m.SlidesPanel })));

const LAYOUT_LS_KEY = 'videen_layout_v2';
const LEGACY_LAYOUT_LS_KEY = 'videen_split_v1';
const DEFAULT_TIMELINE_H = 340;
const DEFAULT_PREVIEW_PCT = 46;
const WIDE_MIN_WIDTH = 1024;

type LayoutPrefs = { timelineH?: number; previewPct?: number };

function readLayoutPrefs(): LayoutPrefs {
  try {
    const raw = localStorage.getItem(LAYOUT_LS_KEY) || localStorage.getItem(LEGACY_LAYOUT_LS_KEY) || '{}';
    const parsed = JSON.parse(raw) as LayoutPrefs;
    return {
      timelineH: Number.isFinite(parsed.timelineH) ? Number(parsed.timelineH) : undefined,
      previewPct: Number.isFinite(parsed.previewPct) ? Number(parsed.previewPct) : undefined,
    };
  } catch {
    return {};
  }
}

function useIsWideViewport(): boolean {
  const [isWide, setIsWide] = useState(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= WIDE_MIN_WIDTH
  );

  useEffect(() => {
    const check = () => setIsWide(window.innerWidth >= WIDE_MIN_WIDTH);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  return isWide;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const PANEL_TITLES: Record<string, string> = {
  text: 'Subtitles & text',
  audio: 'Voice & music',
  overlay: 'Overlays & stickers',
  ai: 'AI Studio',
  slides: 'Social slides',
  export: 'Save & export',
  timeline: 'Timeline',
};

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
    setInspectorOpen,
    goBack,
    notify,
  } = useStudio();

  const isWide = useIsWideViewport();
  const layoutMode: StageLayoutMode = isWide ? 'split' : 'stacked';
  const showInspector = Boolean(inspectorOpen && selectedTrackId);

  const mainRef = useRef<HTMLElement | null>(null);
  const [timelineH, setTimelineH] = useState<number>(() => readLayoutPrefs().timelineH ?? DEFAULT_TIMELINE_H);
  const [previewPct, setPreviewPct] = useState<number>(() => readLayoutPrefs().previewPct ?? DEFAULT_PREVIEW_PCT);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(LAYOUT_LS_KEY, JSON.stringify({ timelineH, previewPct }));
    } catch {}
  }, [timelineH, previewPct]);

  const startResize = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      const container = mainRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const startY = e.clientY;
      const startTimeline = timelineH;
      setDragging(true);

      const onMove = (ev: PointerEvent) => {
        if (isWide) {
          const maxH = Math.max(220, rect.height - 240);
          setTimelineH(Math.round(clamp(startTimeline + (startY - ev.clientY), 180, maxH)));
        } else {
          const pct = ((ev.clientY - rect.top) / Math.max(1, rect.height)) * 100;
          setPreviewPct(Number(clamp(pct, 26, 62).toFixed(1)));
        }
      };
      const onUp = () => {
        setDragging(false);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [isWide, timelineH]
  );

  const resetLayout = () => {
    setTimelineH(DEFAULT_TIMELINE_H);
    setPreviewPct(DEFAULT_PREVIEW_PCT);
  };

  const nudgeLayout = (delta: number) => {
    if (isWide) {
      setTimelineH((h) => Math.round(clamp(h + delta, 180, Math.max(220, window.innerHeight * 0.62))));
    } else {
      setPreviewPct((p) => Number(clamp(p - delta * 0.4, 26, 62).toFixed(1)));
    }
  };

  const openTargetClipTab = (tab: 'basics' | 'color' | 'motion' | 'fx') => {
    const tid = selectedTrackId || project.tracks[0]?.id;
    if (!tid) {
      notify('Add a clip first', true);
      return;
    }
    openClipInspector(tid, tab);
  };

  const closeSidebar = () => {
    if (showInspector) setInspectorOpen(false);
    else openEditorPanel('timeline');
  };

  const dockTools: DockTool[] = [
    { id: 'add', label: 'Add', Icon: Plus, accent: true, onClick: () => openPicker('append') },
    { id: 'ai', label: 'AI Studio', Icon: Bot, active: editorPanel === 'ai', onClick: () => openEditorPanel('ai') },
    { id: 'text', label: 'Subtitle', Icon: Type, active: editorPanel === 'text', onClick: () => openEditorPanel('text') },
    { id: 'audio', label: 'Audio', Icon: Music, active: editorPanel === 'audio', onClick: () => openEditorPanel('audio') },
    { id: 'overlay', label: 'Overlay', Icon: Layers, active: editorPanel === 'overlay', onClick: () => openEditorPanel('overlay') },
    { id: 'edit', label: 'Edit clip', Icon: Sliders, active: showInspector, onClick: () => openTargetClipTab('basics') },
    { id: 'slides', label: 'Slides', Icon: LayoutGrid, active: editorPanel === 'slides', onClick: () => openEditorPanel('slides') },
    { id: 'export', label: 'Export', Icon: Download, active: editorPanel === 'export', onClick: () => openEditorPanel('export') },
  ];

  const panelBody =
    editorPanel === 'text' ? (
      <CaptionsAudioPanel initialSection="captions" />
    ) : editorPanel === 'audio' ? (
      <CaptionsAudioPanel initialSection="audio" />
    ) : editorPanel === 'overlay' ? (
      <CaptionsAudioPanel initialSection="overlays" />
    ) : editorPanel === 'ai' ? (
      <AiStudioPanel />
    ) : editorPanel === 'slides' ? (
      <SlidesPanel />
    ) : editorPanel === 'export' ? (
      <ExportPanel />
    ) : null;

  const sidebarOpen = isWide && (showInspector || (editorPanel !== 'timeline' && Boolean(panelBody)));
  const sidebarTitle = showInspector ? 'Clip settings' : PANEL_TITLES[editorPanel] || '';

  const resizeHandle = (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label="Resize video preview and editing area"
      aria-valuenow={isWide ? timelineH : Math.round(previewPct)}
      aria-valuemin={isWide ? 180 : 26}
      aria-valuemax={
        isWide
          ? Math.round(Math.max(220, (typeof window !== 'undefined' ? window.innerHeight : 900) * 0.62))
          : 62
      }
      tabIndex={0}
      title="Drag to resize. Double-click to reset"
      onPointerDown={startResize}
      onDoubleClick={resetLayout}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          nudgeLayout(24);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          nudgeLayout(-24);
        } else if (e.key === 'Home') {
          e.preventDefault();
          resetLayout();
        }
      }}
      className="group relative shrink-0 w-full h-3 cursor-row-resize touch-none select-none bg-zinc-100 dark:bg-zinc-900 hover:bg-blue-500/15 focus-visible:bg-blue-500/20 z-20 flex items-center justify-center"
    >
      <span
        aria-hidden="true"
        className={`rounded-full h-1 w-10 transition-colors ${
          dragging ? 'bg-blue-500' : 'bg-zinc-400/70 dark:bg-zinc-600 group-hover:bg-blue-500/70'
        }`}
      />
    </div>
  );

  if (focusMode) {
    return (
      <div className="h-dvh w-full flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden">
        <TopBar />
        <main className="flex-1 min-h-0">
          <PreviewStage layoutMode={layoutMode} />
        </main>
      </div>
    );
  }

  if (isWide) {
    return (
      <div className="h-dvh w-full flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden">
        <a
          href="#workspace"
          className="sr-only focus:not-sr-only focus:absolute focus:z-[80] focus:top-2 focus:left-2 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-zinc-950 focus:shadow-lg"
        >
          Skip to editor workspace
        </a>
        <TopBar />

        <main ref={mainRef} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 flex flex-row">
            <div className="flex-1 min-w-0 min-h-0">
              <PreviewStage layoutMode="split" />
            </div>

            {sidebarOpen && (
              <aside
                aria-label={sidebarTitle}
                className="w-[360px] xl:w-[400px] shrink-0 min-h-0 flex flex-col border-l border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950"
              >
                <div className="h-10 px-3 shrink-0 flex items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/70">
                  <h2 className="text-xs font-semibold text-zinc-800 dark:text-zinc-100 truncate">{sidebarTitle}</h2>
                  <button
                    type="button"
                    onClick={closeSidebar}
                    aria-label={`Close ${sidebarTitle}`}
                    className="w-8 h-8 -mr-1 rounded-lg inline-flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-white transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div
                  className={`flex-1 min-h-0 studio-scroll ${
                    editorPanel === 'ai' && !showInspector
                      ? 'flex flex-col overflow-hidden p-2'
                      : 'overflow-y-auto p-3'
                  }`}
                >
                  <Suspense fallback={null}>{showInspector ? <ClipInspector inline /> : panelBody}</Suspense>
                </div>
              </aside>
            )}
          </div>

          {resizeHandle}

          <section
            id="workspace"
            tabIndex={-1}
            style={{ height: timelineH }}
            className="shrink-0 min-h-0 flex flex-col bg-white dark:bg-zinc-950"
          >
            <div className="flex-1 min-h-0 overflow-hidden px-2 py-2">
              <TimelinePanel />
            </div>
          </section>

          <ToolDock tools={dockTools} />
        </main>
      </div>
    );
  }

  return (
    <div className="h-dvh w-full flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden">
      <a
        href="#workspace"
        className="sr-only focus:not-sr-only focus:absolute focus:z-[80] focus:top-2 focus:left-2 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-zinc-950 focus:shadow-lg"
      >
        Skip to editor workspace
      </a>
      <TopBar />

      <main ref={mainRef} className="flex-1 min-h-0 flex flex-col">
        <div style={{ height: `${previewPct}%` }} className="shrink-0 min-h-0 overflow-hidden">
          <PreviewStage
            layoutMode="stacked"
            compact={previewPct <= 34}
            onToggleCompact={() => setPreviewPct((p) => (p <= 34 ? 46 : 32))}
          />
        </div>

        {resizeHandle}

        <section id="workspace" tabIndex={-1} className="flex-1 min-h-0 flex flex-col bg-white dark:bg-zinc-950">
          {(editorPanel !== 'timeline' || showInspector) && (
            <div className="h-10 px-2.5 border-b border-zinc-200/80 dark:border-zinc-800/70 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={goBack}
                className="min-h-[34px] px-2 -ml-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Timeline</span>
              </button>
              <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-300 truncate">
                {showInspector ? 'Clip settings' : PANEL_TITLES[editorPanel] || ''}
              </span>
            </div>
          )}

          <div
            className={`flex-1 min-h-0 px-2.5 py-2 ${
              editorPanel === 'ai' && !showInspector ? 'flex flex-col overflow-hidden' : 'overflow-y-auto studio-scroll'
            }`}
          >
            <Suspense fallback={null}>
              {showInspector ? (
                <ClipInspector />
              ) : (
                panelBody ?? <TimelinePanel />
              )}
            </Suspense>
          </div>
        </section>

        <ToolDock tools={dockTools} />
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
          role="status"
          aria-live="polite"
          data-toast="true"
          className={`fixed left-1/2 -translate-x-1/2 z-[70] max-w-[calc(100%-2rem)] px-3.5 py-2 rounded-xl text-xs font-medium text-center shadow-lg border transition-opacity bottom-[calc(env(safe-area-inset-bottom)+6.5rem)] sm:bottom-auto sm:top-14 ${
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
