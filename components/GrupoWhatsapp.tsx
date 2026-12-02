'use client'

import { useEffect, useState } from 'react'
import { Check, MessageCircle } from 'lucide-react'

/**
 * Los grupos de WhatsApp del personal (Enzo, 02/12: que los nuevos se unan
 * directamente). Los links son los de invitación, sin lo que agrega WhatsApp
 * al compartirlos. Si cambia un link, se cambia acá.
 */
export const GRUPOS_WHATSAPP = {
  /** Todo el personal. */
  personal: {
    clave: 'mw_grupo_whatsapp',
    titulo: 'grupo del personal',
    detalle: '"Pergamino del Mar": ahí van los avisos del equipo.',
    link: 'https://chat.whatsapp.com/H3iP9s1nlhlG0wYiGKBdep',
  },
  /** Solo el puesto Mozos ("Mozos y Runners"). */
  mozos: {
    clave: 'mw_grupo_whatsapp_mozos',
    titulo: 'grupo de mozos',
    detalle: 'El de mozos y runners.',
    link: 'https://chat.whatsapp.com/Cpqhle0rI813rnOCzYwu9S',
  },
} as const

export type GrupoWhatsappClave = keyof typeof GRUPOS_WHATSAPP

interface Props {
  grupo: GrupoWhatsappClave
  /**
   * En Inicio va arriba hasta que toca "Unirme" o "Ya estoy unido" (queda en
   * el teléfono). En Perfil está siempre, para volver a encontrar el link.
   */
  enInicio?: boolean
}

export default function GrupoWhatsapp({ grupo, enInicio = false }: Props) {
  const g = GRUPOS_WHATSAPP[grupo]
  // En Inicio arranca oculta hasta leer el teléfono: así no aparece y desaparece al toque.
  const [visible, setVisible] = useState(!enInicio)

  useEffect(() => {
    if (!enInicio) return
    try {
      if (localStorage.getItem(g.clave) === '1') return
    } catch {
      // Modo privado: si no se puede leer, se muestra igual.
    }
    setVisible(true)
  }, [enInicio, g.clave])

  function yaEsta() {
    try {
      localStorage.setItem(g.clave, '1')
    } catch {
      // Si no se puede guardar, se cierra igual por esta vez.
    }
    if (enInicio) setVisible(false)
  }

  if (!visible) return null

  return (
    <div className="bg-brand-card border border-emerald-600/30 rounded-2xl p-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-emerald-600/10 flex items-center justify-center flex-shrink-0">
          <MessageCircle className="w-5 h-5 text-emerald-700" />
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <p className="font-semibold text-brand-text text-sm leading-tight">
              {enInicio ? `Unite al ${g.titulo} de WhatsApp` : `WhatsApp: ${g.titulo}`}
            </p>
            <p className="text-brand-muted text-xs leading-relaxed mt-0.5">
              {g.detalle} Tocá y entrás directo.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <a
              href={g.link}
              target="_blank"
              rel="noopener noreferrer"
              onClick={yaEsta}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-full bg-emerald-700 text-white font-semibold text-sm uppercase tracking-[0.1em] hover:bg-emerald-800 transition-colors min-h-[44px]"
            >
              <MessageCircle className="w-4 h-4" />
              Unirme al grupo
            </a>
            {enInicio && (
              <button
                type="button"
                onClick={yaEsta}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-full border border-brand-border text-brand-text text-sm font-medium hover:border-emerald-600/50 cursor-pointer min-h-[44px]"
              >
                <Check className="w-4 h-4" />
                Ya estoy unido
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
