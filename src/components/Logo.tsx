import { useState } from 'react'

interface LogoProps {
  className?: string
  bare?: boolean
}

export default function Logo({ className = '', bare = false }: LogoProps) {
  const [hasLogo, setHasLogo] = useState(true)

  return (
    <span className={`inline-flex shrink-0 items-center ${className}`}>
      {hasLogo ? (
        <img
          src="/electromen.jpeg"
          alt=""
          aria-hidden="true"
          className={
            bare
              ? 'h-9 w-11 object-contain'
              : 'h-9 w-11 rounded-md border border-[#E6BE53]/35 object-contain shadow-xs'
          }
          onError={() => setHasLogo(false)}
        />
      ) : null}
      <span className="ml-2.5 whitespace-nowrap text-[15px] font-extrabold tracking-[0.07em] sm:text-[17px]">
        <span className="bg-gradient-to-b from-[#1A1D24] via-[#414957] to-[#1A1D24] bg-clip-text text-transparent">
          ELECTRO
        </span>
        <span className="text-[#C8962E]">-</span>
        <span className="bg-gradient-to-b from-[#F2CC63] via-[#C8962E] to-[#8F6518] bg-clip-text text-transparent">
          MEN
        </span>
      </span>
    </span>
  )
}
