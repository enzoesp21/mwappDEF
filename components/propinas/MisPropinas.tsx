import { Banknote, Clock, Sparkles, Star } from 'lucide-react'
import { cn } from '@/lib/utils'
import { GRUPOS, fechaConDia, horasTexto, pagoTexto, pesos } from '@/lib/propinas'
import type { MiPropina } from '@/lib/propinas-datos'

interface Props {
  propinas: MiPropina[]
  /** "2026-09" del mes en curso, para el total del mes. */
  mes: string
}

const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]
const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

const nombreMes = (m: string) => MESES[Number(m.slice(5, 7)) - 1]
const horas = (h: number) => horasTexto(h).replace('.', ',')
const suma = (l: MiPropina[]) => l.reduce((t, p) => t + p.monto, 0)

/** El mes anterior a "2026-12": "2026-11". */
function mesAnterior(m: string): string {
  const [a, n] = m.split('-').map(Number)
  return n === 1 ? `${a - 1}-12` : `${a}-${String(n - 1).padStart(2, '0')}`
}

/**
 * Lo que le tocó a la persona logueada. Nunca lo de los demás. Pensado para
 * que dé gusto mirarlo (Enzo, 04/12: "que sientan placer al verlo"): el mes
 * grande en dorado, los últimos días en barras y cada día con lo suyo.
 */
export default function MisPropinas({ propinas, mes }: Props) {
  if (propinas.length === 0) {
    return (
      <div className="bg-brand-card border border-brand-border rounded-2xl p-8 text-center space-y-2">
        <Banknote className="w-9 h-9 text-brand-muted mx-auto" />
        <p className="text-brand-text font-medium">Todavía no tenés propinas cargadas</p>
        <p className="text-brand-muted text-sm leading-relaxed">
          El cajero las carga al día siguiente. Si trabajaste y no te aparecen, avisale: puede que tu
          nombre esté escrito distinto que en tu usuario.
        </p>
      </div>
    )
  }

  const delMes = propinas.filter((p) => p.fecha.startsWith(mes))
  const totalMes = suma(delMes)
  const horasMes = delMes.reduce((s, p) => s + p.horas, 0)
  const promedio = delMes.length > 0 ? totalMes / delMes.length : 0
  const anterior = mesAnterior(mes)
  const totalAnterior = suma(propinas.filter((p) => p.fecha.startsWith(anterior)))

  // Las barras: los últimos 14 días cargados, del más viejo al más nuevo.
  const ultimos = propinas.slice(0, 14).reverse()
  const maximo = Math.max(...ultimos.map((p) => p.monto), 1)

  // La lista, agrupada por mes, con el mejor día de cada mes marcado.
  const meses = Array.from(new Set(propinas.map((p) => p.fecha.slice(0, 7))))

  return (
    <div className="space-y-5">
      {/* El mes, grande */}
      <section className="relative overflow-hidden rounded-3xl p-5 text-white shadow-lg shadow-[#2f4538]/25 bg-gradient-to-br from-[#2f4538] via-[#3f5a4a] to-[#5a7a66]">
        <span aria-hidden className="absolute -top-12 -right-10 w-44 h-44 rounded-full bg-amber-300/15" />
        <span aria-hidden className="absolute top-24 -left-10 w-32 h-32 rounded-full bg-amber-200/10" />
        <div className="relative">
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-200">
            <Sparkles className="w-4 h-4" />
            Tus propinas de {nombreMes(mes)}
          </p>
          <p className="mt-2 text-[2.6rem] leading-none font-semibold tracking-tight text-amber-200 tabular-nums">
            {pesos(totalMes)}
          </p>
          <p className="mt-2 text-xs text-white/80">
            {delMes.length} {delMes.length === 1 ? 'día' : 'días'} · {horas(horasMes)} h
            {delMes.length > 0 && <> · {pesos(promedio)} por día</>}
          </p>
          {totalAnterior > 0 && (
            <p className="mt-0.5 text-[11px] text-white/60">
              En {nombreMes(anterior)}: {pesos(totalAnterior)}
            </p>
          )}

          {ultimos.length > 1 && (
            <div className="mt-5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/55 mb-2">
                Tus últimos {ultimos.length} días
              </p>
              <div className="flex items-end gap-1 h-20" aria-hidden>
                {ultimos.map((p, i) => {
                  const ultimo = i === ultimos.length - 1
                  return (
                    <div key={p.fecha} className="flex-1 flex flex-col items-center justify-end h-full min-w-0">
                      <div
                        className={cn('w-full rounded-t-md', ultimo ? 'bg-amber-300' : 'bg-amber-200/45')}
                        style={{ height: `${Math.max(8, (p.monto / maximo) * 100)}%` }}
                      />
                      <span className={cn('mt-1 text-[9px] tabular-nums', ultimo ? 'text-amber-200 font-bold' : 'text-white/50')}>
                        {Number(p.fecha.slice(8))}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Día por día, por mes */}
      {meses.map((m) => {
        const lista = propinas.filter((p) => p.fecha.startsWith(m))
        const mejor = lista.length > 1 ? lista.reduce((a, b) => (b.monto > a.monto ? b : a)) : null
        return (
          <section key={m} className="space-y-2">
            <div className="flex items-baseline justify-between px-1">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-muted">
                {nombreMes(m)}
              </h2>
              <p className="text-sm font-semibold text-brand-accent tabular-nums">{pesos(suma(lista))}</p>
            </div>
            <ul className="bg-brand-card border border-brand-border rounded-2xl divide-y divide-brand-border/60 overflow-hidden">
              {lista.map((p) => {
                const grupo = GRUPOS.find((g) => g.valor === p.grupo)
                const pago = pagoTexto(p.pago, p.efectivo)
                const esMejor = mejor?.fecha === p.fecha
                const dia = new Date(p.fecha + 'T12:00:00Z').getUTCDay()
                return (
                  <li key={p.fecha} className={cn('flex items-center gap-3 px-3.5 py-3', esMejor && 'bg-amber-50/70')}>
                    <div
                      className={cn(
                        'w-12 h-12 rounded-2xl flex flex-col items-center justify-center flex-shrink-0',
                        esMejor ? 'bg-amber-200/70 text-amber-900' : 'bg-brand-accent/10 text-brand-accent'
                      )}
                    >
                      <span className="text-[10px] font-semibold uppercase leading-none">{DIAS_CORTOS[dia]}</span>
                      <span className="text-lg font-semibold leading-tight tabular-nums">{Number(p.fecha.slice(8))}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="flex items-center gap-1 text-xs text-brand-muted">
                        <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                        {horas(p.horas)} h · {pesos(p.porHora)} la hora
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        {p.grupo !== 'camarero' && grupo && (
                          <span className="px-1.5 py-px rounded-full border border-brand-border text-[10px] font-semibold text-brand-muted">
                            al {grupo.corta}
                          </span>
                        )}
                        {esMejor && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-px rounded-full bg-amber-200/80 text-[10px] font-semibold text-amber-900">
                            <Star className="w-3 h-3" />
                            Tu mejor día
                          </span>
                        )}
                        <span className="sr-only">{fechaConDia(p.fecha)}</span>
                      </p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-base font-semibold text-brand-text tabular-nums">{pesos(p.monto)}</p>
                      {/* Sin forma de pago no se dice "sin pagar": puede que el cajero no la haya anotado. */}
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
