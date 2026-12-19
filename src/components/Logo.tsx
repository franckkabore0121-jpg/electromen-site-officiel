import { useState } from 'react'

interface LogoProps {
  className?: string
}

export default function Logo({ className = '' }: LogoProps) {
  const [hasLogo, setHasLogo] = useState(true)

  return (
    <span className={`inline-flex shrink-0 items-center ${className}`}>
      {hasLogo ? (
        <img
          src="/electromen.jpeg"
          alt=""
          aria-hidden="true"
          className="h-9 w-12 object-contain"
          onError={() => setHasLogo(false)}
        />
      ) : null}
      <span className="ml-2 whitespace-nowrap text-[15px] font-bold tracking-[0.06em] text-slate-900 sm:text-base">
        ELECTRO<span className="text-sky-600">-MEN</span>
      </span>
    </span>
  )
}
