import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Command,
  Download,
  Eye,
  History,
  LayoutTemplate,
  Moon,
  MoreHorizontal,
  Redo2,
  Smartphone,
  Sun,
  Undo2,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useStudio } from '../hooks/useStudioStore';

export const TopBar: React.FC = () => {
  const {
    project,
    undoCount,
    redoCount,
    theme,
    guideMode,
    setGuideMode,
    setGuideTip,
    undo,
    redo,
    toggleTheme,
    setActiveModal,
    setActiveTab,
    notify,
  } = useStudio();

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [menuOpen]);

  return (
    <header className="h-11 shrink-0 px-3 lg:px-5 bg-white dark:bg-zinc-950 border-b border-zinc-200/80 dark:border-zinc-800/70 flex items-center justify-between gap-2 z-30">
      {/* Zone 1: Clean Brand & Project Name */}
      <div className="flex items-center gap-2 min-w-0">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('clips');
          }}
          className="inline-flex items-center gap-2 text-sm font-bold tracking-tight text-zinc-950 dark:text-white whitespace-nowrap shrink-0"
        >
          <span className="w-6 h-6 rounded-md bg-blue-600 text-white grid place-items-center text-[11px] font-bold">
            R
          </span>
          <span>RoyalCut</span>
        </a>

        <button
          type="button"
          onClick={() => setActiveModal('rename')}
          data-help-title="Project Name"
          data-help-desc="Tap here anytime to rename your video project."
          className="hidden sm:inline-block text-xs font-medium text-zinc-400 dark:text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 truncate max-w-[160px] transition-colors"
        >
          / {project.meta.title || 'Untitled'}
        </button>
      </div>

      {/* Zone 2: Minimal Essential Tools (Undo, Redo, Eye Info Mode, More Menu — no Export button clutter at top) */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          disabled={!undoCount}
          onClick={undo}
          title="Undo"
          aria-label="Undo"
          data-help-title="Undo Last Change"
          data-help-desc="Reverses your most recent edit so you can try ideas without worry."
          className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200/80 dark:hover:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-400/70 disabled:border-zinc-200/70 dark:disabled:border-zinc-800 flex items-center justify-center transition-colors"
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
          className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200/80 dark:hover:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-400/70 disabled:border-zinc-200/70 dark:disabled:border-zinc-800 flex items-center justify-center transition-colors"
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
          className={`h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
            guideMode
              ? 'bg-blue-600 text-white'
              : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900'
          }`}
        >
          <Eye className="w-3.5 h-3.5 shrink-0" />
          <span>{guideMode ? 'Info On' : 'Info'}</span>
        </button>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="More studio tools"
            aria-expanded={menuOpen}
            data-help-title="More Studio Tools"
            data-help-desc="Opens starter templates, saved backups, light/dark appearance, and project health checks."
            className="w-8 h-8 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 flex items-center justify-center transition-colors"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-1.5 w-52 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl z-50 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setActiveModal('templates');
                }}
                className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
              >
                <LayoutTemplate className="w-3.5 h-3.5 text-zinc-400" />
                <span>Starter Templates</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setActiveTab('export');
                }}
                className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
              >
                <Download className="w-3.5 h-3.5 text-zinc-400" />
                <span>Save / Export Video</span>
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
                <span className="font-mono-tabular text-[10px] text-zinc-400">⌘K</span>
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
                      if (ok) notify('Installed RoyalCut Studio');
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
      </div>
    </header>
  );
};
