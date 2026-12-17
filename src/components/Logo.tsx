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
          className="h-10 w-14 object-contain"
          onError={() => setHasLogo(false)}
        />
      ) : null}
      <span className="ml-2 whitespace-nowrap text-[15px] font-bold tracking-[0.08em] text-slate-950 sm:text-base">
        ELECTRO<span className="text-gold-metallic">-MEN</span>
      </span>
    </span>
  )
}
