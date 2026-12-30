import {
  ChevronDown,
  Clock,
  MapPin,
  MessageCircle,
  PackageCheck,
  ShieldCheck,
} from 'lucide-react'
import type { SiteSettings, Store } from '../types/publicSpaces'

interface InfoSectionProps {
  siteSettings: SiteSettings | null
  stores: Store[]
}

const DEFAULT_WHATSAPP = '22650656417'
const DEFAULT_LOCATION = 'Ouagadougou, Burkina Faso'
const DEFAULT_HOURS = 'Lun – Sam · 08h00 – 18h30'

function sanitizeDigits(raw?: string | null): string {
  const digits = (raw ?? '').replace(/\D/g, '')
  return digits.length >= 8 && digits.length <= 15 ? digits : ''
}

function formatDisplayPhone(digits: string): string {
  if (digits.startsWith('226') && digits.length === 11) {
    return `+226 ${digits.slice(3, 5)} ${digits.slice(5, 7)} ${digits.slice(7, 9)} ${digits.slice(9, 11)}`
  }
  return `+${digits}`
}

function YouTubeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0 fill-current" aria-hidden="true">
      <path d="M23.5 6.2a3.02 3.02 0 0 0-2.12-2.14C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.51A3.02 3.02 0 0 0 .5 6.2C0 8.09 0 12 0 12s0 3.91.5 5.8a3.02 3.02 0 0 0 2.12 2.14c1.88.51 9.38.51 9.38.51s7.5 0 9.38-.51a3.02 3.02 0 0 0 2.12-2.14C24 15.91 24 12 24 12s0-3.91-.5-5.8ZM9.6 15.6V8.4l6.24 3.6-6.24 3.6Z" />
    </svg>
  )
}

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0 fill-current" aria-hidden="true">
      <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.52 1.49-3.91 3.78-3.91 1.1 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.78-1.63 1.57v1.88h2.78l-.45 2.91h-2.33V22c4.78-.76 8.43-4.92 8.43-9.94Z" />
    </svg>
  )
}

function TikTokIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0 fill-current" aria-hidden="true">
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.81a8.18 8.18 0 0 0 4.76 1.52V6.89a4.85 4.85 0 0 1-1-.2Z" />
    </svg>
  )
}

