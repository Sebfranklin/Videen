import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ClipboardPaste,
  Code,
  Copy,
  FileCode,
  Maximize2,
  MoreHorizontal,
  Plus,
  Redo2,
  RotateCcw,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { FULL_SKILL, AI_MODELS } from '../engine/aiBridge';
import { useStudio } from '../hooks/useStudioStore';
import { ChatClipPlayer } from './ChatClipPlayer';

const STARTER_PROMPTS = [
  'Give Clip 1 a warm cinema look and slow zoom',
  'Make the pacing punchier with fast fades',
  'Add karaoke captions placed in a calm spot',
  'Create soft blue glowing snow and apply it',
];

export const AiStudioPanel: React.FC = () => {
  const {
    fxVault,
    chatLog,
    aiBusy,
    activeModal,
    sendAiPrompt,
    attachFilesToChat,
    byok,
    setByok,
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
  const [chatFullScreen, setChatFullScreen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [attachBusy, setAttachBusy] = useState(false);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const modelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [chatLog.length, aiBusy, chatFullScreen]);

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
      if (modelRef.current && !modelRef.current.contains(e.target as Node)) {
        setModelOpen(false);
      }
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

  const handleSend = async () => {
    const t = input.trim();
    if (!t || aiBusy) return;
    setInput('');
    await sendAiPrompt(t);
  };

  const handleFollowUp = (prefill: string) => {
    setInput(prefill);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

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

  const fxKeys = Object.keys(fxVault);

  const innerContent = (
    <div
      className={
        chatFullScreen
          ? 'flex-1 min-h-0 flex flex-col w-full max-w-2xl mx-auto px-3 sm:px-6 pt-3 pb-3'
          : 'h-full flex flex-col min-h-0'
      }
    >
      {/* Whisper-quiet Chat Header */}
      <div className="flex items-center justify-between pb-2.5 border-b border-zinc-200/70 dark:border-zinc-800/70 shrink-0 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
            AI Editor
          </h2>
          {showFxDrawer && (
            <button
              type="button"
              onClick={() => setShowFxDrawer(false)}
              className="text-xs text-blue-600 dark:text-blue-400 font-medium whitespace-nowrap"
            >
              · Back to chat
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {chatFullScreen && (
            <>
              <button
                type="button"
                disabled={!undoCount}
                onClick={undo}
                title="Undo"
                aria-label="Undo last edit"
                className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 text-zinc-800 dark:text-zinc-100 disabled:opacity-40 flex items-center justify-center transition-colors shrink-0"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!redoCount}
                onClick={redo}
                title="Redo"
                aria-label="Redo edit"
                className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 text-zinc-800 dark:text-zinc-100 disabled:opacity-40 flex items-center justify-center transition-colors shrink-0"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            data-guide-bypass={chatFullScreen ? 'true' : undefined}
            onClick={() => setChatFullScreen((v) => !v)}
            aria-label={chatFullScreen ? 'Exit full screen chat' : 'Full screen chat'}
            data-help-title={chatFullScreen ? 'Exit Full Screen Chat' : 'Full Screen Chat'}
            data-help-desc="Expands the AI chat across your whole screen so reading replies and watching clips is much easier."
            className={`min-h-[34px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              chatFullScreen
                ? 'bg-zinc-900 dark:bg-zinc-800 border border-zinc-700 text-white hover:bg-zinc-800 dark:hover:bg-zinc-700'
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
                <span>Full Screen</span>
              </>
            )}
          </button>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="AI tools and effects"
              aria-expanded={menuOpen}
              data-help-title="AI Tools & Custom Effects"
              data-help-desc="Opens custom visual effects, timeline brief copy, and manual JSON import."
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
                    if (ok) notify('Copied AI Skill contract');
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
                >
                  <FileCode className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Copy Skill Spec</span>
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

      {/* Optional Hidden FX Vault Drawer (only when chosen from menu) */}
      {showFxDrawer ? (
        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll py-4 space-y-4">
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
      ) : (
        <>
          {/* Open Conversational Feed — Zero Nested Div Boxes */}
          <div
            ref={feedRef}
            className="flex-1 min-h-0 overflow-y-auto studio-scroll py-4 space-y-5"
          >
            {chatLog.length === 0 ? (
              <div className={`h-full flex flex-col justify-center mx-auto px-2 ${chatFullScreen ? 'max-w-md' : 'max-w-sm'}`}>
                <h3 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                  Describe an edit
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  Ask for pacing, color looks, captions, or effects. I&apos;ll edit the clip and render just that moment right here so you can review it.
                </p>

                <div className="mt-5 divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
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
                      <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-blue-600 text-white px-3.5 py-2 text-[13px] leading-relaxed">
                        {m.text}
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
                    <p className="text-[13px] leading-relaxed text-zinc-800 dark:text-zinc-100">
                      {m.text}
                    </p>
                    <ChatClipPlayer
                      entry={m}
                      expanded={chatFullScreen}
                      onEditClip={() => {
                        setChatFullScreen(false);
                        if (m.focusSpan) jumpToClipEdit(m.focusSpan);
                      }}
                      onFollowUp={handleFollowUp}
                      onUndo={undo}
                    />
                  </div>
                );
              })
            )}
          </div>

          {/* Sleek Borderless-feel Composer */}
          <div className="pt-2 shrink-0 space-y-2">
            {attachBusy && (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 px-1">
                Adding to the project and telling the AI…
              </p>
            )}
            <div className="flex items-end gap-2 rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-3 py-1.5 focus-within:ring-2 focus-within:ring-blue-600/40 transition-shadow">
              <button
                type="button"
                disabled={aiBusy || attachBusy}
                onClick={() => fileInputRef.current?.click()}
                aria-label="Attach image, audio, or video"
                data-help-title="Attach an asset"
                data-help-desc="Adds your image, audio, or video to the project and tells the AI about it, so it can use it as a clip, sound effect, or background music."
                className="w-8 h-8 mb-0.5 rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-30 flex items-center justify-center shrink-0 transition-colors"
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
                placeholder="Ask AI to edit a clip…"
                className="flex-1 min-h-[36px] max-h-28 py-1.5 bg-transparent text-[13px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 resize-none focus:outline-none"
              />
              <button
                type="button"
                disabled={aiBusy || !input.trim()}
                onClick={handleSend}
                aria-label="Send edit request"
                data-help-title="Send Request to AI"
                data-help-desc="Sends your instructions so the AI edits the video and renders a preview right in this chat."
                className="w-8 h-8 mb-0.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-30 text-white flex items-center justify-center shrink-0 transition-opacity"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            </div>

            {/* Model selector row */}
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
                  data-help-desc="Pick which TokenHarbor model edits your video. The choice is saved for next time."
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
                Assets: images → clips, audio → voice/music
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
