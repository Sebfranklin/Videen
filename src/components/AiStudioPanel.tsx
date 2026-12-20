import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  AtSign,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardPaste,
  Code,
  Copy,
  Eye,
  EyeOff,
  FileCode,
  Film,
  KeyRound,
  LayoutGrid,
  Maximize2,
  MoreHorizontal,
  Music,
  Paperclip,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  AI_MODELS,
  DEFAULT_AI_MODEL,
  FULL_SKILL,
  PRESET_SUGGESTED_MODELS,
  PROVIDER_PRESETS,
  TOKENHARBOR_BASE_URL,
  isTokenHarborUrl,
  normBaseUrl,
} from '../engine/aiBridge';
import { useStudio } from '../hooks/useStudioStore';
import { ChatClipPlayer } from './ChatClipPlayer';
import { ChatSlideBriefCard, ChatSlideCard } from './ChatSlideCard';

const STARTER_PROMPTS = [
  'Give me 3 hook ideas for my opening clip',
  'Create a 5-slide carousel from my topic',
  'Make a punchy short video from my clips with bold titles',
  'Clean up the audio and cut out the long pauses',
  'How do I export a GIF or SVG from my slides?',
];

const NEXT_STEPS = [
  'Add captions',
  'Make it vertical (9:16)',
  'Cut the long pauses',
  'Show me another version',
];

