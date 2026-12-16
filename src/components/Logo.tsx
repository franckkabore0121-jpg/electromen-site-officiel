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
          alt="ELECTRO-MEN"
          className="h-10 max-w-[190px] object-contain"
          onError={() => setHasLogo(false)}
        />
      ) : (
        <span className="flex flex-col leading-none" aria-label="ELECTRO-MEN">
          <span className="text-[17px] font-black tracking-[-0.06em] text-neutral-950">
            ELECTRO<span className="text-sky-600">-MEN</span>
          </span>
          <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.19em] text-neutral-800">
            Matériel technique
          </span>
        </span>
      )}
    </span>
  )
}
