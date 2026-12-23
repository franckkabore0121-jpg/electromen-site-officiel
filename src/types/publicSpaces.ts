export type StorefrontPage = 'accueil' | 'boutiques' | 'academique' | 'investissement'

export interface Store {
  id: string
  title: string
  description: string
  product_category: string
  sort_order: number
}

export interface AcademicResource {
  id: string
  title: string
  summary: string
  subject: string
  format: string
  level: string
  duration: string
  sort_order: number
  image_url?: string | null
  price_fcfa?: number | null
  cta_url?: string | null
}

export type AcademyHeroAnimation =
  | 'gold_shimmer'
  | 'soft_float'
  | 'parallax_breath'
  | 'static'

export interface AcademySettings {
  heroImageUrl: string | null
  heroImages: string[]
  heroAnimation: AcademyHeroAnimation
  heroTitle: string | null
  heroSubtitle: string | null
  ctaLabel: string | null
  ctaUrl: string | null
  hideCta: boolean
  updatedAt: string | null
}

export interface InvestmentAxis {
  id: string
  title: string
  description: string
  signal: string
  sort_order: number
}

export interface SiteSettings {
  investmentsOpen: boolean
  investorDeepLink: string
  latestApkUrl: string | null
  updatedAt: string | null
}

