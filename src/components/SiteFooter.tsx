import type { StorefrontPage } from '../types/publicSpaces'

interface SiteFooterProps {
  onNavigate?: (page: StorefrontPage) => void
}

export default function SiteFooter(_props: SiteFooterProps) {
  return (
    <footer className="border-t border-[#E6DEC8] bg-[#FFFFFF]">
      <div className="mx-auto flex max-w-7xl items-center justify-center px-4 py-4 sm:px-6 lg:px-8">
        <p className="text-xs font-medium tracking-wide text-stone-500">
          ELECTRO-MEN
        </p>
      </div>
    </footer>
  )
}
