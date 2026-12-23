const rawApkUrl = (
  import.meta.env.VITE_APK_DOWNLOAD_URL as string | undefined
)?.trim();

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

/**
 * URL directe du fichier APK (laisser vide tant qu'aucun APK n'est publié).
 */
export const APK_DOWNLOAD_URL = validateHttpUrl(rawApkUrl);

/**
 * URL de l'application PWA ELECTRO-MEN.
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
