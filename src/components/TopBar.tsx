import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Command,
  Eye,
  FolderOpen,
  History,
  Moon,
  MoreHorizontal,
  Redo2,
  ScanLine,
  Smartphone,
  Sun,
  Undo2,
  Upload,
} from 'lucide-react';
import { AspectRatio } from '../types/studio';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useStudio } from '../hooks/useStudioStore';

const RATIO_CHOICES: Array<{ id: AspectRatio; label: string }> = [
  { id: '9:16', label: '9:16' },
  { id: '4:5', label: '4:5' },
  { id: '1:1', label: '1:1' },
  { id: '16:9', label: '16:9' },
  { id: '5:4', label: '5:4' },
];

export const TopBar: React.FC = () => {
  const {
    project,
    undoCount,
    redoCount,
    theme,
    guideMode,
    canGoForward,
    editorPanel,
    setGuideMode,
    setGuideTip,
    goBack,
    goForward,
    openProjectsHub,
    openEditorPanel,
    adaptActiveRatio,
    undo,
    redo,
    toggleTheme,
    setActiveModal,
    notify,
    scanAllMedia,
  } = useStudio();

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [menuOpen, setMenuOpen] = useState(false);
  const [ratioOpen, setRatioOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const ratioRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen && !ratioOpen) return;
    const onDown = (e: PointerEvent) => {
      if (menuOpen && menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (ratioOpen && ratioRef.current && !ratioRef.current.contains(e.target as Node)) {
        setRatioOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [menuOpen, ratioOpen]);

  return (
    <header className="h-11 shrink-0 px-1.5 sm:px-4 bg-white dark:bg-zinc-950 border-b border-zinc-200/80 dark:border-zinc-800/70 flex items-center justify-between gap-1 sm:gap-1.5 z-30">
      {/* Left: Back + Optional Forward + Editable Project Title */}
      <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
        <button
          type="button"
          onClick={goBack}
          title="Back"
          aria-label="Back"
          data-help-title="Back Navigation"
          data-help-desc="Goes back cleanly through panels or returns to Your Projects."
          className="w-11 h-11 sm:w-10 sm:h-10 rounded-lg text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 flex items-center justify-center transition-colors shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        {canGoForward && (
          <button
            type="button"
            onClick={goForward}
            title="Forward"
            aria-label="Forward"
            className="w-11 h-11 sm:w-10 sm:h-10 rounded-lg text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 flex items-center justify-center transition-colors shrink-0"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        )}

        <h1 className="min-w-0">
          <button
            type="button"
            onClick={() => setActiveModal('rename')}
            aria-label="Rename project"
            data-help-title="Project Name"
            data-help-desc="Tap here anytime to rename your video project."
            className="min-h-[36px] inline-flex items-center text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 hover:text-blue-500 truncate max-w-[120px] sm:max-w-[180px] px-1 transition-colors"
          >
            {project.meta.title || 'Untitled'}
          </button>
        </h1>
      </div>

      {/* Center: Quick Ratio Selector (like reference Original v) */}
      <div className="relative shrink-0" ref={ratioRef}>
        <button
          type="button"
          onClick={() => setRatioOpen((o) => !o)}
          aria-expanded={ratioOpen}
          data-help-title="Canvas Ratio"
          data-help-desc="Switches your video frame between 9:16 vertical, 4:5 portrait, 1:1 square, 16:9 widescreen, or 5:4."
          className="min-h-[36px] px-2 sm:px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-xs font-mono-tabular font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-800 inline-flex items-center gap-1 transition-colors"
        >
          <span>{project.meta.ratio || '9:16'}</span>
        </button>

        {ratioOpen && (
          <div className="absolute left-1/2 -translate-x-1/2 mt-1.5 w-36 py-1 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-lg z-50 text-xs">
            {RATIO_CHOICES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  adaptActiveRatio(r.id, true);
                  setRatioOpen(false);
                }}
                className={`w-full px-3 py-2 text-left font-mono-tabular flex items-center justify-between hover:bg-zinc-100 dark:hover:bg-zinc-800 ${
                  project.meta.ratio === r.id ? 'text-blue-500 font-bold' : 'text-zinc-700 dark:text-zinc-200'
                }`}
              >
                <span>{r.label}</span>
                {project.meta.ratio === r.id && <span>✓</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right: Undo/Redo, Info, More, Export */}
      <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
        <button
          type="button"
          disabled={!undoCount}
          onClick={undo}
          title="Undo"
          aria-label="Undo"
          data-help-title="Undo Last Change"
          data-help-desc="Reverses your most recent edit so you can try ideas without worry."
          className="w-11 h-11 sm:w-10 sm:h-10 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200/80 dark:hover:bg-zinc-800 disabled:opacity-35 flex items-center justify-center transition-colors"
        >
          <Undo2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          disabled={!redoCount}
          onClick={redo}
          title="Redo"
          aria-label="Redo"
          data-help-title="Redo Change"
          data-help-desc="Brings back an edit you just undid."
          className="w-11 h-11 sm:w-10 sm:h-10 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200/80 dark:hover:bg-zinc-800 disabled:opacity-35 flex items-center justify-center transition-colors"
        >
          <Redo2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          data-guide-bypass="true"
          onClick={() => {
            const next = !guideMode;
            setGuideMode(next);
            if (!next) setGuideTip(null);
          }}
          aria-pressed={guideMode}
          aria-label="What does each button do?"
          className={`w-11 h-11 sm:w-10 sm:h-10 rounded-lg inline-flex items-center justify-center transition-colors ${
            guideMode
              ? 'bg-blue-600 text-white'
              : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900'
          }`}
        >
          <Eye className="w-4 h-4" />
        </button>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="More studio tools"
            aria-expanded={menuOpen}
            className="w-11 h-11 sm:w-10 sm:h-10 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 flex items-center justify-center transition-colors"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-1.5 w-52 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-lg z-50 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  openProjectsHub();
                }}
                className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
              >
                <FolderOpen className="w-3.5 h-3.5 text-zinc-400" />
                <span>All Projects</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setActiveModal('palette');
                }}
                className="w-full px-3 py-2 flex items-center justify-between text-left text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Command className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Quick Search</span>
                </span>
                <span className="font-mono-tabular text-[10px] text-zinc-500 dark:text-zinc-400">⌘K</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setActiveModal('health');
                }}
                className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
              >
                <Activity className="w-3.5 h-3.5 text-zinc-400" />
                <span>Check Project</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  void scanAllMedia(false);
                }}
                className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
              >
                <ScanLine className="w-3.5 h-3.5 text-zinc-400" />
                <span>Rescan media</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setActiveModal('snapshots');
                }}
                className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
              >
                <History className="w-3.5 h-3.5 text-zinc-400" />
                <span>Saved Backups</span>
              </button>

              <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />

              <button
                type="button"
                onClick={() => {
                  toggleTheme();
                  setMenuOpen(false);
                }}
                className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
              >
                {theme === 'dark' ? (
                  <Sun className="w-3.5 h-3.5 text-zinc-400" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-zinc-400" />
                )}
                <span>{theme === 'dark' ? 'Light Theme' : 'Dark Theme'}</span>
              </button>

              {!isInstalled && (isInstallable || isIOS) && (
                <button
                  type="button"
                  onClick={async () => {
                    setMenuOpen(false);
                    if (isInstallable) {
                      const ok = await install();
                      if (ok) notify('Installed Videen');
                    } else {
                      setActiveModal('iosInstall');
                    }
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-blue-600 dark:text-blue-400 font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Install on Phone</span>
                </button>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => openEditorPanel(editorPanel === 'export' ? 'timeline' : 'export')}
          aria-label="Export video"
          title="Export video"
          className={`min-h-[40px] px-2.5 rounded-lg inline-flex items-center gap-1 text-xs font-semibold transition-colors shrink-0 ${
            editorPanel === 'export'
              ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-950'
              : 'bg-blue-600 hover:bg-blue-500 text-white'
          }`}
        >
          <Upload className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Export</span>
        </button>
      </div>
    </header>
  );
};
