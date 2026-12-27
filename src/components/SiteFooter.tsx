import type { StorefrontPage } from '../types/publicSpaces'

interface SiteFooterProps {
  onNavigate?: (page: StorefrontPage) => void
}

export default function SiteFooter(_props: SiteFooterProps) {
  return (
    <footer className="border-t border-[#EAE7DF] bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-center px-4 pb-24 pt-4 text-center text-[11px] text-stone-400 sm:px-6 lg:px-8">
        <span>Ouagadougou, Burkina Faso</span>
      </div>
    </footer>
  )
}

