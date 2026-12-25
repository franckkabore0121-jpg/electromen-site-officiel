export interface CountryInfo {
  code: string
  name: string
  flag: string
  dialCode?: string
}

export const COUNTRY_OPTIONS: CountryInfo[] = [
  { code: 'BF', name: 'Burkina Faso', flag: '🇧🇫', dialCode: '+226' },
  { code: 'CI', name: 'Côte d’Ivoire', flag: '🇨🇮', dialCode: '+225' },
  { code: 'ML', name: 'Mali', flag: '🇲🇱', dialCode: '+223' },
  { code: 'SN', name: 'Sénégal', flag: '🇸🇳', dialCode: '+221' },
  { code: 'TG', name: 'Togo', flag: '🇹🇬', dialCode: '+228' },
  { code: 'BJ', name: 'Bénin', flag: '🇧🇯', dialCode: '+229' },
  { code: 'NE', name: 'Niger', flag: '🇳🇪', dialCode: '+227' },
  { code: 'GH', name: 'Ghana', flag: '🇬🇭', dialCode: '+233' },
  { code: 'NG', name: 'Nigeria', flag: '🇳🇬', dialCode: '+234' },
  { code: 'CM', name: 'Cameroun', flag: '🇨🇲', dialCode: '+237' },
  { code: 'MA', name: 'Maroc', flag: '🇲🇦', dialCode: '+212' },
  { code: 'TN', name: 'Tunisie', flag: '🇹🇳', dialCode: '+216' },
  { code: 'DZ', name: 'Algérie', flag: '🇩🇿', dialCode: '+213' },
  { code: 'FR', name: 'France', flag: '🇫🇷', dialCode: '+33' },
  { code: 'DE', name: 'Allemagne', flag: '🇩🇪', dialCode: '+49' },
  { code: 'IT', name: 'Italie', flag: '🇮🇹', dialCode: '+39' },
  { code: 'ES', name: 'Espagne', flag: '🇪🇸', dialCode: '+34' },
  { code: 'BE', name: 'Belgique', flag: '🇧🇪', dialCode: '+32' },
  { code: 'CH', name: 'Suisse', flag: '🇨🇭', dialCode: '+41' },
  { code: 'GB', name: 'Royaume-Uni', flag: '🇬🇧', dialCode: '+44' },
  { code: 'US', name: 'États-Unis', flag: '🇺🇸', dialCode: '+1' },
  { code: 'CA', name: 'Canada', flag: '🇨🇦', dialCode: '+1' },
  { code: 'CN', name: 'Chine', flag: '🇨🇳', dialCode: '+86' },
  { code: 'TW', name: 'Taïwan', flag: '🇹🇼', dialCode: '+886' },
  { code: 'JP', name: 'Japon', flag: '🇯🇵', dialCode: '+81' },
  { code: 'KR', name: 'Corée du Sud', flag: '🇰🇷', dialCode: '+82' },
  { code: 'TR', name: 'Turquie', flag: '🇹🇷', dialCode: '+90' },
  { code: 'IN', name: 'Inde', flag: '🇮🇳', dialCode: '+91' },
  { code: 'AE', name: 'Émirats arabes unis', flag: '🇦🇪', dialCode: '+971' },
]

const COUNTRY_MAP = new Map<string, CountryInfo>(
  COUNTRY_OPTIONS.map((entry) => [entry.code, entry]),
)

const DIAL_CODE_ENTRIES = COUNTRY_OPTIONS.filter((entry) => entry.dialCode)
  .map((entry) => ({ digits: entry.dialCode!.replace(/\D/g, ''), info: entry }))
  .sort((a, b) => b.digits.length - a.digits.length)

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

export function resolveRegionalInfo(
  rawCountryCode?: string | null,
  rawPhoneOrWhatsapp?: string | null,
  rawDialCode?: string | null,
): CountryInfo {
  const fromCode = resolveCountryInfo(rawCountryCode)
  if (fromCode) {
    return {
      ...fromCode,
      dialCode: rawDialCode?.trim() || fromCode.dialCode,
    }
  }

  const digits = (rawPhoneOrWhatsapp ?? '').replace(/\D/g, '')
  if (digits.length > 0) {
    const match = DIAL_CODE_ENTRIES.find((entry) => digits.startsWith(entry.digits))
    if (match) return match.info
  }

  return COUNTRY_MAP.get('BF')!
}
