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

const rawApkDownloadUrl = (
  import.meta.env.VITE_APK_DOWNLOAD_URL as string | undefined
)?.trim();

/**
 * URL directe de téléchargement de l'application mobile (APK / Release).
 * Aucun repli vers le site web si absente ou invalide.
 */
export const APK_DOWNLOAD_URL = validateHttpUrl(rawApkDownloadUrl);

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
