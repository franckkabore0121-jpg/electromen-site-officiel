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

