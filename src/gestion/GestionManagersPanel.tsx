import { CheckCircle2, Lock, Shield, Smartphone } from 'lucide-react'
import {
  EXTRA_ROLE_DEFINITIONS,
  PERMISSION_DEFINITIONS,
  getRoleLabel,
} from './config'
import type { GestionPermissions } from './types'

interface GestionManagersPanelProps {
  activeRole: string
  activeEmail: string
  activeFullName: string | null
  extraRoles: string[]
  permissions: GestionPermissions
}

export default function GestionManagersPanel({
  activeRole,
  activeEmail,
  activeFullName,
  extraRoles,
  permissions,
}: GestionManagersPanelProps) {
  return (
    <div className="space-y-5">
      {/* Single-source governance notice */}
      <div className="rounded-2xl border border-[#E6D5A3] bg-[#FCF9F0] p-5 shadow-[0_6px_22px_-18px_rgba(28,25,23,0.12)]">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#D4AF37]/50 bg-white text-[#9A741B]">
            <Smartphone size={18} />
          </span>
          <div>
            <h2 className="text-sm font-bold text-[#1C1917]">
              Rôles et accès pilotés par l’administrateur principal
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#5C4718]">
              L’espace <span className="font-mono font-semibold">/gestion</span> ne crée, ne modifie et ne supprime aucun compte gestionnaire. Seul l’administrateur principal depuis l’application mobile crée les accès, ajuste les rôles/permissions et les transmet directement à cet espace.
            </p>
          </div>
        </div>
      </div>

      {/* Active manager summary */}
      <section className="rounded-2xl border border-[#EAE7DF] bg-white p-5 shadow-[0_6px_24px_-18px_rgba(28,25,23,0.12)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0EDE6] pb-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] text-[#C89B2B]">
              <Shield size={18} />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[#1C1917]">
                {activeFullName || activeEmail}
              </h3>
              <p className="text-xs text-stone-500">{activeEmail}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full border border-[#E6D5A3] bg-[#FCF9F0] px-2.5 py-1 text-[11px] font-semibold text-[#7A6126]">
              {getRoleLabel(activeRole)}
            </span>
            {extraRoles.map((roleKey) => (
              <span
                key={roleKey}
                className="rounded-full border border-[#EAE7DF] bg-[#FCFCFB] px-2.5 py-1 text-[11px] font-medium text-stone-700"
              >
                {getRoleLabel(roleKey)}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-4">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#7A6126]">
            Permissions actives sur votre session (lecture seule)
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {PERMISSION_DEFINITIONS.map((perm) => {
              const enabled = permissions[perm.key]
              return (
                <div
                  key={perm.key}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 ${
                    enabled
                      ? 'border-[#E6D5A3] bg-[#FCF9F0]/60'
                      : 'border-[#EAE7DF] bg-[#FCFCFB]'
                  }`}
                >
                  {enabled ? (
                    <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" />
                  ) : (
                    <Lock size={15} className="mt-0.5 shrink-0 text-stone-400" />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs font-semibold text-[#1C1917]">{perm.label}</p>
                      {perm.restrictedByDefault && !enabled && (
                        <span className="rounded-full border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-rose-800">
                          Restreint
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-stone-500">
                      {perm.description}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* Reference list of supported roles */}
      <section className="rounded-2xl border border-[#EAE7DF] bg-white p-5 shadow-[0_6px_24px_-18px_rgba(28,25,23,0.12)]">
        <h3 className="text-sm font-bold text-[#1C1917]">
          Rôles complémentaires synchronisés avec l’application mobile
        </h3>
        <p className="mt-1 text-xs text-stone-500">
          Les sections et boutons d’action visibles dans cet espace correspondent aux droits définis par l’administrateur principal.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {EXTRA_ROLE_DEFINITIONS.map((role) => {
            const assigned = extraRoles.includes(role.key)
            return (
              <div
                key={role.key}
                className={`rounded-xl border p-3 ${
                  assigned
                    ? 'border-[#D4AF37] bg-[#FCF9F0]'
                    : 'border-[#EAE7DF] bg-[#FCFCFB]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#1C1917]">{role.label}</p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      assigned
                        ? 'bg-[#D4AF37]/20 text-[#7A6126]'
                        : 'bg-stone-100 text-stone-500'
                    }`}
                  >
                    {assigned ? 'Attribué' : 'Non attribué'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-stone-500">{role.description}</p>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
