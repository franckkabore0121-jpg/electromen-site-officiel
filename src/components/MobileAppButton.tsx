import { ExternalLink, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { APK_DOWNLOAD_URL, MOBILE_INSTALL_APP_URL } from '../lib/appConfig';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let cachedInstallPrompt: BeforeInstallPromptEvent | null = null;
const FALLBACK_PWA_URL = 'https://electro-men-six.vercel.app';

function getPwaUrl(): string {
  const configured = MOBILE_INSTALL_APP_URL?.trim();
  return configured || FALLBACK_PWA_URL;
}

export async function triggerMobileAppDownload(
  onOpenInstallModal?: () => void,
  options?: { preferApk?: boolean }
): Promise<'apk' | 'prompt' | 'modal'> {
  if (options?.preferApk && APK_DOWNLOAD_URL) {
    const link = document.createElement('a');
    link.href = APK_DOWNLOAD_URL;
    link.setAttribute('download', '');
    link.rel = 'noopener noreferrer';
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    link.remove();
    return 'apk';
  }

  if (cachedInstallPrompt) {
    try {
      await cachedInstallPrompt.prompt();
      const { outcome } = await cachedInstallPrompt.userChoice;
      cachedInstallPrompt = null;
      if (outcome === 'accepted') {
        return 'prompt';
      }
    } catch {
      cachedInstallPrompt = null;
    }
  }

  onOpenInstallModal?.();
  return 'modal';
}

interface MobileAppButtonProps {
  className?: string;
  label?: string;
}

export function MobileAppButton({
  className = '',
  label = 'Télécharger',
}: MobileAppButtonProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    const checkStandalone = () => {
      const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
      setIsStandalone(standalone);
    };

    checkStandalone();

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      cachedInstallPrompt = event as BeforeInstallPromptEvent;
    };

    const handleAppInstalled = () => {
      cachedInstallPrompt = null;
      setIsStandalone(true);
      setIsModalOpen(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('DOMContentLoaded', checkStandalone);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('DOMContentLoaded', checkStandalone);
    };
  }, []);

  const pwaUrl = getPwaUrl();

  return (
    <>
      <button
        type="button"
        onClick={() => void triggerMobileAppDownload(() => setIsModalOpen(true))}
        className={className}
      >
        {isStandalone ? 'Application installée' : label}
      </button>

      {isModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="relative w-full max-w-md rounded-2xl bg-white p-6 text-slate-900 shadow-xl">
              <button
                type="button"
                aria-label="Fermer"
                onClick={() => setIsModalOpen(false)}
                className="absolute right-4 top-4 rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>

              <h3 className="text-lg font-semibold">Installer ELECTRO-MEN</h3>
              <p className="mt-2 text-sm text-slate-600">
                Sur Android (Chrome), ouvre l&apos;application puis appuie sur le menu
                <strong> ⋮ &gt; Installer l&apos;application</strong> ou{' '}
                <strong>Ajouter à l&apos;écran d&apos;accueil</strong>.
              </p>

              <div className="mt-5 flex flex-col gap-2.5">
                <a
                  href={pwaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
                >
                  Ouvrir l&apos;application PWA
                  <ExternalLink className="h-4 w-4" />
                </a>

                {APK_DOWNLOAD_URL && (
                  <button
                    type="button"
                    onClick={() =>
                      void triggerMobileAppDownload(() => setIsModalOpen(true), {
                        preferApk: true,
                      })
                    }
                    className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Télécharger l&apos;APK (secours)
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
export default MobileAppButton;
