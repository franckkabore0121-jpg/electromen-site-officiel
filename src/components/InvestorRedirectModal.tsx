import { useEffect } from 'react';
import { ArrowUpRight, Download, Smartphone, X } from 'lucide-react';
import {
  DEFAULT_INVESTOR_DEEP_LINK,
  validateHttpFallbackUrl,
  validateInvestorDeepLink,
} from '../lib/investorRedirect';

interface InvestorRedirectModalProps {
  open: boolean;
  onClose: () => void;
  deepLink?: string | null;
  fallbackApkUrl?: string | null;
  onRetryOpenApp: () => void;
}

export function InvestorRedirectModal({
  open,
  onClose,
  deepLink,
  fallbackApkUrl,
  onRetryOpenApp,
}: InvestorRedirectModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const safeDeepLink = validateInvestorDeepLink(deepLink) ?? DEFAULT_INVESTOR_DEEP_LINK;
  const safeApkUrl = validateHttpFallbackUrl(fallbackApkUrl);

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-stone-900/25 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="investor-redirect-title"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#E6DEC8] bg-white p-6 shadow-[0_24px_70px_-24px_rgba(88,70,22,0.28)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E6DEC8] bg-[#FAF7EE] text-[#8F6D16]">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="investor-redirect-title"
                className="text-base font-semibold tracking-tight text-stone-900"
              >
                Espace Investissement mobile
              </h2>
              <p className="mt-0.5 text-xs text-stone-500">
                Accès exclusif via l’application ELECTRO-MEN
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-stone-400 transition-colors hover:border-[#E6DEC8] hover:bg-[#FAF7EE] hover:text-stone-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-stone-600">
          Si l’application mobile ne s’est pas ouverte automatiquement, vous pouvez relancer l’ouverture directe ou installer la dernière version Android (APK).
        </p>

        <div className="mt-3 rounded-xl border border-[#E6DEC8]/80 bg-[#FAF7EE]/70 px-3.5 py-2.5 text-[11px] text-stone-500">
          Lien mobile :{' '}
          <span className="font-mono text-stone-700 break-all">{safeDeepLink}</span>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onRetryOpenApp}
            className="btn-gold-bright flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all"
          >
            <span>Ouvrir l’application</span>
            <ArrowUpRight className="h-4 w-4" />
          </button>

          {safeApkUrl ? (
            <a
              href={safeApkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E6DEC8] bg-white px-4 py-2.5 text-sm font-medium text-stone-800 transition-colors hover:border-[#D4BE83] hover:bg-[#FAF7EE]"
            >
              <Download className="h-4 w-4 text-[#8F6D16]" />
              <span>Télécharger l’APK (latest-apk)</span>
            </a>
          ) : (
            <div className="rounded-xl border border-[#E6DEC8] bg-[#FAF7EE]/50 px-4 py-2.5 text-center text-xs text-stone-500">
              Le lien de téléchargement APK n’est pas encore renseigné dans les réglages Admin.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
