const rawMobileAppUrl = (
  import.meta.env.VITE_MOBILE_APP_URL as string | undefined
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
 * URL canonique active de l'application mobile web ELECTRO-MEN.
 */
export const MOBILE_CANONICAL_APP_URL = 'https://electro-men.vercel.app'

/**
 * URL directe configurable via VITE_MOBILE_APP_URL (sans inventer de lien APK/Store).
 */
export const MOBILE_APP_DOWNLOAD_URL = validateHttpUrl(rawMobileAppUrl)
