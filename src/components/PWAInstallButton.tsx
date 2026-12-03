import React, { useState } from 'react';
import { Download, Monitor, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled || window.pearlflowDesktop?.isDesktop) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-950 transition-colors hover:bg-zinc-800 dark:hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        Install App
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuideModal(true)}
        className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#18181B] px-3.5 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 transition-colors hover:bg-zinc-50 dark:hover:bg-[#222226] hover:text-zinc-950 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 whitespace-nowrap shrink-0"
      >
        <Monitor className="h-3.5 w-3.5 text-zinc-700 dark:text-zinc-300" aria-hidden="true" />
        {isIOS ? 'Install on iOS' : 'Install Desktop App'}
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-md rounded-xl border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#111113] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="pwa-guide-title" className="text-base font-semibold text-zinc-900 dark:text-white">
                  {isIOS ? 'Install Pearlflow on iPhone / iPad' : 'Install Pearlflow as a Desktop App'}
                </h3>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                  Run Pearlflow in its own standalone window with offline support.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Close install instructions"
                className="rounded-lg p-1.5 text-zinc-500 dark:text-zinc-400 transition-colors hover:bg-zinc-100 dark:hover:bg-white/5 hover:text-zinc-900 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-zinc-700 dark:text-zinc-300">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">01.</span>
                  <span>
                    Tap the <Share className="inline h-3.5 w-3.5 mx-0.5 text-zinc-900 dark:text-zinc-100" /> Share button in Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">02.</span>
                  <span>Scroll down and select Add to Home Screen.</span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-sm text-zinc-700 dark:text-zinc-300">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">01.</span>
                  <span>Open Pearlflow in a standalone browser tab (Chrome, Edge, or Brave).</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">02.</span>
                  <span>Click the Install icon in the right side of your address bar, or open the browser menu and select Install Pearlflow.</span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-6 w-full rounded-lg bg-zinc-900 dark:bg-zinc-100 py-2 text-sm font-semibold text-white dark:text-zinc-950 transition-colors hover:bg-zinc-800 dark:hover:bg-white"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
};
