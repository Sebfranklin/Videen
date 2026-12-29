import React from 'react';

export interface DockTool {
  id: string;
  label: string;
  Icon: React.FC<{ className?: string }>;
  active?: boolean;
  accent?: boolean;
  onClick: () => void;
}

interface ToolDockProps {
  tools: DockTool[];
}

/**
 * Bottom tool rail. Every tool is visible at once: a wrapping grid instead of a
 * horizontal scroller, so nothing hides behind a chevron on phones or laptops.
 */
export const ToolDock: React.FC<ToolDockProps> = ({ tools }) => (
  <nav
    aria-label="Editing tools"
    className="shrink-0 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 px-1.5 pt-1 pb-safe z-20"
  >
    <div className="grid grid-cols-4 sm:grid-cols-8 gap-0.5 max-w-[860px] mx-auto">
      {tools.map(({ id, label, Icon, active, accent, onClick }) => (
        <button
          key={id}
          type="button"
          onClick={onClick}
          aria-current={active ? 'page' : undefined}
          className={`min-h-[48px] px-1 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] leading-none font-medium transition-colors ${
            accent
              ? 'text-blue-600 dark:text-blue-400 font-semibold hover:bg-blue-500/10'
              : active
              ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
              : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900'
          }`}
        >
          <Icon className="w-[18px] h-[18px] shrink-0" />
          <span className="truncate max-w-full">{label}</span>
        </button>
      ))}
    </div>
  </nav>
);
