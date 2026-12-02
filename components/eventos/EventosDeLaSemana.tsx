import { PartyPopper } from 'lucide-react'
import { sumarDias } from '@/lib/horarios'
import type { EventoParaPersonal } from '@/lib/eventos-datos'

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

function cuando(fecha: string, hoy: string): string {
  if (fecha === hoy) return 'Hoy'
  if (fecha === sumarDias(hoy, 1)) return 'Mañana'
  const d = new Date(fecha + 'T12:00:00Z')
  return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()}/${d.getUTCMonth() + 1}`
}

/**
 * En el Horario de todo el personal: los eventos privados de la semana que se
 * está viendo, solo qué es y dónde ("Sáb 28/11 · Boda en Ala Wai"), sin pax ni
 * detalles (Enzo, 23/11: "en el horario, no en el inicio"). Sin eventos, no aparece.
 */
export default function EventosDeLaSemana({
  eventos,
  hoy,
  titulo = 'Eventos esta semana',
}: {
  eventos: EventoParaPersonal[]
  hoy: string
  titulo?: string
}) {
  if (eventos.length === 0) return null
  return (
    <section className="bg-brand-card border border-brand-border rounded-2xl p-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center flex-shrink-0">
          <PartyPopper className="w-5 h-5 text-rose-700" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-brand-text">{titulo}</p>
          <p className="text-xs text-brand-muted">Para que sepas qué hay en el salón</p>
        </div>
      </div>
      <ul className="mt-3 divide-y divide-brand-border/50">
        {eventos.map((e, i) => (
          <li key={i} className="flex items-baseline gap-3 py-2 text-sm">
            <span className="w-[76px] flex-shrink-0 text-xs font-semibold text-brand-muted tabular-nums">{cuando(e.fecha, hoy)}</span>
            <span className="min-w-0 text-brand-text">
              <span className="font-semibold">{e.que}</span> en {e.salon}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