export const AiStudioPanel: React.FC = () => {
  const {
    project,
    fxVault,
    animVault,
    transVault,
    reviewBeforeApply,
    selectedTrackId,
    chatLog,
    chatThreads,
    activeThreadId,
    aiStreamingText,
    aiThinkingStep,
    aiBusy,
    activeModal,
    aiSubTab,
    chatFullScreen,
    skills,
    aiRefs,
    layoutReport,
    byok,
    availableModels,
    modelsLoading,
    modelsError,
    setByok,
    setReviewBeforeApply,
    fetchModels,
    setAiSubTab,
    setChatFullScreen,
    addSkill,
    updateSkill,
    toggleSkill,
    deleteSkill,
    resetDefaultSkills,
    toggleAiRef,
    removeAiRef,
    clearAiRefs,
    sendAiPrompt,
    attachFilesToChat,
    tweakProposalParam,
    commitAiProposal,
    dismissAiProposal,
    renderEntryVideo,
    clearChat,
    newChat,
    selectThread,
    deleteThread,
    stopAiRequest,
    restoreToEntry,
    jumpToClipEdit,
    openEditorPanel,
    setSlideDeck,
    loadSlidesAsEditableTracks,
    updateChatSlideDeck,
    openSlideBriefInChat,
    dismissChatEntry,
    copyBriefText,
    copyRawText,
    setActiveModal,
    setEditingCustomFxId,
    deleteCustomFx,
    deleteCustomAnim,
    deleteCustomTrans,
    resetDisabledCustomFx,
    updateProject,
    undo,
    redo,
    undoCount,
    redoCount,
    notify,
  } = useStudio();

  const [input, setInput] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [showFxDrawer, setShowFxDrawer] = useState(false);
  const [libraryTab, setLibraryTab] = useState<'fx' | 'anims' | 'trans'>('fx');
  const [showRefPicker, setShowRefPicker] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [composerMode, setComposerMode] = useState<'auto' | 'slide' | 'video' | 'audio'>('auto');
  const [showApiKey, setShowApiKey] = useState(false);
  const [modelFilter, setModelFilter] = useState('');
  const [modelOpen, setModelOpen] = useState(false);
  const [attachBusy, setAttachBusy] = useState(false);
  const [pasteSkillOpen, setPasteSkillOpen] = useState(false);
  const plusMenuRef = useRef<HTMLDivElement | null>(null);
  const [pasteSkillDraft, setPasteSkillDraft] = useState('');
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [expandedSkillIds, setExpandedSkillIds] = useState<Record<string, boolean>>({});

  const feedRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const modelRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const copyPromptText = async (id: string, text: string) => {
    const ok = await copyRawText(text);
    if (!ok) return;
    setCopiedMsgId(id);
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedMsgId(null), 1600);
  };

  useEffect(() => {
    const el = feedRef.current;
    if (!el || aiSubTab !== 'chat') return;
    el.scrollTop = el.scrollHeight;
  }, [chatLog.length, aiBusy, chatFullScreen, aiSubTab]);

  // Mobile-first: on phones the split editor leaves the chat a cramped
  // half-screen. Start in the full-screen chat overlay there (thumb-zone
  // composer, full feed); exiting returns to the split editor.
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 640 && !chatFullScreen) {
      setChatFullScreen(true);
    }
    // Mount-only: respect the user's later toggle choices.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  useEffect(() => {
    if (!modelOpen) return;
    const onDown = (e: PointerEvent) => {
      if (modelRef.current && !modelRef.current.contains(e.target as Node)) setModelOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [modelOpen]);

  useEffect(() => {
    if (!plusMenuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) setPlusMenuOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [plusMenuOpen]);

  useEffect(() => {
    if (!chatFullScreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !activeModal) {
        setChatFullScreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeModal, chatFullScreen]);

  const handleAttach = async (files: File[]) => {
    if (!files.length) return;
    setAttachBusy(true);
    try {
      await attachFilesToChat(files, input.trim() || undefined);
      setInput('');
    } finally {
      setAttachBusy(false);
    }
  };

  const handleSend = async () => {
    const t = input.trim();
    if (!t || aiBusy) return;
    setInput('');
    setShowRefPicker(false);
    const outgoing =
      composerMode === 'slide' && !/\b(slide|slides|carousel|flyer|thumbnail|storyboard|deck)\b/i.test(t)
        ? `Create a social media slide carousel: ${t}`
        : composerMode === 'audio' && !/\b(audio|voice|music|bgm|sound|silence|pause|loudness|mute)\b/i.test(t)
          ? `Audio edit: ${t}`
          : composerMode === 'video' && !/\b(video|clip|cut|trim|edit|title|caption|transition|zoom)\b/i.test(t)
            ? `Video edit: ${t}`
            : t;
    await sendAiPrompt(outgoing);
  };

  const handleFollowUp = (prefill: string) => {
    setInput(prefill);
    setAiSubTab('chat');
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const handleApplyPastedSkill = () => {
    const clean = pasteSkillDraft.trim();
    if (!clean) return;
    const heading = clean.match(/^#\s+(.+)$/m)?.[1]?.trim();
    const slug = (heading || `pasted-skill-${skills.length + 1}`)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);
    addSkill(`${slug || 'custom-skill'}.md`, clean);
    setPasteSkillDraft('');
    setPasteSkillOpen(false);
    notify('Added pasted skill locally');
  };

  const fxKeys = Object.keys(fxVault);
  const animKeys = Object.keys(animVault);
  const transKeys = Object.keys(transVault);
  const totalLibraryCount = fxKeys.length + animKeys.length + transKeys.length;
  const enabledSkillCount = skills.filter((s) => s.enabled).length;

  const innerContent = (
    <div
      className={
        chatFullScreen
          ? 'flex-1 min-h-0 flex flex-col w-full max-w-2xl mx-auto px-3 sm:px-6 pt-3 pb-3'
          : 'h-full flex flex-col min-h-0'
      }
    >
      {/* Clean Borderless Header with Chat | Skills.md | Provider Switcher */}
      <div className="flex items-center justify-between pb-2 border-b border-zinc-200/70 dark:border-zinc-800/70 shrink-0 gap-2">
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => {
              setShowFxDrawer(false);
              setAiSubTab('chat');
            }}
            className={`pb-1 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              !showFxDrawer && aiSubTab === 'chat'
                ? 'border-blue-600 text-zinc-900 dark:text-zinc-100'
                : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <span className="sm:hidden">Chat</span>
            <span className="hidden sm:inline">AI Chat</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowFxDrawer(false);
              setAiSubTab('skills');
            }}
            aria-label={`Skills.md system prompts (${enabledSkillCount} enabled)`}
            data-help-title="Skills.md System Prompts"
            data-help-desc="Write or toggle custom markdown rules and system prompts that guide every AI edit."
            className={`pb-1 inline-flex items-center gap-1 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              !showFxDrawer && aiSubTab === 'skills'
                ? 'border-blue-600 text-zinc-900 dark:text-zinc-100'
                : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Skills.md</span>
            <span className="text-[10px] font-mono-tabular text-zinc-500 dark:text-zinc-400">({enabledSkillCount})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowFxDrawer(false);
              setAiSubTab('provider');
            }}
            aria-label="AI provider and model settings"
            data-help-title="AI Provider & Model Settings"
            data-help-desc="Configure any OpenAI-compatible API key, base URL, and pick from available models."
            className={`pb-1 inline-flex items-center gap-1 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              !showFxDrawer && aiSubTab === 'provider'
                ? 'border-blue-600 text-zinc-900 dark:text-zinc-100'
                : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5 shrink-0" />
            <span>Provider</span>
            {byok.provider === 'openai' && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
            )}
          </button>

          {showFxDrawer && (
            <button
              type="button"
              onClick={() => setShowFxDrawer(false)}
              className="pb-1 text-xs text-blue-600 dark:text-blue-400 font-medium whitespace-nowrap shrink-0"
            >
              Back
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              newChat();
              setShowFxDrawer(false);
              setAiSubTab('chat');
            }}
            title="New chat"
            aria-label="Start a new chat"
            className="min-h-[32px] px-2 sm:px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Chat</span>
          </button>
          <button
            type="button"
            data-guide-bypass={chatFullScreen ? 'true' : undefined}
            onClick={() => setChatFullScreen(!chatFullScreen)}
            title={chatFullScreen ? 'Exit Full Screen' : 'Full Screen Chat'}
            aria-label={chatFullScreen ? 'Exit full screen chat' : 'Full screen chat'}
            data-help-title={chatFullScreen ? 'Exit Full Screen Chat' : 'Full Screen Chat'}
            data-help-desc="Expands AI chat & Skills.md across your screen."
            className={`min-h-[32px] px-2 sm:px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              chatFullScreen
                ? 'bg-zinc-900 dark:bg-zinc-800 text-white hover:bg-zinc-800 dark:hover:bg-zinc-700'
                : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900'
            }`}
          >
            {chatFullScreen ? (
              <>
                <X className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Exit Full Screen</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Full Screen</span>
              </>
            )}
          </button>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="AI tools and effects"
              aria-expanded={menuOpen}
              className="w-8 h-8 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 flex items-center justify-center transition-colors"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-1.5 w-52 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-lg z-40 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setShowFxDrawer(false);
                    setAiSubTab('provider');
                  }}
                  className="w-full px-3 py-2 flex items-center justify-between text-left text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
                >
                  <span className="inline-flex items-center gap-2">
                    <KeyRound className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                    <span>Provider & API Key</span>
                  </span>
                  <span className="hidden sm:inline text-[10px] text-zinc-500 dark:text-zinc-400">
                    {byok.provider === 'openai' ? 'Custom' : 'Built-in'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setShowFxDrawer((s) => !s);
                  }}
                  className="w-full px-3 py-2 flex items-center justify-between text-left text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
                >
                  <span className="inline-flex items-center gap-2">
                    <Code className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                    <span>Saved Library</span>
                  </span>
                  <span className="font-mono-tabular text-[11px] text-zinc-500 dark:text-zinc-400">{totalLibraryCount}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    copyBriefText();
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
                >
                  <Copy className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                  <span>Copy Timeline Brief</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setActiveModal('pasteAi');
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
                >
                  <ClipboardPaste className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                  <span>Paste AI JSON</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    setMenuOpen(false);
                    const ok = await copyRawText(FULL_SKILL);
                    if (ok) notify('Copied base AI Skill spec');
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
                >
                  <FileCode className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                  <span>Copy Base Skill Spec</span>
                </button>

                {chatLog.length > 0 && (
                  <>
                    <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        clearChat();
                      }}
                      className="w-full px-3 py-2 flex items-center gap-2 text-left text-red-600 dark:text-red-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear Chat</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Saved Custom Library Drawer (Effects | Animations | Transitions) */}
      {showFxDrawer ? (
        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll py-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 text-xs">
              {(
                [
                  { id: 'fx', label: `Effects (${fxKeys.length})` },
                  { id: 'anims', label: `Animations (${animKeys.length})` },
                  { id: 'trans', label: `Transitions (${transKeys.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLibraryTab(tab.id)}
                  className={`pb-1 font-semibold border-b-2 transition-colors whitespace-nowrap ${
                    libraryTab === tab.id
                      ? 'border-blue-600 text-zinc-900 dark:text-zinc-100'
                      : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {libraryTab === 'fx' && (
              <button
                type="button"
                onClick={resetDisabledCustomFx}
                className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>

          {libraryTab === 'fx' && (
            <>
              <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                {fxKeys.map((k) => (
                  <div key={k} className="flex items-center justify-between py-2.5 gap-2">
                    <span className="text-xs font-mono-tabular text-zinc-800 dark:text-zinc-200 truncate">{k}</span>
                    <div className="flex items-center gap-2.5 shrink-0">
                      {project.tracks.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const targetId = selectedTrackId || project.tracks[0]?.id;
                            const def = fxVault[k];
                            if (!targetId || !def) return;
                            updateProject((d) => {
                              d.customFx[k] = structuredClone(def);
                              const tr = d.tracks.find((x) => x.id === targetId);
                              if (tr) {
                                tr.fx = [...(tr.fx || []).filter((f) => f.id !== k), { id: k, params: structuredClone(def.params || {}) }];
                              }
                            });
                            notify(`Applied "${k}" to clip`);
                          }}
                          className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap"
                        >
                          Apply
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCustomFxId(k);
                          setActiveModal('customFx');
                        }}
                        className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCustomFx(k)}
                        aria-label={`Delete ${k}`}
                        className="p-1 text-zinc-500 dark:text-zinc-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setEditingCustomFxId(null);
                  setActiveModal('customFx');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Write New Sandboxed Effect</span>
              </button>
            </>
          )}

          {libraryTab === 'anims' && (
            <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
              {animKeys.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4">Ask the AI to create a custom animation to save it here.</p>
              ) : (
                animKeys.map((k) => {
                  const def = animVault[k];
                  return (
                    <div key={k} className="flex items-center justify-between py-2.5 gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {def.name || k}
                        </div>
                        <div className="text-[11px] text-zinc-500 truncate">
                          {def.description || `${def.ease}, ${def.keyframes?.length ? `${def.keyframes.length} keyframes` : '2-point curve'}`}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {project.tracks.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const targetId = selectedTrackId || project.tracks[0]?.id;
                              if (!targetId) return;
                              updateProject((d) => {
                                d.customAnims = d.customAnims || {};
                                d.customAnims[k] = structuredClone(def);
                                const tr = d.tracks.find((x) => x.id === targetId);
                                if (tr) {
                                  tr.anim = {
                                    ease: def.ease,
                                    from: structuredClone(def.from),
                                    to: structuredClone(def.to),
                                    customId: k,
                                    ...(def.keyframes ? { keyframes: structuredClone(def.keyframes) } : {}),
                                    ...(def.pulse ? { pulse: structuredClone(def.pulse) } : {}),
                                  };
                                }
                              });
                              notify(`Applied animation "${def.name || k}"`);
                            }}
                            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                          >
                            Apply to Clip
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteCustomAnim(k)}
                          aria-label={`Delete animation ${k}`}
                          className="p-1 text-zinc-500 dark:text-zinc-400 hover:text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {libraryTab === 'trans' && (
            <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
              {transKeys.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4">Ask the AI to create a custom transition to save it here.</p>
              ) : (
                transKeys.map((k) => {
                  const def = transVault[k];
                  return (
                    <div key={k} className="flex items-center justify-between py-2.5 gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {def.name || k}
                        </div>
                        <div className="text-[11px] text-zinc-500 font-mono-tabular truncate">
                          {def.clipShape}, {def.sec}s, {def.ease}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {project.tracks.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const targetId =
                                selectedTrackId && selectedTrackId !== project.tracks[0]?.id
                                  ? selectedTrackId
                                  : project.tracks[1]?.id;
                              if (!targetId) return;
                              updateProject((d) => {
                                d.customTransitions = d.customTransitions || {};
                                d.customTransitions[k] = structuredClone(def);
                                const tr = d.tracks.find((x) => x.id === targetId);
                                if (tr) {
                                  tr.transition = { type: 'custom', sec: def.sec, customId: k };
                                }
                              });
                              notify(`Applied transition "${def.name || k}"`);
                            }}
                            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                          >
                            Apply to Cut
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteCustomTrans(k)}
                          aria-label={`Delete transition ${k}`}
                          className="p-1 text-zinc-500 dark:text-zinc-400 hover:text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      ) : aiSubTab === 'skills' ? (
        /* Clean, Unboxed Skills.md System Prompt Editor (Client-Side Only) */
        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll py-3 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Active markdown skills are injected into the AI system prompt. Mute{' '}
              <span className="font-mono-tabular text-zinc-700 dark:text-zinc-300">cinetic-references.md</span> if using a small-context provider.
            </p>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={resetDefaultSkills}
                className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 whitespace-nowrap"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setPasteSkillOpen((o) => !o)}
                className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white whitespace-nowrap"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Paste Skill</span>
              </button>
              <button
                type="button"
                onClick={() => addSkill(`skill-${skills.length + 1}.md`, '# Custom Skill\n- ')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Skill</span>
              </button>
            </div>
          </div>

          {pasteSkillOpen && (
            <div className="py-2.5 border-y border-zinc-200/70 dark:border-zinc-800/70 space-y-2">
              <textarea
                rows={4}
                value={pasteSkillDraft}
                onChange={(e) => setPasteSkillDraft(e.target.value)}
                placeholder="Paste any SKILL.md markdown instructions here (saved locally in browser)…"
                aria-label="Paste markdown skill"
                className="w-full rounded-xl bg-zinc-100/80 dark:bg-zinc-900/70 px-3 py-2 font-mono-tabular text-[11px] leading-relaxed text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 resize-y focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPasteSkillOpen(false);
                    setPasteSkillDraft('');
                  }}
                  className="px-2.5 py-1 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!pasteSkillDraft.trim()}
                  onClick={handleApplyPastedSkill}
                  className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-semibold"
                >
                  Save Skill Locally
                </button>
              </div>
            </div>
          )}

          <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {skills.map((sk) => {
              const lineCount = sk.content ? sk.content.split('\n').length : 0;
              const sizeKb = (sk.content.length / 1024).toFixed(1);
              const isExpanded = Boolean(expandedSkillIds[sk.id]);
              return (
                <div key={sk.id} className="py-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={sk.name}
                      onChange={(e) => updateSkill(sk.id, { name: e.target.value })}
                      aria-label="Skill filename"
                      className="min-w-0 flex-1 bg-transparent font-mono-tabular text-xs font-semibold text-zinc-900 dark:text-zinc-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] font-mono-tabular text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                        {lineCount} lines, {sizeKb} KB
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSkillIds((prev) => ({ ...prev, [sk.id]: !prev[sk.id] }))
                        }
                        className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 whitespace-nowrap"
                      >
                        {isExpanded ? 'Collapse' : 'Expand'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSkill(sk.id)}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors ${
                          sk.enabled
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-500'
                        }`}
                      >
                        {sk.enabled ? 'Active' : 'Muted'}
                      </button>
                      {skills.length > 1 && (
                        <button
                          type="button"
                          onClick={() => deleteSkill(sk.id)}
                          aria-label={`Delete ${sk.name}`}
                          className="p-1 text-zinc-500 dark:text-zinc-400 hover:text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <textarea
                    rows={isExpanded ? 16 : 4}
                    value={sk.content}
                    onChange={(e) => updateSkill(sk.id, { content: e.target.value })}
                    aria-label={`Instructions for ${sk.name}`}
                    placeholder="# Skill instructions in markdown…"
                    className="w-full rounded-xl bg-zinc-100/80 dark:bg-zinc-900/70 px-3 py-2 font-mono-tabular text-[11px] leading-relaxed text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 resize-y focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  />
                </div>
              );
            })}
          </div>
        </div>
      ) : aiSubTab === 'provider' ? (
        /* Clean, Unboxed OpenAI-Compatible Provider Settings & Model Listing */
        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll py-3 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setByok({ ...byok, provider: 'gemini' })}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  byok.provider === 'gemini'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                Built-in AI
              </button>
              <button
                type="button"
                onClick={() =>
                  setByok({
                    ...byok,
                    provider: 'openai',
                    baseUrl: byok.baseUrl || TOKENHARBOR_BASE_URL,
                    model: byok.model || DEFAULT_AI_MODEL,
                  })
                }
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  byok.provider === 'openai'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                OpenAI-Compatible
              </button>
            </div>

            <button
              type="button"
              onClick={() => setAiSubTab('chat')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              Done
            </button>
          </div>

          {byok.provider === 'gemini' ? (
            <div className="py-2 space-y-2.5 text-xs text-zinc-600 dark:text-zinc-400">
              <p>
                Using the built-in studio AI engine with zero setup required. Switch to{' '}
                <strong className="font-medium text-zinc-800 dark:text-zinc-200">OpenAI-Compatible</strong> to connect OpenAI, Groq, OpenRouter, DeepSeek, Ollama, or any custom endpoint.
              </p>
              <button
                type="button"
                onClick={() =>
                  setByok({
                    ...byok,
                    provider: 'openai',
                    baseUrl: byok.baseUrl || TOKENHARBOR_BASE_URL,
                    model: byok.model || DEFAULT_AI_MODEL,
                  })
                }
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Configure custom API key & models →
              </button>
            </div>
          ) : (
            <div className="space-y-3.5">
              {/* Quick Provider Presets */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Presets</div>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {PROVIDER_PRESETS.map(([label, url]) => {
                    const active = normBaseUrl(byok.baseUrl) === normBaseUrl(url);
                    const suggested = PRESET_SUGGESTED_MODELS[normBaseUrl(url)] || [];
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() =>
                          setByok({
                            ...byok,
                            provider: 'openai',
                            baseUrl: url,
                            model: suggested.length && !suggested.includes(byok.model) ? suggested[0] : byok.model,
                          })
                        }
                        className={`h-7 px-2.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? 'bg-blue-600 text-white'
                            : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Base URL */}
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Base URL</span>
                <input
                  type="url"
                  value={byok.baseUrl}
                  onChange={(e) => setByok({ ...byok, provider: 'openai', baseUrl: e.target.value })}
                  placeholder={TOKENHARBOR_BASE_URL}
                  aria-label="OpenAI-compatible base URL"
                  className="w-full h-9 rounded-xl bg-zinc-100/90 dark:bg-zinc-900 px-3 font-mono-tabular text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                />
              </label>

              {/* API Key */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label htmlFor="provider-api-key" className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    API Key
                  </label>
                  {byok.apiKey && (
                    <button
                      type="button"
                      onClick={() => setByok({ ...byok, apiKey: '' })}
                      className="text-[10px] text-zinc-500 dark:text-zinc-400 hover:text-red-500"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1.5 rounded-xl bg-zinc-100/90 dark:bg-zinc-900 px-3 focus-within:ring-1 focus-within:ring-blue-500/70">
                  <input
                    id="provider-api-key"
                    type={showApiKey ? 'text' : 'password'}
                    value={byok.apiKey}
                    onChange={(e) => setByok({ ...byok, provider: 'openai', apiKey: e.target.value })}
                    placeholder="sk-… (optional for local Ollama)"
                    autoComplete="off"
                    className="flex-1 h-9 bg-transparent font-mono-tabular text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey((v) => !v)}
                    aria-label={showApiKey ? 'Hide API key' : 'Show API key'}
                    className="p-1 text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                  >
                    {showApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                {isTokenHarborUrl(byok.baseUrl) && (
                  <p className="text-[11px] leading-snug text-emerald-600 dark:text-emerald-400">
                    Free models are included. Leave the key blank to use the shared free allowance, or paste your own Token Harbor key.
                  </p>
                )}
              </div>

              {/* Model Name + Fetch Models Button */}
              <div className="space-y-1.5">
                <label htmlFor="provider-model-input" className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Model
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="provider-model-input"
                    type="text"
                    value={byok.model}
                    onChange={(e) => setByok({ ...byok, provider: 'openai', model: e.target.value })}
                    placeholder={DEFAULT_AI_MODEL}
                    className="flex-1 min-w-0 h-9 rounded-xl bg-zinc-100/90 dark:bg-zinc-900 px-3 font-mono-tabular text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  />
                  <button
                    type="button"
                    disabled={modelsLoading || !byok.baseUrl.trim()}
                    onClick={() => fetchModels()}
                    className="h-9 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${modelsLoading ? 'animate-spin' : ''}`} />
                    <span>{modelsLoading ? 'Fetching…' : 'Fetch Models'}</span>
                  </button>
                </div>
                {modelsError && (
                  <p className="text-[11px] leading-snug text-red-600 dark:text-red-400">{modelsError}</p>
                )}
              </div>

              {/* Quick Suggested Models when /models wasn't fetched or returned 402/auth error */}
              {availableModels.length === 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Quick Model Picks
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {(
                      PRESET_SUGGESTED_MODELS[normBaseUrl(byok.baseUrl)] || [
                        DEFAULT_AI_MODEL,
                        'gpt-4o-mini',
                        'deepseek-chat',
                        'llama-3.3-70b-versatile',
                      ]
                    ).map((m) => {
                      const selected = byok.model === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            setByok({ ...byok, provider: 'openai', model: m });
                            notify(`Model set to ${m}`);
                          }}
                          className={`h-7 px-2.5 rounded-lg font-mono-tabular text-[11px] whitespace-nowrap shrink-0 transition-colors ${
                            selected
                              ? 'bg-blue-600 text-white'
                              : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-800'
                          }`}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Listed Models Picker */}
              {availableModels.length > 0 && (
                <div className="pt-1 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                      Available Models ({availableModels.length})
                    </span>
                  </div>
                  {availableModels.length > 6 && (
                    <div className="flex items-center gap-1.5 rounded-lg bg-zinc-100/80 dark:bg-zinc-900/80 px-2.5">
                      <Search className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 shrink-0" />
                      <input
                        type="text"
                        value={modelFilter}
                        onChange={(e) => setModelFilter(e.target.value)}
                        placeholder="Filter models…"
                        aria-label="Filter models"
                        className="flex-1 h-8 bg-transparent text-xs text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      />
                    </div>
                  )}
                  <div className="max-h-52 overflow-y-auto studio-scroll divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                    {availableModels
                      .filter((m) => !modelFilter.trim() || m.toLowerCase().includes(modelFilter.trim().toLowerCase()))
                      .map((m) => {
                        const selected = byok.model === m;
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => {
                              setByok({ ...byok, provider: 'openai', model: m });
                              notify(`Model set to ${m}`);
                            }}
                            className={`w-full py-2 px-1 flex items-center justify-between gap-2 text-left font-mono-tabular text-[11px] transition-colors ${
                              selected
                                ? 'text-blue-600 dark:text-blue-400 font-semibold'
                                : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white'
                            }`}
                          >
                            <span className="truncate">{m}</span>
                            {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Auto-Scan Context & Active Provider Summary Line */}
          {(project.tracks.length > 0 || byok.provider === 'openai') && (
            <div className="pt-2 pb-1 hidden sm:flex items-center justify-between gap-4 overflow-x-auto no-scrollbar text-[11px] text-zinc-500 dark:text-zinc-400 shrink-0 max-w-2xl w-full mx-auto">
              {project.tracks.length > 0 ? (
                <span className="whitespace-nowrap">
                  Text fits at{' '}
                  <strong className="font-medium text-zinc-700 dark:text-zinc-300">
                    {layoutReport.cleanSpots.join(', ')}
                  </strong>
                  {layoutReport.whiteSpaceZones.length > 0 && (
                    <>
                      {' — '}open space{' '}
                      <strong className="font-medium text-zinc-700 dark:text-zinc-300">
                        {layoutReport.whiteSpaceZones.slice(0, 2).join(', ')}
                      </strong>
                    </>
                  )}
                </span>
              ) : (
                <span />
              )}
              {byok.provider === 'openai' && (
                <button
                  type="button"
                  onClick={() => setAiSubTab('provider')}
                  className="text-[11px] font-mono-tabular text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {byok.model || 'Custom Provider'}
                </button>
              )}
            </div>
          )}

          {chatThreads.length > 0 && (
            <div
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1.5 shrink-0 max-w-2xl w-full mx-auto"
              aria-label="Chat sessions"
            >
              {chatThreads.map((t) => {
                const active = t.id === activeThreadId;
                return (
                  <span
                    key={t.id}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300 font-semibold'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectThread(t.id)}
                      className="max-w-[160px] truncate cursor-pointer"
                      title={t.title}
                    >
                      {t.title || 'Chat'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteThread(t.id)}
                      aria-label={`Delete chat ${t.title}`}
                      className="text-zinc-500 dark:text-zinc-400 hover:text-red-500 shrink-0 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                );
              })}
            </div>
          )}

          {/* Open Conversational Feed — Centered Desktop Measure */}
          <div ref={feedRef} className="flex-1 min-h-0 overflow-y-auto studio-scroll py-3 px-0.5">
            <div className="max-w-2xl mx-auto w-full space-y-4 min-h-full flex flex-col">
            {chatLog.length === 0 ? (
              <div className="flex-1 flex flex-col justify-center mx-auto w-full max-w-md px-1 py-6">
                <h3 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                  Ask anything, draft slides, or edit your video
                </h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Questions get fast direct answers without touching your timeline. Ask for an edit or carousel when you want Videen to build it.
                </p>

                <div className="mt-5 divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendAiPrompt(prompt)}
                      className="w-full py-2.5 flex items-center justify-between gap-3 text-left text-[13px] text-zinc-700 dark:text-zinc-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors group cursor-pointer"
                    >
                      <span>{prompt}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-zinc-400 group-hover:text-blue-500 shrink-0 transition-colors" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              chatLog.map((m, idx) => {
                if (m.kind === 'me') {
                  const isCopied = copiedMsgId === m.id;
                  return (
                    <div key={m.id} className="flex flex-col items-end gap-1">
                      <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-blue-600 text-white px-3.5 py-2 text-[13px] leading-relaxed space-y-1">
                        {m.refs && m.refs.length > 0 && (
                          <div className="flex flex-wrap gap-1 text-[10px] text-blue-100/95">
                            {m.refs.map((r) => (
                              <span key={r.id} className="px-1.5 py-0.5 rounded bg-white/15 font-medium">
                                {r.label}
                              </span>
                            ))}
                          </div>
                        )}
                        <div>{m.text}</div>
                      </div>
                      <div className="flex items-center gap-3 px-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                        <button
                          type="button"
                          onClick={() => void copyPromptText(m.id, m.text)}
                          className="inline-flex items-center gap-1 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
                        >
                          {isCopied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                          <span>{isCopied ? 'Copied' : 'Copy'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={aiBusy}
                          onClick={() => void sendAiPrompt(m.text, null, { refs: m.refs || [] })}
                          className="inline-flex items-center gap-1 hover:text-blue-600 dark:hover:text-blue-400 disabled:opacity-40 transition-colors"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Retry</span>
                        </button>
                        {m.hasCheckpoint && (
                          <button
                            type="button"
                            disabled={aiBusy}
                            onClick={() => void restoreToEntry(m.id)}
                            title="Put your video back exactly as it was before this message. Later steps stay listed, so you can restore forward too."
                            className="inline-flex items-center gap-1 hover:text-blue-600 dark:hover:text-blue-400 disabled:opacity-40 transition-colors"
                          >
                            <span aria-hidden="true">↩</span>
                            <span>Restore to before this</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                }

                if (m.kind === 'ai') {
                  let prevMe: (typeof chatLog)[number] | undefined;
                  for (let k = idx - 1; k >= 0; k--) {
                    if (chatLog[k].kind === 'me') {
                      prevMe = chatLog[k];
                      break;
                    }
                  }
                  const retryText = m.retryPrompt || prevMe?.text || '';
                  const retryRefs = m.retryRefs ?? prevMe?.refs ?? [];
                  const errCopyId = `${m.id}_prompt`;
                  const isPromptCopied = copiedMsgId === errCopyId;

                  if (m.status === 'working') {
                    const liveText = aiBusy && aiStreamingText && !aiStreamingText.trimStart().startsWith('{')
                      ? aiStreamingText
                      : '';
                    return (
                      <div key={m.id} className="space-y-1.5 text-[13px] leading-relaxed text-zinc-600 dark:text-zinc-300">
                        {liveText ? (
                          <p className="whitespace-pre-wrap text-zinc-800 dark:text-zinc-100">{liveText}</p>
                        ) : (
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">{aiThinkingStep || 'Replying…'}</p>
                        )}
                      </div>
                    );
                  }

                  if (m.slideBrief) {
                    return (
                      <div key={m.id}>
                        <ChatSlideBriefCard
                          busy={aiBusy}
                          onDismiss={() => dismissChatEntry(m.id)}
                          onGenerate={(prompt, seedDeck) => {
                            setSlideDeck(seedDeck);
                            dismissChatEntry(m.id);
                            void sendAiPrompt(prompt, null);
                          }}
                        />
                      </div>
                    );
                  }

                  return (
                    <div key={m.id} className="space-y-2.5 text-[13px] leading-relaxed">
                      {m.text && (
                        <p className={`whitespace-pre-wrap ${m.err ? 'text-red-600 dark:text-red-400' : 'text-zinc-800 dark:text-zinc-100'}`}>
                          {m.text}
                        </p>
                      )}
                      {m.slideDeck && (
                        <ChatSlideCard
                          deck={m.slideDeck}
                          busy={aiBusy}
                          onChangeDeck={(next) => updateChatSlideDeck(m.id, next)}
                          onEditOnTimeline={(deck) => {
                            setChatFullScreen(false);
                            loadSlidesAsEditableTracks(deck);
                          }}
                          onOpenFullStudio={() => {
                            if (m.slideDeck) setSlideDeck(m.slideDeck);
                            setChatFullScreen(false);
                            openEditorPanel('slides');
                          }}
                          onAskRevision={(revPrompt) => void sendAiPrompt(revPrompt)}
                        />
                      )}
                      {(m.question || (m.choices && m.choices.length > 0) || (m.actions && m.actions.length > 0)) && (
                        <div className="space-y-2 pt-0.5">
                          {m.question && m.question !== m.text && (
                            <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">{m.question}</p>
                          )}
                          <div className="flex flex-wrap gap-1.5">
                            {(m.actions || [])
                              .filter((a) => !(m.slideDeck && a.kind === 'open_slides'))
                              .map((action, aIdx) => (
                                <button
                                  key={`${m.id}_act_${aIdx}`}
                                  type="button"
                                  disabled={action.kind === 'apply_prompt' && aiBusy}
                                  onClick={() => {
                                    if (action.kind === 'open_slides') {
                                      openSlideBriefInChat();
                                    } else if (action.kind === 'open_export') {
                                      setChatFullScreen(false);
                                      openEditorPanel('export');
                                    } else if (action.kind === 'open_captions') {
                                      setChatFullScreen(false);
                                      openEditorPanel('text');
                                    } else if (action.kind === 'open_audio') {
                                      setChatFullScreen(false);
                                      openEditorPanel('audio');
                                    } else if (action.kind === 'apply_prompt' && action.prompt) {
                                      void sendAiPrompt(action.prompt);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 text-zinc-800 dark:text-zinc-100 text-xs font-medium cursor-pointer transition-colors"
                                >
                                  <span>{action.label}</span>
                                </button>
                              ))}
                            {(m.choices || []).map((choice, cIdx) => (
                              <button
                                key={`${m.id}_ch_${cIdx}`}
                                type="button"
                                disabled={aiBusy}
                                onClick={() => void sendAiPrompt(choice)}
                                className="inline-flex items-center min-h-[36px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 disabled:opacity-40 text-zinc-700 dark:text-zinc-200 text-xs font-medium cursor-pointer transition-colors"
                              >
                                {choice}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {(m.err || m.status === 'clipboard') && (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs pt-0.5">
                          {retryText && (
                            <>
                              <button
                                type="button"
                                disabled={aiBusy}
                                onClick={() =>
                                  void sendAiPrompt(retryText, null, {
                                    refs: retryRefs,
                                    replaceErrorId: m.id,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-semibold transition-colors"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Retry</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void copyPromptText(errCopyId, retryText)}
                                className="inline-flex items-center gap-1 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white font-medium"
                              >
                                {isPromptCopied ? (
                                  <Check className="w-3 h-3 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                <span>{isPromptCopied ? 'Copied prompt' : 'Copy prompt'}</span>
                              </button>
                            </>
                          )}
                          {m.status === 'clipboard' && (
                            <>
                              <button
                                type="button"
                                onClick={() => copyBriefText(retryText || undefined)}
                                className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                              >
                                Copy brief for external AI
                              </button>
                              <button
                                type="button"
                                onClick={() => setActiveModal('pasteAi')}
                                className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                              >
                                Paste JSON reply
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                }

                if (m.kind === 'req') {
                  return (
                    <div key={m.id} className="space-y-1.5 text-[13px]">
                      <p className="text-zinc-600 dark:text-zinc-400">{m.text}</p>
                      {m.state !== 'done' && (
                        <div className="flex items-center gap-4 text-xs">
                          <button
                            type="button"
                            onClick={() => copyBriefText(m.text)}
                            className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                          >
                            Copy brief
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveModal('pasteAi')}
                            className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                          >
                            Paste reply
                          </button>
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <div key={m.id} className="space-y-1.5">
                    {m.text && (
                      <p className="text-[13px] leading-relaxed text-zinc-800 dark:text-zinc-100">{m.text}</p>
                    )}
                    {m.scratchpad && (m.scratchpad.inspect || m.scratchpad.plan || m.scratchpad.critique) && (
                      <details className="group border-l border-zinc-200 dark:border-zinc-800 pl-2.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                        <summary className="cursor-pointer select-none inline-flex items-center gap-1 hover:text-zinc-800 dark:hover:text-zinc-200">
                          <ChevronDown className="w-3 h-3 transition-transform group-open:rotate-180" />
                          <span>Director scratchpad</span>
                        </summary>
                        <div className="mt-1.5 space-y-1 leading-relaxed">
                          {m.scratchpad.inspect && (
                            <p>
                              <strong className="font-medium text-zinc-700 dark:text-zinc-300">Inspect:</strong>{' '}
                              {m.scratchpad.inspect}
                            </p>
                          )}
                          {m.scratchpad.plan && (
                            <p>
                              <strong className="font-medium text-zinc-700 dark:text-zinc-300">Plan:</strong>{' '}
                              {m.scratchpad.plan}
                            </p>
                          )}
                          {m.scratchpad.critique && (
                            <p>
                              <strong className="font-medium text-zinc-700 dark:text-zinc-300">Self-check:</strong>{' '}
                              {m.scratchpad.critique}
                            </p>
                          )}
                        </div>
                      </details>
                    )}
                    <ChatClipPlayer
                      entry={m}
                      expanded={chatFullScreen}
                      onEditClip={() => {
                        setChatFullScreen(false);
                        if (m.focusSpan) jumpToClipEdit(m.focusSpan);
                      }}
                      onRenderVideo={() => renderEntryVideo(m.id)}
                      onFollowUp={handleFollowUp}
                      onSendChoice={(choice) => void sendAiPrompt(choice)}
                      onTweakParam={(key, val) => tweakProposalParam(m.id, key, val)}
                      onCommitProposal={(saveOnly) => commitAiProposal(m.id, saveOnly)}
                      onDismissProposal={() => dismissAiProposal(m.id)}
                      onUndo={undo}
                    />
                    {idx === chatLog.length - 1 && m.status === 'done' && !aiBusy && (
                      <div className="flex flex-wrap gap-1.5 pt-1" aria-label="Suggested next steps">
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400 self-center">Next:</span>
                        {NEXT_STEPS.map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => void sendAiPrompt(s)}
                            className="px-2.5 py-1 rounded-full border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-700 dark:text-zinc-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
            </div>
          </div>

          {/* Quick Target Picker (Stackable Clips & Cuts) when + Ref tapped */}
          {showRefPicker && project.tracks.length > 0 && (
            <div className="pb-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar text-[11px] shrink-0">
              {project.tracks.map((tr, i) => {
                const pinnedClip = aiRefs.some((r) => r.trackId === tr.id && (r.kind === 'clip' || r.kind === 'image'));
                const pinnedCut = aiRefs.some((r) => r.trackId === tr.id && r.kind === 'transition');
                return (
                  <React.Fragment key={tr.id}>
                    {i > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          toggleAiRef({
                            kind: 'transition',
                            trackId: tr.id,
                            clipIndex: i,
                            label: `@Cut ${i}→${i + 1}`,
                            detail: tr.transition?.type || 'cut',
                          })
                        }
                        className={`h-6 px-2 rounded-md whitespace-nowrap shrink-0 transition-colors ${
                          pinnedCut
                            ? 'bg-amber-400 text-zinc-950 font-semibold'
                            : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                        }`}
                      >
                        Cut {i}→{i + 1}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        toggleAiRef({
                          kind: tr.type === 'image' ? 'image' : 'clip',
                          trackId: tr.id,
                          clipIndex: i,
                          label: `@${tr.type === 'image' ? 'Image' : 'Clip'} ${i + 1}`,
                          detail: tr.label,
                        })
                      }
                      className={`h-6 px-2 rounded-md whitespace-nowrap shrink-0 transition-colors ${
                        pinnedClip
                          ? 'bg-blue-600 text-white font-semibold'
                          : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200'
                      }`}
                    >
                      {tr.type === 'image' ? 'Image' : 'Clip'} {i + 1}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          )}

          {/* Stacked Pinned AI References Bar */}
          {aiRefs.length > 0 && (
            <div className="pb-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar text-[11px] shrink-0">
              {aiRefs.map((ref) => (
                <span
                  key={ref.id}
                  className="inline-flex items-center gap-1 h-6 pl-2 pr-1 rounded-md bg-blue-600/15 text-blue-600 dark:text-blue-400 font-medium whitespace-nowrap shrink-0"
                >
                  <span>{ref.label}</span>
                  <button
                    type="button"
                    onClick={() => removeAiRef(ref.id)}
                    aria-label={`Remove ${ref.label}`}
                    className="w-4 h-4 rounded hover:bg-blue-600/20 flex items-center justify-center"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              <button
                type="button"
                onClick={clearAiRefs}
                className="text-[10px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 shrink-0"
              >
                Clear
              </button>
            </div>
          )}

          {/* Full-Screen Undo / Redo Strip above composer (never inside top header tabs) */}
          {chatFullScreen && (undoCount > 0 || redoCount > 0) && (
            <div className="flex items-center justify-end gap-1.5 pt-1 pb-0.5 shrink-0">
              <button
                type="button"
                disabled={!undoCount}
                onClick={undo}
                aria-label="Undo last edit"
                className="min-h-[32px] px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200/80 dark:hover:bg-zinc-800 disabled:opacity-35 inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Undo</span>
              </button>
              <button
                type="button"
                disabled={!redoCount}
                onClick={redo}
                aria-label="Redo edit"
                className="min-h-[32px] px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200/80 dark:hover:bg-zinc-800 disabled:opacity-35 inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors"
              >
                <Redo2 className="w-3.5 h-3.5" />
                <span>Redo</span>
              </button>
            </div>
          )}

          {/* Sleek Flat Composer — Centered Desktop Measure */}
          <div className="pt-1.5 pb-2 shrink-0 space-y-1.5 max-w-2xl w-full mx-auto">
            {aiBusy && chatLog[chatLog.length - 1]?.kind === 'res' && (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 px-3 py-2 flex items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                <span className="font-medium">{aiThinkingStep || 'Planning your edit…'}</span>
                {aiStreamingText && (
                  <details className="text-right">
                    <summary className="text-[11px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer">
                      Details
                    </summary>
                    <pre className="text-left text-[10px] leading-relaxed text-zinc-500 dark:text-zinc-400 max-h-24 overflow-y-auto studio-scroll whitespace-pre-wrap break-words bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-2 mt-1.5">
                      {aiStreamingText.slice(-1500)}
                    </pre>
                  </details>
                )}
              </div>
            )}
            {attachBusy && (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 px-1">
                Adding to the project and telling the AI…
              </p>
            )}
            {composerMode !== 'auto' && (
              <div className="flex items-center gap-1.5 px-1">
                <span className="inline-flex items-center gap-1.5 h-6 pl-2 pr-1 rounded-md bg-blue-600/12 text-blue-700 dark:text-blue-300 text-[11px] font-medium">
                  <span>
                    {composerMode === 'slide'
                      ? 'Social slide mode'
                      : composerMode === 'video'
                        ? 'Video edit mode'
                        : 'Audio edit mode'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setComposerMode('auto')}
                    aria-label="Clear mode"
                    className="w-4 h-4 rounded hover:bg-blue-600/20 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              </div>
            )}
            <div className="flex items-end gap-1.5 rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-blue-600/40 transition-shadow">
              <div className="relative" ref={plusMenuRef}>
                <button
                  type="button"
                  disabled={aiBusy || attachBusy}
                  onClick={() => setPlusMenuOpen((v) => !v)}
                  aria-haspopup="menu"
                  aria-expanded={plusMenuOpen}
                  aria-label="Choose mode or attach file"
                  className={`w-8 h-8 mb-0.5 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    plusMenuOpen
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950'
                      : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                  } disabled:opacity-30`}
                >
                  <Plus className={`w-4 h-4 transition-transform ${plusMenuOpen ? 'rotate-45' : ''}`} />
                </button>
                {plusMenuOpen && (
                  <div
                    role="menu"
                    className="absolute bottom-full mb-2 left-0 w-60 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-lg py-1.5 z-40 text-xs"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setPlusMenuOpen(false);
                        setComposerMode('slide');
                        openSlideBriefInChat();
                      }}
                      className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <LayoutGrid className="w-4 h-4 text-blue-600 shrink-0" />
                      <div>
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100">Social slide / carousel</div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Pick style, ratio & render in chat</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setPlusMenuOpen(false);
                        setComposerMode('video');
                        inputRef.current?.focus();
                      }}
                      className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <Film className="w-4 h-4 text-zinc-600 dark:text-zinc-300 shrink-0" />
                      <div>
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100">Video edit</div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Cut, animate, titles & transitions</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setPlusMenuOpen(false);
                        setComposerMode('audio');
                        inputRef.current?.focus();
                      }}
                      className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <Music className="w-4 h-4 text-zinc-600 dark:text-zinc-300 shrink-0" />
                      <div>
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100">Audio edit</div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Voiceover, music, pauses & levels</div>
                      </div>
                    </button>
                    <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setPlusMenuOpen(false);
                        fileInputRef.current?.click();
                      }}
                      className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <Paperclip className="w-4 h-4 text-zinc-600 dark:text-zinc-300 shrink-0" />
                      <div>
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100">Attach media file</div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Image, audio, or video</div>
                      </div>
                    </button>
                  </div>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,audio/*,video/*"
                className="hidden"
                onChange={(e) => {
                  const files = e.target.files ? Array.from(e.target.files) : [];
                  e.target.value = '';
                  if (files.length) void handleAttach(files);
                }}
              />
              <button
                type="button"
                onClick={() => setShowRefPicker((v) => !v)}
                aria-label="Pin clips or cuts to AI"
                data-help-title="Stack Clip & Transition References"
                data-help-desc="Tap to pin specific clips, images, or transitions so the AI edits only those spots."
                className={`w-8 h-8 mb-0.5 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  showRefPicker || aiRefs.length > 0
                    ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <AtSign className="w-4 h-4" />
              </button>
              <textarea
                ref={inputRef}
                rows={1}
                aria-label="Ask AI to edit a clip or cut"
                name="aiChatPrompt"
                autoComplete="off"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={
                  aiRefs.length
                    ? `Edit ${aiRefs.map((r) => r.label).join(' + ')}…`
                    : composerMode === 'slide'
                      ? 'Describe your carousel or thumbnail…'
                      : composerMode === 'video'
                        ? 'Describe the video edit…'
                        : composerMode === 'audio'
                          ? 'Describe the audio change…'
                          : 'Ask a question, draft slides, or request an edit…'
                }
                className="flex-1 min-h-[36px] max-h-28 py-1.5 bg-transparent text-[13px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 resize-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              />
              {aiBusy ? (
                <button
                  type="button"
                  onClick={stopAiRequest}
                  aria-label="Stop AI request"
                  className="h-8 px-3 mb-0.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-[11px] font-semibold flex items-center justify-center shrink-0"
                >
                  Stop
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!input.trim()}
                  onClick={handleSend}
                  aria-label="Send edit request"
                  className="w-8 h-8 mb-0.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-30 text-white flex items-center justify-center shrink-0 transition-opacity"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Model picker + Review First Mode Toggle */}
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="relative" ref={modelRef}>
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => setModelOpen((o) => !o)}
                  aria-haspopup="listbox"
                  aria-expanded={modelOpen}
                  aria-label="Choose the AI model"
                  data-help-title="Choose the model"
                  data-help-desc="Pick which model edits your video. Your choice is saved for next time."
                  className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white disabled:opacity-40 transition-colors"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span className="truncate max-w-[140px]">
                    {AI_MODELS.find((m) => m.id === byok.model)?.label || byok.model}
                  </span>
                  <ChevronDown className="w-3 h-3 shrink-0" />
                </button>
                {modelOpen && (
                  <div
                    role="listbox"
                    className="absolute bottom-full mb-1.5 left-0 w-60 max-h-64 overflow-y-auto studio-scroll py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-lg z-40 text-xs"
                  >
                    {AI_MODELS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        role="option"
                        aria-selected={m.id === byok.model}
                        onClick={() => {
                          setByok({ ...byok, model: m.id });
                          setModelOpen(false);
                        }}
                        className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800/80 ${
                          m.id === byok.model
                            ? 'text-blue-600 dark:text-blue-400 font-medium'
                            : 'text-zinc-700 dark:text-zinc-200'
                        }`}
                      >
                        <span className="truncate">{m.label}</span>
                        {m.id === byok.model && <span className="text-[10px] shrink-0">✓</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div
                className="inline-flex items-center p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[11px] shrink-0"
                role="group"
                aria-label="Apply mode"
              >
                <button
                  type="button"
                  onClick={() => setReviewBeforeApply(false)}
                  className={`px-2 py-0.5 rounded-md font-medium whitespace-nowrap transition-colors ${
                    !reviewBeforeApply
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm'
                      : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  Auto Apply
                </button>
                <button
                  type="button"
                  onClick={() => setReviewBeforeApply(true)}
                  className={`px-2 py-0.5 rounded-md font-medium whitespace-nowrap transition-colors ${
                    reviewBeforeApply
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  Review First
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );

  if (chatFullScreen) {
    return (
      <div
        className="fixed inset-0 z-[55] bg-white dark:bg-zinc-950 flex flex-col pt-safe pb-safe overscroll-contain"
        role="dialog"
        aria-modal="true"
        aria-label="Full screen AI editor chat"
      >
        {innerContent}
      </div>
    );
  }

  return innerContent;
};
