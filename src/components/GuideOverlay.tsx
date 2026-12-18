import React, { useEffect } from 'react';
import { Eye, Play, X } from 'lucide-react';
import { useStudio } from '../hooks/useStudioStore';

export const GuideOverlay: React.FC = () => {
  const { guideMode, setGuideMode, guideTip, setGuideTip } = useStudio();

  useEffect(() => {
    if (!guideMode) return;

    const onCaptureClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      // Allow interacting with the guide toggle itself or the active tip popup
      if (target.closest('[data-guide-bypass="true"]')) return;

      const helpEl = target.closest<HTMLElement>(
        '[data-help-title], button, a, [role="button"], select, input[type="range"]'
      );
      if (!helpEl) return;

      e.preventDefault();
      e.stopPropagation();

      const title =
        helpEl.getAttribute('data-help-title') ||
        helpEl.getAttribute('aria-label') ||
        helpEl.getAttribute('title') ||
        helpEl.textContent?.trim().slice(0, 40) ||
        'Control';
      const desc =
        helpEl.getAttribute('data-help-desc') ||
        helpEl.getAttribute('title') ||
        'Tap this control to adjust your video project.';

      setGuideTip({ title, desc, targetEl: helpEl });
    };

    document.addEventListener('click', onCaptureClick, true);
    return () => document.removeEventListener('click', onCaptureClick, true);
  }, [guideMode, setGuideTip]);

  if (!guideMode && !guideTip) return null;

  const runTargetAction = () => {
    const el = guideTip?.targetEl;
    setGuideTip(null);
    setGuideMode(false);
    if (el && document.contains(el)) {
      requestAnimationFrame(() => {
        el.focus();
        el.click();
      });
    }
  };

  return (
    <>
      {guideMode && (
        <div
          data-guide-bypass="true"
          className="fixed top-12 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-1.5rem)] max-w-md px-3.5 py-2 rounded-b-xl bg-blue-600 text-white shadow-lg flex items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Eye className="w-4 h-4 shrink-0" />
            <span className="font-medium truncate">
              Info Mode on — tap any icon or button to see what it does
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setGuideTip(null);
              setGuideMode(false);
            }}
            className="px-2.5 py-1 rounded-md bg-white/20 hover:bg-white/30 font-semibold whitespace-nowrap shrink-0"
          >
            Done
          </button>
        </div>
      )}

      {guideTip && (
        <div
          data-guide-bypass="true"
          className="fixed inset-0 z-[75] bg-black/50 overscroll-contain flex items-end sm:items-center justify-center p-3 sm:p-4"
          onClick={() => setGuideTip(null)}
          role="dialog"
          aria-modal="true"
          aria-label={guideTip.title}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-lg p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-blue-600/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Eye className="w-4 h-4" />
                </span>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {guideTip.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setGuideTip(null)}
                aria-label="Close explanation"
                className="w-9 h-9 rounded-lg text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[13px] leading-relaxed text-zinc-600 dark:text-zinc-300">
              {guideTip.desc}
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setGuideTip(null)}
                className="min-h-[38px] px-3.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200"
              >
                Keep Exploring
              </button>
              {guideTip.targetEl && (
                <button
                  type="button"
                  onClick={runTargetAction}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Use This</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
