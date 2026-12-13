import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  ClipboardPaste,
  Code,
  Copy,
  FileCode,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { FULL_SKILL } from '../engine/aiBridge';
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
    sendAiPrompt,
    clearChat,
    jumpToClipEdit,
    copyBriefText,
    copyRawText,
    setActiveModal,
    setEditingCustomFxId,
    deleteCustomFx,
    resetDisabledCustomFx,
    undo,
    notify,
  } = useStudio();

  const [input, setInput] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [showFxDrawer, setShowFxDrawer] = useState(false);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [chatLog.length, aiBusy]);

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

  const fxKeys = Object.keys(fxVault);

  return (
    <div className="h-full flex flex-col min-h-0">
      {/* Whisper-quiet Chat Header */}
      <div className="flex items-center justify-between pb-2.5 border-b border-zinc-200/70 dark:border-zinc-800/70 shrink-0">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">AI Editor</h2>
          {showFxDrawer && (
            <button
              type="button"
              onClick={() => setShowFxDrawer(false)}
              className="text-xs text-blue-600 dark:text-blue-400 font-medium"
            >
              · Back to chat
            </button>
          )}
        </div>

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
              <div className="h-full flex flex-col justify-center max-w-sm mx-auto px-2">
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
                      onEditClip={() => m.focusSpan && jumpToClipEdit(m.focusSpan)}
                      onFollowUp={handleFollowUp}
                      onUndo={undo}
                    />
                  </div>
                );
              })
            )}
          </div>

          {/* Sleek Borderless-feel Composer */}
          <div className="pt-2 shrink-0">
            <div className="flex items-end gap-2 rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-3 py-1.5 focus-within:ring-2 focus-within:ring-blue-600/40 transition-shadow">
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
          </div>
        </>
      )}
    </div>
  );
};
