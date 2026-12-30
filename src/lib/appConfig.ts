const rawMobileAppUrl = (
  (import.meta.env.VITE_APP_DOWNLOAD_URL as string | undefined) ??
  (import.meta.env.VITE_MOBILE_APP_URL as string | undefined)
)?.trim();

const rawInvestAppUrl = (
  import.meta.env.VITE_APP_INVEST_URL as string | undefined
)?.trim();

function validateHttpUrl(value?: string): string | null {
  if (!value || value.toLowerCase() === 'pending') return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

export const APP_RELEASE_VERSION = 'v1.0.8';

export const DEFAULT_APK_DOWNLOAD_URL =
  'https://github.com/franckkabore0121-jpg/ELECTRO-MEN/releases/download/v1.0.8/ELECTRO-MEN.apk';

export function validateApkDownloadUrl(value?: string | null): string | null {
  const trimmed = value?.trim();
  if (!trimmed || trimmed.toLowerCase() === 'pending') return null;
  if (/\/commits?\//i.test(trimmed) || /sha256/i.test(trimmed)) return null;
  const validated = validateHttpUrl(trimmed);
  if (!validated) return null;
  try {
    const parsed = new URL(validated);
    if (/\/commits?\//i.test(parsed.pathname) || /sha256/i.test(parsed.href)) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

const rawApkDownloadUrl = (
  import.meta.env.VITE_APK_DOWNLOAD_URL as string | undefined
)?.trim();

/**
 * URL directe de téléchargement de l'application Android (APK / Release GitHub).
 * Rejette tout lien /commits/ ou hash sha256 et utilise par défaut la release officielle v1.0.8.
 */
export const APK_DOWNLOAD_URL =
  validateApkDownloadUrl(rawApkDownloadUrl) ?? DEFAULT_APK_DOWNLOAD_URL;

/**
 * URL de l'application web ELECTRO-MEN (utilisée pour résoudre les médias /uploads/).
 */
export const MOBILE_INSTALL_APP_URL =
  validateHttpUrl(rawMobileAppUrl) ?? 'https://electro-men-six.vercel.app';

/**
 * URL directe de la page d'investissement dans l'application.
 */
export const INVEST_APP_URL =
  validateHttpUrl(rawInvestAppUrl) ??
  'https://electro-men-six.vercel.app/investissement';
export const APP_INVEST_URL = INVEST_APP_URL;
