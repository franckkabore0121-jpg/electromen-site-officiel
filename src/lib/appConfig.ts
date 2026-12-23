const rawApkUrl = (
  (import.meta.env.VITE_APK_DOWNLOAD_URL as string | undefined) ??
  (import.meta.env.VITE_MOBILE_APP_URL as string | undefined)
)?.trim()

function validateHttpUrl(value?: string): string | null {
  if (!value || value.toLowerCase() === 'pending') return null
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? parsed.toString()
      : null
  } catch {
    return null
  }
}

/**
 * URL directe du fichier APK (laisser vide tant qu'aucun APK n'est publié).
 */
export const APK_DOWNLOAD_URL = validateHttpUrl(rawApkUrl)

/**
 * URL canonique active de la PWA mobile ELECTRO-MEN.
 */
export const MOBILE_CANONICAL_APP_URL = 'https://electro-men-six.vercel.app'

/**
 * URL d'accès direct à l'installation guidée de la PWA mobile.
 */
export const MOBILE_INSTALL_APP_URL = `${MOBILE_CANONICAL_APP_URL}/?install=1`

const rawInvestUrl = (import.meta.env.VITE_APP_INVEST_URL as string | undefined)?.trim()

/**
 * URL directe de la vue Investissement dans l'application ELECTRO-MEN.
 * Configurable via VITE_APP_INVEST_URL avec repli propre vers l'URL canonique de l'app.
 */
export const APP_INVEST_URL = validateHttpUrl(rawInvestUrl) ?? MOBILE_CANONICAL_APP_URL
