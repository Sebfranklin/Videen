import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Captions, Download, Film, Sparkles } from 'lucide-react';
import { ActiveTab, StudioProvider, useStudio } from './hooks/useStudioStore';
import { AiStudioPanel } from './components/AiStudioPanel';
import { CaptionsAudioPanel } from './components/CaptionsAudioPanel';
import { ClipInspector } from './components/ClipInspector';
import { ExportPanel } from './components/ExportPanel';
import { GuideOverlay } from './components/GuideOverlay';
import { Modals } from './components/Modals';
import { OfflineIndicator } from './components/PWAInstallButton';
import { PreviewStage, StageLayoutMode } from './components/PreviewStage';
import { TimelinePanel } from './components/TimelinePanel';
import { TopBar } from './components/TopBar';

const SPLIT_LS_KEY = 'royalcut_split_v1';
const DEFAULT_SPLIT_X = 58;

const TABS: Array<{
  id: ActiveTab;
  label: string;
  help: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'clips',
    label: 'Clips',
    help: 'Add photos, videos, title cards, overlays, and reorder your sequence.',
    Icon: Film,
  },
  {
    id: 'text',
    label: 'Text & Audio',
    help: 'Write timed subtitles, pick caption styles, and add voiceover or music.',
    Icon: Captions,
  },
  {
    id: 'ai',
    label: 'AI Editor',
    help: 'Ask the AI in plain English to edit clips, add effects, and preview right in chat.',
    Icon: Sparkles,
  },
  {
    id: 'export',
    label: 'Save Video',
    help: 'Choose video quality and save your finished MP4 video to your device.',
    Icon: Download,
  },
];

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

const StudioShell: React.FC = () => {
  const { activeTab, setActiveTab, selectedTrackId, inspectorOpen, setInspectorOpen, focusMode, toast } = useStudio();
  const isSplitViewport = useIsSplitViewport();
  const layoutMode: StageLayoutMode = isSplitViewport ? 'split' : 'stacked';
  const showInspector = Boolean(inspectorOpen && selectedTrackId);

  const mainRef = useRef<HTMLElement | null>(null);
  const [splitX, setSplitX] = useState<number>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SPLIT_LS_KEY) || '{}');
      const v = Number(saved.splitX);
      return Number.isFinite(v) ? Math.max(28, Math.min(76, v)) : DEFAULT_SPLIT_X;
    } catch {
      return DEFAULT_SPLIT_X;
    }
  });
  const [splitY, setSplitY] = useState<number | null>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SPLIT_LS_KEY) || '{}');
      const v = Number(saved.splitY);
      return saved.splitY != null && Number.isFinite(v) ? Math.max(15, Math.min(60, v)) : null;
    } catch {
      return null;
    }
  });
  const [draggingSplit, setDraggingSplit] = useState(false);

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
          // Account for scrubber + transport strip (~84px) below the canvas viewport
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

  return (
    <div className="h-dvh w-full flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden">
      <TopBar />

      {/* Main Responsive Workspace with Hand-Draggable Demarcation */}
      <main
        ref={mainRef}
        className={`flex-1 min-h-0 flex ${isSplitViewport ? 'flex-row' : 'flex-col'}`}
      >
        <div
          className={
            focusMode
              ? ''
              : isSplitViewport
              ? 'h-full min-h-0 min-w-[240px] max-w-[78%] shrink-0'
              : 'w-full shrink-0'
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
            title="Drag to resize · Double-tap to reset"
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
              } ${
                draggingSplit
                  ? 'bg-blue-500'
                  : 'bg-zinc-400/80 dark:bg-zinc-600'
              }`}
            />
          </div>
        )}

        <section className="flex-1 min-w-0 min-h-0 flex flex-col bg-white dark:bg-zinc-950 overflow-hidden">
          {/* Split-mode Top Tab Bar */}
          {isSplitViewport && (
            <nav
              className="grid grid-cols-4 border-b border-zinc-200 dark:border-zinc-800/80 px-2 pt-1.5 gap-1 shrink-0"
              aria-label="Studio Workspace Tabs"
            >
              {TABS.map(({ id, label, help, Icon }) => {
                const active = activeTab === id && !showInspector;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setInspectorOpen(false);
                      setActiveTab(id);
                    }}
                    data-help-title={`${label} Tab`}
                    data-help-desc={help}
                    className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                        : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          )}

          {/* Active Workspace Content */}
          {showInspector ? (
            isSplitViewport ? (
              <div className="flex flex-1 min-h-0 flex-col">
                <ClipInspector inline />
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto studio-scroll px-2.5 py-2">
                {activeTab === 'clips' && <TimelinePanel />}
                {activeTab === 'text' && <CaptionsAudioPanel />}
                {activeTab === 'ai' && <AiStudioPanel />}
                {activeTab === 'export' && <ExportPanel />}
                <ClipInspector />
              </div>
            )
          ) : (
            <div
              className={`flex-1 min-h-0 px-2.5 py-2 sm:p-4 ${
                activeTab === 'ai' ? 'flex flex-col overflow-hidden' : 'overflow-y-auto studio-scroll'
              }`}
            >
              {activeTab === 'clips' && <TimelinePanel />}
              {activeTab === 'text' && <CaptionsAudioPanel />}
              {activeTab === 'ai' && <AiStudioPanel />}
              {activeTab === 'export' && <ExportPanel />}
            </div>
          )}

          {/* Mobile Portrait Fixed Thumb-Zone Bottom Tab Bar */}
          {!isSplitViewport && (
            <nav
              className="grid grid-cols-4 border-t border-zinc-200 dark:border-zinc-800/80 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md px-1 pt-0.5 pb-safe shrink-0 z-20"
              aria-label="Mobile Navigation"
            >
              {TABS.map(({ id, label, help, Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setInspectorOpen(false);
                      setActiveTab(id);
                    }}
                    data-help-title={`${label} Tab`}
                    data-help-desc={help}
                    className={`min-h-[42px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium transition-colors whitespace-nowrap ${
                      active ? 'text-blue-600 dark:text-blue-400' : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          )}
        </section>
      </main>

      <Modals />
      <GuideOverlay />
      <OfflineIndicator />

      {toast && (
        <div
          role="status"
          className={`fixed top-14 left-1/2 -translate-x-1/2 z-[70] px-3.5 py-2 rounded-xl text-xs font-medium shadow-xl border transition-all ${
            toast.err
              ? 'bg-zinc-950 border-red-500/60 text-red-300'
              : 'bg-zinc-950 border-zinc-800 text-zinc-100'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <StudioProvider>
      <StudioShell />
    </StudioProvider>
  );
}
