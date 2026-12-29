import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Copy,
  FilePlus,
  Film,
  FolderPlus,
  Image as ImageIcon,
  Moon,
  MoreHorizontal,
  Music,
  Pencil,
  Plus,
  Search,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { formatTC, useStudio } from '../hooks/useStudioStore';
import { SavedProjectRecord } from '../types/studio';
import { getTemplatePreview, VIDEO_TEMPLATES } from '../engine/templates';

function formatRelativeDate(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function isToday(ts: number): boolean {
  const d = new Date(ts);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export const ProjectsHub: React.FC = () => {
  const {
    savedProjects,
    assets,
    theme,
    canGoForward,
    goForward,
    toggleTheme,
    openPicker,
    openProjectById,
    createBlankProjectAndEdit,
    createFromTemplate,
    createProjectFromAssets,
    handleUploadedFiles,
    renameProjectById,
    duplicateProjectById,
    deleteProjectById,
    purgeUnusedMedia,
  } = useStudio();

  const initialParams = new URLSearchParams(window.location.search);
  const [hubTab, setHubTab] = useState<'projects' | 'media'>(() => (initialParams.get('tab') === 'media' ? 'media' : 'projects'));
  const [query, setQuery] = useState(() => initialParams.get('q') || '');
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmCleanUnused, setConfirmCleanUnused] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (query.trim()) params.set('q', query);
      else params.delete('q');
      if (hubTab === 'media') params.set('tab', 'media');
      else params.delete('tab');
      const qs = params.toString();
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
    } catch {}
  }, [hubTab, query]);

  useEffect(() => {
    if (!menuOpenId) return;
    const onDown = (e: PointerEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setMenuOpenId(null);
        setConfirmDeleteId(null);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [menuOpenId]);

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return savedProjects;
    return savedProjects.filter((p) => p.title.toLowerCase().includes(q) || p.ratio.includes(q));
  }, [query, savedProjects]);

  const filteredAssets = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return assets;
    return assets.filter((a) => a.name.toLowerCase().includes(q) || a.type.includes(q));
  }, [assets, query]);

  const todayList = useMemo(() => filteredProjects.filter((p) => isToday(p.updatedAt)), [filteredProjects]);
  const earlierList = useMemo(() => filteredProjects.filter((p) => !isToday(p.updatedAt)), [filteredProjects]);

  const startRename = (rec: SavedProjectRecord) => {
    setMenuOpenId(null);
    setRenamingId(rec.id);
    setRenameText(rec.title);
  };

  const commitRename = (id: string) => {
    if (renameText.trim()) renameProjectById(id, renameText);
    setRenamingId(null);
  };

  const renderProjectRow = (rec: SavedProjectRecord) => {
    const isMenuOpen = menuOpenId === rec.id;
    const isRenaming = renamingId === rec.id;
    const durationText = rec.duration > 0 ? formatTC(rec.duration) : '00:00.0';
    const metaLine = [
      durationText,
      `${rec.clipCount} ${rec.clipCount === 1 ? 'clip' : 'clips'}`,
      rec.ratio,
      formatRelativeDate(rec.updatedAt),
    ].join(', ');

    return (
      <div
        key={rec.id}
        className="perf-item group relative flex items-center gap-3 py-2.5 px-1.5 rounded-xl hover:bg-zinc-100/80 dark:hover:bg-zinc-900/70 transition-colors"
      >
        <button
          type="button"
          onClick={() => openProjectById(rec.id)}
          className="flex-1 min-w-0 flex items-center gap-3 text-left"
        >
          {(() => {
            const tplPrev = !rec.thumbUrl ? rec.templatePreview : undefined;
            const cardTrack = !rec.thumbUrl && !tplPrev
              ? rec.project?.tracks?.find((t) => t.type === 'card' && t.card)
              : undefined;
            const card = cardTrack?.card;
            return (
              <div className="relative w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-xl overflow-hidden bg-zinc-900 shrink-0 flex items-center justify-center">
                {rec.thumbUrl ? (
                  <img src={rec.thumbUrl} alt={rec.title} width={72} height={72} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                ) : tplPrev ? (
                  <div
                    className="relative w-full h-full px-1.5 pt-2 pb-4 flex flex-col justify-between text-left"
                    style={{
                      background: `linear-gradient(155deg, ${tplPrev.bg1 || '#070B19'}, ${tplPrev.bg2 || '#143296'})`,
                      color: tplPrev.textColor || '#FFFFFF',
                    }}
                  >
                    <div
                      className="absolute inset-x-0 top-0 h-0.5"
                      style={{ backgroundColor: tplPrev.accent || '#38BDF8' }}
                    />
                    <span
                      className="text-[9px] sm:text-[10px] font-bold leading-[1.05] tracking-tight line-clamp-2"
                      style={{ whiteSpace: 'pre-line' }}
                    >
                      {tplPrev.headline || rec.title}
                    </span>
                    {tplPrev.beats.length > 0 && tplPrev.duration > 0 && (
                      <div className="flex items-center gap-0.5">
                        {tplPrev.beats.slice(0, 4).map((beat, idx) => (
                          <span key={idx} className="h-0.5 flex-1 rounded-full bg-white/25 overflow-hidden">
                            <span
                              className="block h-full rounded-full"
                              style={{
                                width: `${Math.max(15, Math.round((beat.duration / tplPrev.duration) * 100))}%`,
                                backgroundColor: tplPrev.accent || '#38BDF8',
                              }}
                            />
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ) : card ? (
                  <div
                    className="relative w-full h-full px-1.5 py-2 flex items-center justify-center text-center"
                    style={{
                      backgroundColor: card.bg1 || '#070B19',
                      color: card.textColor || '#FFFFFF',
                    }}
                  >
                    <div
                      className="absolute inset-x-0 top-0 h-0.5"
                      style={{ backgroundColor: card.accent || '#38BDF8' }}
                    />
                    <span
                      className="text-[9px] sm:text-[10px] font-bold leading-[1.05] tracking-tight line-clamp-3"
                      style={{ whiteSpace: 'pre-line' }}
                    >
                      {(card.headline || cardTrack?.label || rec.title).trim()}
                    </span>
                  </div>
                ) : (
                  <div className="w-full h-full bg-zinc-900 flex items-center justify-center">
                    <Film className="w-5 h-5 text-zinc-400" />
                  </div>
                )}
                <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 font-mono-tabular text-[10px] font-semibold text-white leading-none">
                  {durationText}
                </span>
              </div>
            );
          })()}

          <div className="flex-1 min-w-0">
            {isRenaming ? (
              <input
                type="text"
                autoFocus
                aria-label="Project name"
                name="projectName"
                autoComplete="off"
                value={renameText}
                onChange={(e) => setRenameText(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename(rec.id);
                  if (e.key === 'Escape') setRenamingId(null);
                }}
                onBlur={() => commitRename(rec.id)}
                className="w-full h-8 px-2 rounded-lg bg-white dark:bg-zinc-950 border border-blue-500 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              />
            ) : (
              <div className="text-sm font-semibold text-zinc-950 dark:text-zinc-100 truncate">
                {rec.title}
              </div>
            )}
            <div className="mt-1 text-xs text-zinc-600 dark:text-zinc-400 font-mono-tabular truncate">
              {metaLine}
            </div>
          </div>
        </button>

        <div className="relative shrink-0" ref={isMenuOpen ? menuWrapRef : undefined}>
          <button
            type="button"
            onClick={() => setMenuOpenId(isMenuOpen ? null : rec.id)}
            aria-label={`Project options for ${rec.title}`}
            className="w-10 h-10 rounded-xl text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/60 dark:hover:bg-zinc-800 flex items-center justify-center transition-colors"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          {isMenuOpen && (
            <div className="absolute right-0 top-10 w-40 py-1 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-lg z-30 text-xs">
              <button
                type="button"
                onClick={() => startRename(rec)}
                className="w-full px-3 py-2 flex items-center gap-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <Pencil className="w-3.5 h-3.5 text-zinc-400" />
                <span>Rename</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpenId(null);
                  duplicateProjectById(rec.id);
                }}
                className="w-full px-3 py-2 flex items-center gap-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <Copy className="w-3.5 h-3.5 text-zinc-400" />
                <span>Duplicate</span>
              </button>
              {confirmDeleteId === rec.id ? (
                <div className="px-2 py-1.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpenId(null);
                      setConfirmDeleteId(null);
                      deleteProjectById(rec.id);
                    }}
                    className="flex-1 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[11px] font-semibold"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="flex-1 py-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-[11px] font-medium"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(rec.id)}
                  className="w-full px-3 py-2 flex items-center gap-2 text-left text-red-500 hover:bg-red-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className={`h-dvh w-full flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden transition-colors ${
        dragOver ? 'ring-2 ring-inset ring-blue-500 bg-blue-950/10' : ''
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files?.length) handleUploadedFiles(e.dataTransfer.files);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,video/*,audio/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) handleUploadedFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Clean Header */}
      <header className="shrink-0 px-4 sm:px-6 pt-3.5 pb-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <img src="/icon.svg" alt="Videen" width={28} height={28} className="w-7 h-7 rounded-lg shrink-0" />
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-zinc-950 dark:text-white leading-tight truncate">
              Your Projects
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {canGoForward && (
            <button
              type="button"
              onClick={goForward}
              title="Forward to last editor view"
              aria-label="Go forward"
              className="w-10 h-10 rounded-xl bg-zinc-200/70 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-800 flex items-center justify-center transition-colors"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="w-10 h-10 rounded-xl bg-zinc-200/70 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white flex items-center justify-center transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <div className="flex-1 min-h-0 overflow-y-auto studio-scroll px-4 sm:px-6 pb-24">
        <div className="max-w-3xl mx-auto space-y-4">
          {/* Search Bar */}
          {(savedProjects.length > 0 || assets.length > 0) && (
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="Search projects and media"
                name="search"
                autoComplete="off"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search projects or uploaded media…"
                className="w-full h-10 pl-10 pr-9 rounded-xl bg-zinc-200/60 dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg text-zinc-400 hover:text-zinc-200 flex items-center justify-center"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Direct First-View Quick Create Strip (Add stuff right from initial view) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => openPicker('new')}
              className="col-span-2 sm:col-span-1 min-h-[48px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-[0.99] text-white inline-flex items-center justify-center sm:justify-start gap-2 text-sm font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>New Project</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[48px] px-3 rounded-xl bg-zinc-200/70 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 active:scale-[0.99] text-zinc-900 dark:text-zinc-100 inline-flex items-center justify-center gap-2 text-xs font-semibold transition-colors"
            >
              <Upload className="w-4 h-4 text-blue-500" />
              <span>Upload</span>
            </button>

            <button
              type="button"
              onClick={() => createBlankProjectAndEdit()}
              className="min-h-[48px] px-3 rounded-xl bg-zinc-200/70 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 active:scale-[0.99] text-zinc-900 dark:text-zinc-100 inline-flex items-center justify-center gap-2 text-xs font-semibold transition-colors"
            >
              <FilePlus className="w-4 h-4 text-zinc-600 dark:text-zinc-400" />
              <span>Blank</span>
            </button>
          </div>

          {/* Templates: one tap starts a ready-to-edit project */}
          <section aria-label="Templates" className="space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">Start from a template</h2>
              <span className="text-[11px] text-zinc-600 dark:text-zinc-400">Free, fully editable</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {VIDEO_TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => createFromTemplate(t.id)}
                  className="h-full flex flex-col text-left p-3 rounded-xl bg-zinc-200/70 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 active:scale-[0.99] transition-colors"
                >
                  {(() => {
                    const preview = getTemplatePreview(t);
                    const card = preview.track.type === 'card' ? preview.track.card : null;
                    const headline = preview.beats[0]?.text || card?.headline || preview.track.label;
                    return (
                      <div
                        className="relative mb-2 h-[84px] overflow-hidden rounded-xl px-2.5 sm:px-3 py-2 flex flex-col justify-between gap-1"
                        style={{
                          backgroundColor: card?.bg1 || '#111827',
                          color: card?.textColor || '#fff',
                        }}
                      >
                        <div
                          className="absolute inset-x-0 top-0 h-0.5"
                          style={{ backgroundColor: card?.accent || '#38bdf8' }}
                        />
                        <div className="flex items-start justify-between gap-1.5 min-w-0">
                          <div
                            className="min-w-0 text-[13px] sm:text-[14px] font-semibold leading-[1.08] tracking-tight line-clamp-3"
                            style={{ whiteSpace: 'pre-line' }}
                          >
                            {headline}
                          </div>
                          {card?.badge && (
                            <span className="shrink-0 rounded-full bg-black/30 px-1.5 py-0.5 text-[9px] font-semibold leading-none mt-0.5">
                              {card.badge}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 pt-0.5 shrink-0">
                          {preview.beats.slice(0, 5).map((beat, index) => (
                            <span key={`${beat.text}-${index}`} className="h-1 flex-1 rounded-full bg-white/25">
                              <span
                                className="block h-full rounded-full"
                                style={{
                                  width: `${Math.max(10, Math.round((beat.duration / preview.duration) * 100))}%`,
                                  backgroundColor: card?.accent || '#38bdf8',
                                }}
                              />
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                    <span>{t.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{getTemplatePreview(t).duration.toFixed(1)}s</span>
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100 leading-tight">{t.name}</div>
                  <div className="mt-1 text-[11px] leading-snug text-zinc-500 dark:text-zinc-400 line-clamp-2">{t.blurb}</div>
                  <div className="mt-auto pt-2 text-[11px] font-medium text-blue-600 dark:text-blue-400">
                    Use template
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Clean Underline Tabs: Projects | Media Library */}
          <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800/80">
            <div className="flex items-center gap-5" role="tablist" aria-label="Projects and media">
              <button
                type="button"
                role="tab"
                aria-selected={hubTab === 'projects'}
                onClick={() => setHubTab('projects')}
                className={`pb-2 text-xs sm:text-sm font-semibold border-b-2 transition-colors ${
                  hubTab === 'projects'
                    ? 'border-blue-600 text-zinc-950 dark:text-white'
                    : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
                }`}
              >
                Projects ({savedProjects.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={hubTab === 'media'}
                onClick={() => setHubTab('media')}
                className={`pb-2 text-xs sm:text-sm font-semibold border-b-2 transition-colors ${
                  hubTab === 'media'
                    ? 'border-blue-600 text-zinc-950 dark:text-white'
                    : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
                }`}
              >
                Media Library ({assets.length})
              </button>
            </div>

            {hubTab === 'media' && assets.length > 0 &&
              (confirmCleanUnused ? (
                <div className="pb-2 flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmCleanUnused(false);
                      purgeUnusedMedia();
                    }}
                    className="font-semibold text-red-500 hover:text-red-400"
                  >
                    Confirm clean
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmCleanUnused(false)}
                    className="font-medium text-zinc-500 hover:text-zinc-300"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmCleanUnused(true)}
                  className="pb-2 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-red-500 transition-colors"
                >
                  Clean Unused
                </button>
              ))}
          </div>

          {/* Tab Body */}
          {hubTab === 'projects' ? (
            savedProjects.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-3">
                <div className="w-12 h-12 rounded-xl bg-zinc-200/70 dark:bg-zinc-900 mx-auto flex items-center justify-center">
                  <FolderPlus className="w-6 h-6 text-blue-500" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Start your first edit
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mx-auto">
                    Tap + to choose clips or drop photos, videos, and music right onto this screen.
                  </p>
                </div>
                <div className="pt-1 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => openPicker('new')}
                    className="min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Select &amp; Add Media</span>
                  </button>
                </div>
              </div>
            ) : filteredProjects.length === 0 ? (
              <p className="py-10 text-center text-xs text-zinc-500">No projects match "{query}".</p>
            ) : (
              <div className="space-y-4">
                {todayList.length > 0 && (
                  <section className="space-y-1">
                    <h2 className="text-xs font-semibold text-zinc-600 dark:text-zinc-300 px-1">
                      Today
                    </h2>
                    <div className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
                      {todayList.map(renderProjectRow)}
                    </div>
                  </section>
                )}

                {earlierList.length > 0 && (
                  <section className="space-y-1">
                    <h2 className="text-xs font-semibold text-zinc-600 dark:text-zinc-300 px-1">
                      Earlier
                    </h2>
                    <div className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
                      {earlierList.map(renderProjectRow)}
                    </div>
                  </section>
                )}
              </div>
            )
          ) : filteredAssets.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-xs text-zinc-500">No media files in your local library yet.</p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[40px] px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Photos, Video, or Audio</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
              {filteredAssets.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => createProjectFromAssets([a])}
                  className="perf-item group relative aspect-square rounded-xl overflow-hidden bg-zinc-900 text-left focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {a.thumbUrl ? (
                    <img src={a.thumbUrl} alt={a.name} width={160} height={160} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-2 text-zinc-400 gap-1">
                      {a.type === 'audio' ? (
                        <Music className="w-6 h-6 text-amber-400" />
                      ) : a.type === 'video' ? (
                        <Film className="w-6 h-6 text-blue-400" />
                      ) : (
                        <ImageIcon className="w-6 h-6" />
                      )}
                      <span className="text-[10px] truncate w-full text-center px-1">{a.name}</span>
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 p-1.5 bg-black/70 flex items-center justify-between text-[10px] text-white">
                    <span className="truncate font-medium">{a.name}</span>
                    {a.duration > 0 && (
                      <span className="font-mono-tabular shrink-0 ml-1">
                        {Math.round(a.duration)}s
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Floating Thumb-Zone + Creation Button (like reference) */}
      <button
        type="button"
        onClick={() => openPicker('new')}
        aria-label="Create new project"
        title="New Project — Select & Add Media"
        className="sm:hidden fixed bottom-5 right-5 z-30 w-14 h-14 rounded-full bg-blue-600 hover:bg-blue-500 active:scale-95 text-white shadow-lg flex items-center justify-center transition-colors"
      >
        <Plus className="w-6 h-6 stroke-[2.5]" />
      </button>
    </div>
  );
};
