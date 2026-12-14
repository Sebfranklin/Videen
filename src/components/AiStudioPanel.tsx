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
  KeyRound,
  Maximize2,
  MoreHorizontal,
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

const STARTER_PROMPTS = [
  'Give Clip 1 a warm cinema look and slow zoom',
  'Make the pacing punchier with fast fades',
  'Add karaoke captions placed in a calm white-space spot',
  'Create soft blue glowing snow and apply it',
];

export const AiStudioPanel: React.FC = () => {
  const {
    project,
    fxVault,
    chatLog,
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
    renderEntryVideo,
    clearChat,
    jumpToClipEdit,
    copyBriefText,
    copyRawText,
    setActiveModal,
    setEditingCustomFxId,
    deleteCustomFx,
    resetDisabledCustomFx,
    undo,
    redo,
    undoCount,
    redoCount,
    notify,
  } = useStudio();

  const [input, setInput] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [showFxDrawer, setShowFxDrawer] = useState(false);
  const [showRefPicker, setShowRefPicker] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [modelFilter, setModelFilter] = useState('');
  const [modelOpen, setModelOpen] = useState(false);
  const [attachBusy, setAttachBusy] = useState(false);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const modelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = feedRef.current;
    if (!el || aiSubTab !== 'chat') return;
    el.scrollTop = el.scrollHeight;
  }, [chatLog.length, aiBusy, chatFullScreen, aiSubTab]);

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
    await sendAiPrompt(t);
  };

  const handleFollowUp = (prefill: string) => {
    setInput(prefill);
    setAiSubTab('chat');
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const fxKeys = Object.keys(fxVault);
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
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 overflow-x-auto no-scrollbar">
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
            AI Chat
          </button>

          <button
            type="button"
            onClick={() => {
              setShowFxDrawer(false);
              setAiSubTab('skills');
            }}
            data-help-title="Skills.md System Prompts"
            data-help-desc="Write or toggle custom markdown rules and system prompts that guide every AI edit."
            className={`pb-1 inline-flex items-center gap-1.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              !showFxDrawer && aiSubTab === 'skills'
                ? 'border-blue-600 text-zinc-900 dark:text-zinc-100'
                : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Skills.md</span>
            <span className="text-[10px] font-mono-tabular text-zinc-400">({enabledSkillCount})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowFxDrawer(false);
              setAiSubTab('provider');
            }}
            data-help-title="AI Provider & Model Settings"
            data-help-desc="Configure any OpenAI-compatible API key, base URL, and pick from available models."
            className={`pb-1 inline-flex items-center gap-1.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              !showFxDrawer && aiSubTab === 'provider'
                ? 'border-blue-600 text-zinc-900 dark:text-zinc-100'
                : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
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
              · Back
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {chatFullScreen && (
            <>
              <button
                type="button"
                disabled={!undoCount}
                onClick={undo}
                title="Undo"
                aria-label="Undo last edit"
                className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100 disabled:opacity-40 flex items-center justify-center transition-colors shrink-0"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!redoCount}
                onClick={redo}
                title="Redo"
                aria-label="Redo edit"
                className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100 disabled:opacity-40 flex items-center justify-center transition-colors shrink-0"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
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
                <span>Exit Full Screen</span>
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
              <div className="absolute right-0 mt-1.5 w-52 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl z-40 text-xs">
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
                    <KeyRound className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Provider & API Key</span>
                  </span>
                  <span className="text-[10px] text-zinc-400">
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
                    <Code className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Custom JS Effects</span>
                  </span>
                  <span className="font-mono-tabular text-[11px] text-zinc-400">{fxKeys.length}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    copyBriefText();
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
                >
                  <Copy className="w-3.5 h-3.5 text-zinc-400" />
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
                  <ClipboardPaste className="w-3.5 h-3.5 text-zinc-400" />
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
                  <FileCode className="w-3.5 h-3.5 text-zinc-400" />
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

      {/* Custom FX Vault Drawer */}
      {showFxDrawer ? (
        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll py-3 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Sandboxed Canvas2D shaders available to every clip.
            </p>
            <button
              type="button"
              onClick={resetDisabledCustomFx}
              className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>

          <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {fxKeys.map((k) => (
              <div key={k} className="flex items-center justify-between py-2.5 gap-2">
                <span className="text-xs font-mono-tabular text-zinc-800 dark:text-zinc-200 truncate">{k}</span>
                <div className="flex items-center gap-2 shrink-0">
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
                    className="p-1 text-zinc-400 hover:text-red-500"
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
        </div>
      ) : aiSubTab === 'skills' ? (
        /* Clean, Unboxed Skills.md System Prompt Editor */
        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll py-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Active markdown skills are injected directly into the AI system prompt.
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
                onClick={() => addSkill(`skill-${skills.length + 1}.md`, '# Custom Skill\n- ')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Skill</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {skills.map((sk) => (
              <div key={sk.id} className="py-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={sk.name}
                    onChange={(e) => updateSkill(sk.id, { name: e.target.value })}
                    aria-label="Skill filename"
                    className="min-w-0 flex-1 bg-transparent font-mono-tabular text-xs font-semibold text-zinc-900 dark:text-zinc-100 focus:outline-none focus:text-blue-500"
                  />
                  <div className="flex items-center gap-2 shrink-0">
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
                        className="p-1 text-zinc-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <textarea
                  rows={4}
                  value={sk.content}
                  onChange={(e) => updateSkill(sk.id, { content: e.target.value })}
                  placeholder="# Skill instructions in markdown..."
                  className="w-full rounded-xl bg-zinc-100/80 dark:bg-zinc-900/70 px-3 py-2 font-mono-tabular text-[11px] leading-relaxed text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-400 resize-y focus:outline-none focus:ring-1 focus:ring-blue-500/60"
                />
              </div>
            ))}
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
                  className="w-full h-9 rounded-xl bg-zinc-100/90 dark:bg-zinc-900 px-3 font-mono-tabular text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-1 focus:ring-blue-500/70"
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
                      className="text-[10px] text-zinc-400 hover:text-red-500"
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
                    placeholder="sk-... (optional for local Ollama)"
                    autoComplete="off"
                    className="flex-1 h-9 bg-transparent font-mono-tabular text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey((v) => !v)}
                    aria-label={showApiKey ? 'Hide API key' : 'Show API key'}
                    className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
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
                    className="flex-1 min-w-0 h-9 rounded-xl bg-zinc-100/90 dark:bg-zinc-900 px-3 font-mono-tabular text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-1 focus:ring-blue-500/70"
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
                      <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <input
                        type="text"
                        value={modelFilter}
                        onChange={(e) => setModelFilter(e.target.value)}
                        placeholder="Filter models..."
                        aria-label="Filter models"
                        className="flex-1 h-8 bg-transparent text-xs text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-400 focus:outline-none"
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
            <div className="pt-2 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar text-[11px] text-zinc-500 dark:text-zinc-400 shrink-0">
              {project.tracks.length > 0 ? (
                <span className="whitespace-nowrap">
                  Layout check: text fits at <strong className="font-medium text-zinc-700 dark:text-zinc-300">{layoutReport.cleanSpots.join(', ')}</strong>
                  {layoutReport.whiteSpaceZones.length > 0 && (
                    <> · white space <strong className="font-medium text-zinc-700 dark:text-zinc-300">{layoutReport.whiteSpaceZones.slice(0, 2).join(', ')}</strong></>
                  )}
                </span>
              ) : (
                <span />
              )}
              {byok.provider === 'openai' && (
                <button
                  type="button"
                  onClick={() => setAiSubTab('provider')}
                  className="text-[11px] font-mono-tabular text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                >
                  {byok.model || 'Custom Provider'}
                </button>
              )}
            </div>
          )}

          {/* Open Conversational Feed — Zero Nested Div Boxes */}
          <div ref={feedRef} className="flex-1 min-h-0 overflow-y-auto studio-scroll py-3 space-y-5">
            {chatLog.length === 0 ? (
              <div className={`h-full flex flex-col justify-center mx-auto px-1 ${chatFullScreen ? 'max-w-md' : 'max-w-sm'}`}>
                <h3 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                  Describe an edit
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  Pin clips or cuts with <strong className="font-medium">@Ref</strong>, guide behavior in{' '}
                  <strong className="font-medium">Skills.md</strong>, and watch every AI result right here.
                </p>

                <div className="mt-4 divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendAiPrompt(prompt)}
                      className="w-full py-2.5 flex items-center justify-between gap-3 text-left text-xs text-zinc-700 dark:text-zinc-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors group"
                    >
                      <span>{prompt}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-zinc-400 group-hover:text-blue-500 shrink-0 transition-colors" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              chatLog.map((m) => {
                if (m.kind === 'me') {
                  return (
                    <div key={m.id} className="flex justify-end">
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
                    </div>
                  );
                }

                if (m.kind === 'ai') {
                  return (
                    <div key={m.id} className="space-y-1.5 text-[13px] leading-relaxed">
                      <p className={m.err ? 'text-red-600 dark:text-red-400' : 'text-zinc-800 dark:text-zinc-200'}>
                        {m.text}
                      </p>
                      {m.status === 'clipboard' && (
                        <div className="flex items-center gap-4 text-xs pt-0.5">
                          <button
                            type="button"
                            onClick={() => copyBriefText()}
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
                  <div key={m.id} className="space-y-1">
                    {m.text && (
                      <p className="text-[13px] leading-relaxed text-zinc-800 dark:text-zinc-100">{m.text}</p>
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
                      onUndo={undo}
                    />
                  </div>
                );
              })
            )}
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
                className="text-[10px] text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 shrink-0"
              >
                Clear
              </button>
            </div>
          )}

          {/* Sleek Borderless-feel Composer */}
          <div className="pt-1 pb-2 shrink-0 space-y-1.5">
            {attachBusy && (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 px-1">
                Adding to the project and telling the AI…
              </p>
            )}
            <div className="flex items-end gap-1.5 rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-blue-600/40 transition-shadow">
              <button
                type="button"
                disabled={aiBusy || attachBusy}
                onClick={() => fileInputRef.current?.click()}
                aria-label="Attach image, audio, or video"
                data-help-title="Attach an asset"
                data-help-desc="Adds your image, audio, or video to the project and tells the AI about it, so it can use it as a clip, a sound effect, or background music."
                className="w-8 h-8 mb-0.5 rounded-xl flex items-center justify-center shrink-0 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-30 transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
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
                className={`w-8 h-8 mb-0.5 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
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
                    : 'Ask AI to edit a clip or cut…'
                }
                className="flex-1 min-h-[36px] max-h-28 py-1.5 bg-transparent text-[13px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 resize-none focus:outline-none"
              />
              <button
                type="button"
                disabled={aiBusy || !input.trim()}
                onClick={handleSend}
                aria-label="Send edit request"
                className="w-8 h-8 mb-0.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-30 text-white flex items-center justify-center shrink-0 transition-opacity"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            </div>

            {/* Model picker */}
            <div className="flex items-center gap-2 px-1">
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
                  className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white disabled:opacity-40 transition-colors"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span className="truncate max-w-[150px]">
                    {AI_MODELS.find((m) => m.id === byok.model)?.label || byok.model}
                  </span>
                  <ChevronDown className="w-3 h-3 shrink-0" />
                </button>
                {modelOpen && (
                  <div
                    role="listbox"
                    className="absolute bottom-full mb-1.5 left-0 w-60 max-h-64 overflow-y-auto studio-scroll py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl z-40 text-xs"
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
              <span className="text-[10px] text-zinc-400 truncate">
                Images → clips · audio → voice or music
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  );

  if (chatFullScreen) {
    return (
      <div
        className="fixed inset-0 z-[55] bg-white dark:bg-zinc-950 flex flex-col pt-safe pb-safe"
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
