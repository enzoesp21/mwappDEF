'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertCircle, Check, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { cuandoSeTildo, tareasDeLaMesa, type TareaMesa, type Tilde } from '@/lib/eventos'
import { tildarEventoAction } from '@/app/actions/eventos'

interface Props {
  eventoId: string
  tareas: TareaMesa[]
  tildes: Tilde[]
  /** Nombre de quien tildó, por id. */
  nombres: Record<string, string>
  userId: string
}

/**
 * Quién ya leyó una mesa personalizada y sabe qué tiene que hacer (Enzo,
 * 02/12): una fila por tarea (Paz la reserva, Bruno las bebidas...). Cada uno
 * tilda solo la suya; la base lo vuelve a frenar.
 */
export default function TildesMesa({ eventoId, tareas, tildes: tildesIniciales, nombres, userId }: Props) {
  const router = useRouter()
  // Lo tildado acá se ve al instante; lo que llega del servidor lo reemplaza al refrescar.
  const [cambios, setCambios] = useState<Record<string, boolean>>({})
  const [guardando, setGuardando] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => setCambios({}), [tildesIniciales])

  const estado = tareasDeLaMesa(eventoId, tareas, tildesIniciales, userId).map((e) => {
    const cambio = cambios[e.tarea.clave]
    if (cambio === undefined) return e
    return {
      ...e,
      tilde: cambio ? (e.tilde ?? { eventoId, tarea: e.tarea.clave, hechoPor: userId, hechoEn: new Date().toISOString() }) : null,
    }
  })
  const listas = estado.filter((e) => e.tilde).length

  async function tildar(clave: string, listo: boolean) {
    setError(null)
    setGuardando(clave)
    setCambios((c) => ({ ...c, [clave]: listo }))
    const r = await tildarEventoAction(eventoId, clave, listo)
    setGuardando(null)
    if (!r.ok) {
      setError(r.error)
      setCambios((c) => {
        const { [clave]: _, ...resto } = c
        return resto
      })
      return
    }
    router.refresh()
  }

  return (
    <div className="mt-3 border-t border-brand-border/70 pt-2.5">
      <p className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-muted">
        <span>¿Ya la leyeron?</span>
        <span className={cn('normal-case tracking-normal text-xs', listas === estado.length ? 'text-brand-success' : 'text-brand-text')}>
          {listas} de {estado.length} listos
        </span>
      </p>
      <ul className="mt-1.5 space-y-1">
        {estado.map(({ tarea, tilde, esMia }) => (
          <li
            key={tarea.clave}
            className={cn(
              'flex items-start gap-2 rounded-lg px-2 py-1.5',
              esMia && !tilde ? 'bg-amber-50 border border-amber-200' : esMia ? 'bg-brand-accent/5' : ''
            )}
          >
            <span
              aria-hidden
              className={cn(
                'mt-0.5 w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0 border',
                tilde ? 'bg-brand-success border-brand-success text-white' : 'border-brand-border bg-brand-card'
              )}
            >
              {tilde && <Check className="w-3 h-3" strokeWidth={3} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-brand-text leading-snug">
                <span className="font-semibold">{tarea.encargado}</span> · {tarea.tarea}
              </span>
              <span className={cn('block text-[11px]', tilde ? 'text-brand-muted' : esMia ? 'text-amber-800 font-medium' : 'text-brand-muted')}>
                {tilde
                  ? `Listo · ${nombres[tilde.hechoPor] || (tilde.hechoPor === userId ? 'vos' : tarea.encargado)}${
                      cuandoSeTildo(tilde.hechoEn) ? ', ' + cuandoSeTildo(tilde.hechoEn) : ''
                    }`
                  : esMia
                    ? 'Te falta tildarla'
                    : 'Todavía no la tildó'}
              </span>
            </span>
            {esMia &&
              (tilde ? (
                <button
                  type="button"
                  onClick={() => tildar(tarea.clave, false)}
                  disabled={guardando !== null}
                  className="flex-shrink-0 px-2 py-1 rounded-lg text-[11px] font-medium text-brand-muted hover:text-brand-error cursor-pointer disabled:opacity-50 min-h-[32px]"
                >
                  {guardando === tarea.clave ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Destildar'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => tildar(tarea.clave, true)}
                  disabled={guardando !== null}
                  className="flex-shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-full bg-brand-accent text-white text-[11px] font-semibold uppercase tracking-[0.08em] hover:bg-brand-accent-hover cursor-pointer disabled:opacity-50 min-h-[36px]"
                >
                  {guardando === tarea.clave ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  Leído
                </button>
              ))}
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="mt-1.5 flex items-start gap-1.5 text-xs text-brand-error">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {error}
        </p>
      )}
      <p className="mt-1.5 text-[10px] text-brand-muted leading-relaxed">
        Si cambian la fecha, la hora, los pax, el salón o el menú, las tildes se borran para volver a leerla.
      </p>
    </div>
  )
}
