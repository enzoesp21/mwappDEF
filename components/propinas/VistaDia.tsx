import { Banknote, Clock, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { GRUPOS, fechaConDia, horasTexto, pagoTexto, pesos } from '@/lib/propinas'
import type { DiaCompleto } from '@/lib/propinas-datos'

interface Props {
  dia: DiaCompleto
  /** Para resaltar la fila de quien mira. */
  userId: string
}

const horas = (h: number) => horasTexto(h).replace('.', ',')

/**
 * El reparto de un día, de solo lectura, para los mozos y runners. Arriba lo
 * del día (lo que vale la hora, grande) y lo que te tocó a vos; abajo cada
 * grupo (Enzo, 04/12: que dé gusto mirarlo).
 */
export default function VistaDia({ dia, userId }: Props) {
  const salon = dia.total - dia.general
  const horasEquivalentes = dia.personas.reduce(
    (s, p) => s + p.horas * (GRUPOS.find((g) => g.valor === p.grupo)?.factor ?? 1),
    0
  )
  const porHora = horasEquivalentes > 0 ? salon / horasEquivalentes : 0
  const yo = dia.personas.find((p) => p.user_id === userId)
  const fecha = fechaConDia(dia.fecha)

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-3xl p-5 text-white shadow-lg shadow-[#2f4538]/25 bg-gradient-to-br from-[#2f4538] via-[#3f5a4a] to-[#5a7a66]">
        <span aria-hidden className="absolute -top-12 -right-10 w-44 h-44 rounded-full bg-amber-300/15" />
        <div className="relative">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-200">
            {fecha.charAt(0).toUpperCase() + fecha.slice(1)}
          </p>
          <p className="mt-3 text-xs text-white/70">La hora salió</p>
          <p className="text-[2.4rem] leading-none font-semibold tracking-tight text-amber-200 tabular-nums">
            {pesos(porHora)}
          </p>

          {yo && (
            <div className="mt-4 rounded-2xl bg-white/12 border border-white/15 px-4 py-3 flex items-center gap-3">
              <Banknote className="w-5 h-5 text-amber-200 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/60">Te tocó</p>
                <p className="text-xl font-semibold tabular-nums">{pesos(yo.monto)}</p>
              </div>
              <p className="text-xs text-white/75 text-right">
                {horas(yo.horas)} h
                {yo.grupo !== 'camarero' && <> · al {GRUPOS.find((g) => g.valor === yo.grupo)?.corta}</>}
              </p>
            </div>
          )}

          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <Dato etiqueta="Total" valor={pesos(dia.total)} />
            <Dato etiqueta="General" valor={pesos(dia.general)} />
            <Dato etiqueta="Salón" valor={pesos(salon)} />
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-[11px] text-white/65">
            <Users className="w-3.5 h-3.5" />
            {dia.personas.length} {dia.personas.length === 1 ? 'persona' : 'personas'} en el reparto
          </p>
        </div>
      </section>

      {GRUPOS.map((g) => {
        const delGrupo = dia.personas
          .filter((p) => p.grupo === g.valor)
          .sort((a, b) => b.monto - a.monto)
        if (delGrupo.length === 0) return null
        return (
          <section key={g.valor} className="space-y-2">
            <h2 className="px-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-muted">
              {g.titulo} · {pesos(porHora * g.factor)} la hora
            </h2>
            <ul className="bg-brand-card border border-brand-border rounded-2xl divide-y divide-brand-border/60 overflow-hidden">
              {delGrupo.map((p) => {
                const soyYo = p.user_id === userId
                const pago = pagoTexto(p.pago, p.efectivo)
                return (
                  <li
                    key={p.nombre}
                    className={cn('flex items-center gap-3 px-4 py-3', soyYo && 'bg-amber-50/80')}
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-brand-text truncate">
                        {p.nombre}
                        {soyYo && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-amber-300 text-amber-950 text-[10px] font-bold align-middle">
                            VOS
                          </span>
                        )}
                      </p>
                      <p className="flex items-center gap-1 text-xs text-brand-muted">
                        <Clock className="w-3.5 h-3.5" />
                        {horas(p.horas)} h
                      </p>
                    </div>
                    <div className="text-right">
                      <p className={cn('font-semibold tabular-nums', soyYo ? 'text-base text-brand-accent' : 'text-sm text-brand-text')}>
                        {pesos(p.monto)}
                      </p>
                      {pago && <p className="text-[11px] font-medium text-brand-success">{pago}</p>}
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="rounded-xl bg-white/10 px-2 py-2 min-w-0">
      <p className="text-[9px] uppercase tracking-[0.14em] text-white/60 font-semibold">{etiqueta}</p>
      <p className="text-xs font-semibold tabular-nums truncate">{valor}</p>
    </div>
  )
}
