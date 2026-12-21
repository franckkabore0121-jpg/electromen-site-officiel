export interface CountryInfo {
  code: string
  name: string
  flag: string
}

export const COUNTRY_OPTIONS: CountryInfo[] = [
  { code: 'BF', name: 'Burkina Faso', flag: '🇧🇫' },
  { code: 'CI', name: 'Côte d’Ivoire', flag: '🇨🇮' },
  { code: 'ML', name: 'Mali', flag: '🇲🇱' },
  { code: 'SN', name: 'Sénégal', flag: '🇸🇳' },
  { code: 'TG', name: 'Togo', flag: '🇹🇬' },
  { code: 'BJ', name: 'Bénin', flag: '🇧🇯' },
  { code: 'NE', name: 'Niger', flag: '🇳🇪' },
  { code: 'GH', name: 'Ghana', flag: '🇬🇭' },
  { code: 'NG', name: 'Nigeria', flag: '🇳🇬' },
  { code: 'CM', name: 'Cameroun', flag: '🇨🇲' },
  { code: 'MA', name: 'Maroc', flag: '🇲🇦' },
  { code: 'TN', name: 'Tunisie', flag: '🇹🇳' },
  { code: 'DZ', name: 'Algérie', flag: '🇩🇿' },
  { code: 'FR', name: 'France', flag: '🇫🇷' },
  { code: 'DE', name: 'Allemagne', flag: '🇩🇪' },
  { code: 'IT', name: 'Italie', flag: '🇮🇹' },
  { code: 'ES', name: 'Espagne', flag: '🇪🇸' },
  { code: 'BE', name: 'Belgique', flag: '🇧🇪' },
  { code: 'CH', name: 'Suisse', flag: '🇨🇭' },
  { code: 'GB', name: 'Royaume-Uni', flag: '🇬🇧' },
  { code: 'US', name: 'États-Unis', flag: '🇺🇸' },
  { code: 'CA', name: 'Canada', flag: '🇨🇦' },
  { code: 'CN', name: 'Chine', flag: '🇨🇳' },
  { code: 'TW', name: 'Taïwan', flag: '🇹🇼' },
  { code: 'JP', name: 'Japon', flag: '🇯🇵' },
  { code: 'KR', name: 'Corée du Sud', flag: '🇰🇷' },
  { code: 'TR', name: 'Turquie', flag: '🇹🇷' },
  { code: 'IN', name: 'Inde', flag: '🇮🇳' },
  { code: 'AE', name: 'Émirats arabes unis', flag: '🇦🇪' },
]

const COUNTRY_MAP = new Map<string, CountryInfo>(
  COUNTRY_OPTIONS.map((entry) => [entry.code, entry]),
)

export function isoCodeToFlag(code: string): string {
  const normalized = code.trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(normalized)) return ''
  return String.fromCodePoint(
    127397 + normalized.charCodeAt(0),
    127397 + normalized.charCodeAt(1),
  )
}

export function resolveCountryInfo(rawCode: string | null | undefined): CountryInfo | null {
  if (!rawCode) return null
  const normalized = rawCode.trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(normalized)) return null
  const known = COUNTRY_MAP.get(normalized)
  if (known) return known
  return {
    code: normalized,
    name: normalized,
    flag: isoCodeToFlag(normalized),
  }
}