export default function InfoSection({ siteSettings, stores }: InfoSectionProps) {
  const manualStorePhone =
    stores
      .map((store) => sanitizeDigits(store.whatsapp || store.phone))
      .find(Boolean) ?? ''
  const contactDigits =
    sanitizeDigits(siteSettings?.contactWhatsapp) || manualStorePhone || DEFAULT_WHATSAPP
  const displayPhone = formatDisplayPhone(contactDigits)
  const location = siteSettings?.contactLocation?.trim() || DEFAULT_LOCATION
  const hours = siteSettings?.contactHours?.trim() || DEFAULT_HOURS

  const socialLinks = [
    siteSettings?.youtubeUrl
      ? {
          id: 'youtube',
          label: 'YouTube',
          href: siteSettings.youtubeUrl,
          icon: YouTubeIcon,
        }
      : null,
    siteSettings?.facebookUrl
      ? {
          id: 'facebook',
          label: 'Facebook',
          href: siteSettings.facebookUrl,
          icon: FacebookIcon,
        }
      : null,
    siteSettings?.tiktokUrl
      ? {
          id: 'tiktok',
          label: 'TikTok',
          href: siteSettings.tiktokUrl,
          icon: TikTokIcon,
        }
      : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null)

  return (
    <section
      id="informations"
      aria-label="Informations pratiques"
      className="border-t border-[#EAE7DF] bg-white/80"
    >
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-4 w-[3px] shrink-0 rounded-full bg-gradient-to-b from-[#F3D06B] to-[#D4AF37]"
            />
            <h2 className="text-base font-bold tracking-tight text-[#1C1917] sm:text-lg">
              Informations &amp; assistance
            </h2>
          </div>

          {socialLinks.length > 0 && (
            <div className="flex flex-wrap items-center gap-2" aria-label="Réseaux sociaux">
              {socialLinks.map(({ id, label, href, icon: Icon }) => (
                <a
                  key={id}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Suivre sur ${label}`}
                  className="btn-social-pill inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium text-[#2C2518]"
                >
                  <Icon />
                  <span>{label}</span>
                </a>
              ))}
            </div>
          )}
        </div>

        {/* 3 crisp summary cards */}
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          <div className="rounded-[16px] border border-[#EAE7DF] bg-[#FCFCFB] p-4">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.06em] text-[#7A6126]">
              <MapPin size={14} className="shrink-0 text-[#C8962E]" />
              <span>Contact &amp; localisation</span>
            </h3>
            <ul className="mt-3 space-y-2 text-[12.5px] leading-snug text-stone-700">
              <li>
                <a
                  href={`https://wa.me/${contactDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-mono text-[12.5px] font-semibold text-[#165E37] transition-colors hover:underline"
                >
                  <MessageCircle size={14} className="shrink-0" />
                  <span>{displayPhone}</span>
                </a>
              </li>
              <li className="flex items-start gap-1.5 text-stone-600">
                <MapPin size={13} className="mt-0.5 shrink-0 text-stone-400" />
                <span>{location}</span>
              </li>
              <li className="flex items-start gap-1.5 text-stone-600">
                <Clock size={13} className="mt-0.5 shrink-0 text-stone-400" />
                <span>{hours}</span>
              </li>
            </ul>
          </div>

          <div className="rounded-[16px] border border-[#EAE7DF] bg-[#FCFCFB] p-4">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.06em] text-[#7A6126]">
              <PackageCheck size={14} className="shrink-0 text-[#C8962E]" />
              <span>Commander &amp; livraison</span>
            </h3>
            <ul className="mt-3 space-y-1.5 text-[12.5px] leading-relaxed text-stone-600">
              <li>• Sélectionnez vos articles via le panier ou le bouton d’achat du produit.</li>
              <li>• Confirmation rapide de disponibilité et du total sur WhatsApp.</li>
              <li>• Retrait sur place à Ouagadougou ou livraison selon la zone.</li>
            </ul>
          </div>

          <div className="rounded-[16px] border border-[#EAE7DF] bg-[#FCFCFB] p-4">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.06em] text-[#7A6126]">
              <ShieldCheck size={14} className="shrink-0 text-[#C8962E]" />
              <span>Garantie, retours &amp; SAV</span>
            </h3>
            <ul className="mt-3 space-y-1.5 text-[12.5px] leading-relaxed text-stone-600">
              <li>• Contrôle visuel et fonctionnel effectué avant remise ou expédition.</li>
              <li>• Échange ou retour étudié selon l’état du produit et le délai convenu.</li>
              <li>• Assistance technique après achat via le contact de la boutique.</li>
            </ul>
          </div>
        </div>

        {/* Discreet expandable sections to keep the page uncluttered */}
        <div className="mt-4 divide-y divide-[#EAE7DF] overflow-hidden rounded-[16px] border border-[#EAE7DF] bg-[#FCFCFB]">
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[13px] font-semibold text-[#1C1917] transition-colors hover:bg-[#FCF9F0] [&::-webkit-details-marker]:hidden">
              <span>À propos d’ELECTRO-MEN</span>
              <ChevronDown
                size={15}
                className="shrink-0 text-stone-400 transition-transform duration-200 group-open:rotate-180 group-open:text-[#7A6126]"
              />
            </summary>
            <p className="px-4 pb-3.5 text-[12.5px] leading-relaxed text-stone-600">
              ELECTRO-MEN réunit trois boutiques spécialisées — Électronique, Électrotechnique et
              Informatique — ainsi qu’un espace Académie dédié aux ressources et formations
              pratiques à Ouagadougou.
            </p>
          </details>

          <details className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[13px] font-semibold text-[#1C1917] transition-colors hover:bg-[#FCF9F0] [&::-webkit-details-marker]:hidden">
              <span>Questions fréquentes (FAQ)</span>
              <ChevronDown
                size={15}
                className="shrink-0 text-stone-400 transition-transform duration-200 group-open:rotate-180 group-open:text-[#7A6126]"
              />
            </summary>
            <div className="space-y-2 px-4 pb-3.5 text-[12.5px] leading-relaxed text-stone-600">
              <p>
                <strong className="font-semibold text-[#1C1917]">Comment payer ?</strong> Le mode de
                règlement est confirmé avec la boutique au moment de la validation WhatsApp ou au
                retrait.
              </p>
              <p>
                <strong className="font-semibold text-[#1C1917]">Quels sont les délais ?</strong>{' '}
                Les articles présents en magasin sont disponibles rapidement ; pour les demandes
                spécifiques, le délai est communiqué avant confirmation.
              </p>
              <p>
                <strong className="font-semibold text-[#1C1917]">Besoin d’un conseil ?</strong>{' '}
                Contactez directement le numéro de la boutique concernée depuis sa fiche produit.
              </p>
            </div>
          </details>

          <details className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[13px] font-semibold text-[#1C1917] transition-colors hover:bg-[#FCF9F0] [&::-webkit-details-marker]:hidden">
              <span>Mentions légales &amp; confidentialité</span>
              <ChevronDown
                size={15}
                className="shrink-0 text-stone-400 transition-transform duration-200 group-open:rotate-180 group-open:text-[#7A6126]"
              />
            </summary>
            <p className="px-4 pb-3.5 text-[12.5px] leading-relaxed text-stone-600">
              Le panier et les consultations récentes sont enregistrés localement sur votre
              appareil. Les informations saisies lors d’une demande (nom, téléphone, ville) sont
              utilisées uniquement pour le traitement de votre commande et le suivi client, sans
              revente à des tiers.
            </p>
          </details>
        </div>
      </div>
    </section>
  )
}
