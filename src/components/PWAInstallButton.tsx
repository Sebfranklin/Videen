import React from 'react';
import { Download, Smartphone } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { useStudio } from '../hooks/useStudioStore';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { setActiveModal, notify } = useStudio();

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={async () => {
          const ok = await install();
          if (ok) notify('Installed Videen');
        }}
        className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-blue-500/40 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
        title="Install app on your device"
        aria-label="Install Videen app"
      >
        <Download className="w-3.5 h-3.5 text-blue-500" />
        <span className="hidden sm:inline">Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <button
        type="button"
        onClick={() => setActiveModal('iosInstall')}
        className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
        title="Install on iPhone or iPad"
        aria-label="Install Videen on iPhone or iPad"
      >
        <Smartphone className="w-3.5 h-3.5 text-blue-500" />
        <span className="hidden sm:inline">Install</span>
      </button>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-16 lg:bottom-4 left-4 z-40 px-3 py-1.5 rounded-lg bg-zinc-900 border border-amber-500/40 text-amber-300 text-xs font-medium shadow-lg"
    >
      Offline mode, local edits active
    </div>
  );
};
