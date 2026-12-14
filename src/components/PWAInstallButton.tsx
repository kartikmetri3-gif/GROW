import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'profile';
}

export function PWAInstallButton({
  variant = 'header',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideMode, setGuideMode] = useState<'ios' | 'browser' | null>(null);

  // Never show install controls once running in standalone app mode
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    if (isIOS) {
      setGuideMode('ios');
      return;
    }
    setGuideMode('browser');
  };

  // In header, show button whenever installable, on iOS, or as a compact fallback trigger
  const showHeaderButton = isInstallable || isIOS;
  if (variant === 'header' && !showHeaderButton) {
    return null;
  }

  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
          <span>{isIOS ? 'Install on iOS' : 'Install App'}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isIOS ? (
            <Smartphone className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
          ) : (
            <Download className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
          )}
          <span>
            {isInstallable
              ? 'Install GROW as App'
              : isIOS
                ? 'Install on iPhone / iPad'
                : 'Install as Standalone App'}
          </span>
        </button>
      )}

      {guideMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Install GROW as a standalone app"
        >
          <div className="w-full max-w-sm rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-semibold text-[var(--ink)]">
                {guideMode === 'ios'
                  ? 'Install GROW on iPhone / iPad'
                  : 'Install GROW outside Chrome tabs'}
              </h3>
              <button
                type="button"
                onClick={() => setGuideMode(null)}
                aria-label="Close install instructions"
                className="p-1 rounded-md text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {guideMode === 'ios' ? (
              <ol className="space-y-2 text-xs text-[var(--muted)] leading-relaxed list-decimal pl-4">
                <li>
                  Tap the <strong className="text-[var(--ink)]">Share</strong>{' '}
                  button in Safari&apos;s toolbar.
                </li>
                <li>
                  Scroll down and tap{' '}
                  <strong className="text-[var(--ink)]">
                    Add to Home Screen
                  </strong>
                  .
                </li>
                <li>
                  Launch GROW from your home screen for a full-screen window
                  without browser tabs.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2 text-xs text-[var(--muted)] leading-relaxed list-decimal pl-4">
                <li>
                  Open your shared GROW app link directly in its own{' '}
                  <strong className="text-[var(--ink)]">Chrome</strong> or{' '}
                  <strong className="text-[var(--ink)]">Edge</strong> tab (not
                  nested inside an editor frame).
                </li>
                <li>
                  Click the{' '}
                  <strong className="text-[var(--ink)]">Install GROW</strong>{' '}
                  icon in the right side of Chrome&apos;s address bar (or menu
                  → <strong className="text-[var(--ink)]">Cast, save, and share → Install page as app</strong>).
                </li>
                <li>
                  On Android Chrome, tap menu (⋮) →{' '}
                  <strong className="text-[var(--ink)]">Add to Home screen → Install</strong>.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setGuideMode(null)}
              className="w-full h-9 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-xs font-semibold hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 left-5 z-40 flex items-center gap-2 rounded-lg border border-[var(--warning)]/45 bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)]"
    >
      <WifiOff className="h-3.5 w-3.5 text-[var(--warning)] shrink-0" aria-hidden="true" />
      <span>Offline mode · Local changes saved</span>
    </div>
  );
}
