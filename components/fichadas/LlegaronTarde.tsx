import { Clock3 } from 'lucide-react'
import NombreConHorario from '@/components/fichadas/NombreConHorario'
import { TARDE_DESDE_MIN, textoDemora, type LlegoTarde } from '@/lib/fichadas-reporte'

/**
 * Quiénes llegaron tarde hoy según el horario (Enzo, 08/12: "16 minutos o más:
 * decía 11C y cayó 11:16"). El más tarde primero.
 */
export default function LlegaronTarde({ lista }: { lista: LlegoTarde[] }) {
  if (lista.length === 0) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-brand-success font-medium">
        <Clock3 className="w-4 h-4" />
        Hoy nadie llegó tarde ({TARDE_DESDE_MIN} min o más según el horario).
      </p>
    )
  }
  return (
    <section className="bg-amber-50 border border-amber-300 rounded-2xl p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-amber-900">
        <Clock3 className="w-4 h-4" />
        Llegaron tarde hoy · {lista.length}
      </h2>
      <p className="text-[11px] text-amber-800/80 mt-0.5">
        {TARDE_DESDE_MIN} minutos o más después de la hora de entrada del horario.
      </p>
      <ul className="mt-2 divide-y divide-amber-200">
        {lista.map((p) => (
          <li key={p.userid} className="flex items-start gap-3 py-1.5">
            <div className="flex-1 min-w-0 pt-0.5 flex">
              <NombreConHorario nombre={p.nombre} entrada={`${p.debia} (${p.celda})`} debajo={p.sector} />
            </div>
            <div className="text-right flex-shrink-0">
              <p className="text-sm font-semibold text-amber-900 tabular-nums">+{textoDemora(p.minutos)}</p>
              <p className="text-[11px] text-amber-800/80 tabular-nums">
                entró {p.entro} · horario {p.debia} ({p.celda})
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
