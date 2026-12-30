interface ProductGridSkeletonProps {
  count?: number
  className?: string
}

export function ProductCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex h-full flex-col overflow-hidden rounded-[16px] border border-[var(--em-border-pearl)] bg-white p-2.5 shadow-[0_8px_24px_-18px_rgba(26,20,7,0.12)] sm:p-3.5"
    >
      <div className="em-skeleton aspect-square w-full rounded-[12px]" />
      <div className="mt-2.5 flex flex-1 flex-col gap-2">
        <div className="em-skeleton h-3 w-1/2 rounded" />
        <div className="em-skeleton h-3.5 w-full rounded" />
        <div className="em-skeleton h-3.5 w-4/5 rounded" />
        <div className="mt-auto border-t border-[#F0ECE2] pt-2.5">
          <div className="em-skeleton h-4 w-2/3 rounded" />
          <div className="mt-2.5 flex items-center gap-1.5">
            <div className="em-skeleton h-9 flex-1 rounded-lg" />
            <div className="em-skeleton size-9 shrink-0 rounded-lg" />
          </div>
        </div>
      </div>
    </div>
  )
}

export default function ProductGridSkeleton({
  count = 8,
  className = 'grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4',
}: ProductGridSkeletonProps) {
  return (
    <div className={className} aria-busy="true" aria-label="Chargement des produits">
      {Array.from({ length: count }, (_, index) => (
        <ProductCardSkeleton key={index} />
      ))}
    </div>
  )
}
