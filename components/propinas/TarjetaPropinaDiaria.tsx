import Link from 'next/link'
import { Banknote, ChevronRight } from 'lucide-react'
import { lunesDe, sumarDias } from '@/lib/horarios'
import { GRUPOS, fechaConDia, horasTexto, pesos } from '@/lib/propinas'
import type { MiPropina } from '@/lib/propinas-datos'

interface Props {
  /** Las propinas propias, de la más nueva a la más vieja. */
  propinas: MiPropina[]
  /** "2026-12-02", en Argentina. */
  hoy: string
}

const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]

/** "Hoy", "Ayer" o "lunes 30/11". */
function cuando(fecha: string, hoy: string): string {
  if (fecha === hoy) return 'Hoy'
  if (fecha === sumarDias(hoy, -1)) return 'Ayer'
  const texto = fechaConDia(fecha)
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/**
 * La propina de los mozos, arriba de todo en Inicio y que se note (Enzo,
 * 02/12: "para los mozos la propina es muy importante"). La última propia,
 * con las horas y el valor de la hora, y lo de la semana y el mes. Lleva al
 * reparto del salón.
 */
export default function TarjetaPropinaDiaria({ propinas, hoy }: Props) {
  const ultima = propinas[0] ?? null
  const lunes = lunesDe(hoy)
  const mes = hoy.slice(0, 7)
  const deLaSemana = propinas.filter((p) => p.fecha >= lunes && p.fecha <= hoy)
  const delMes = propinas.filter((p) => p.fecha.startsWith(mes))
  const suma = (l: MiPropina[]) => l.reduce((t, p) => t + p.monto, 0)
  const grupo = ultima ? GRUPOS.find((g) => g.valor === ultima.grupo) : undefined
  const alPorcentaje = grupo && grupo.valor !== 'camarero' ? grupo.corta : null

  return (
    <Link
      href="/dashboard/propinas"
      className="relative block overflow-hidden rounded-2xl p-5 text-white shadow-lg shadow-[#2f4538]/25 bg-gradient-to-br from-[#2f4538] via-[#3f5a4a] to-[#5a7a66] active:scale-[0.99] transition-transform"
    >
      {/* Adorno: dos círculos dorados de fondo. */}
      <span aria-hidden className="absolute -top-10 -right-8 w-36 h-36 rounded-full bg-amber-300/15" />
      <span aria-hidden className="absolute -bottom-12 -right-2 w-28 h-28 rounded-full bg-amber-200/10" />

      <div className="relative">
        <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-200">
          <Banknote className="w-4 h-4" />
          Propina diaria
        </p>

        {ultima ? (
          <>
            <p className="mt-2 text-sm text-white/80">{cuando(ultima.fecha, hoy)}</p>
            <p className="text-4xl font-semibold tracking-tight text-amber-200 tabular-nums leading-tight">
              {pesos(ultima.monto)}
            </p>
            <p className="mt-1 text-xs text-white/75">
              {horasTexto(ultima.horas).replace(".", ",")} h · {pesos(ultima.porHora)} la hora
              {alPorcentaje ? ` · al ${alPorcentaje}` : ''}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-white/10 px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/60">Esta semana</p>
                <p className="text-base font-semibold tabular-nums">{pesos(suma(deLaSemana))}</p>
                <p className="text-[10px] text-white/60">
                  {deLaSemana.length} {deLaSemana.length === 1 ? 'día' : 'días'}
                </p>
              </div>
              <div className="rounded-xl bg-white/10 px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/60">
                  En {MESES[Number(mes.slice(5, 7)) - 1]}
                </p>
                <p className="text-base font-semibold tabular-nums">{pesos(suma(delMes))}</p>
                <p className="text-[10px] text-white/60">
                  {delMes.length} {delMes.length === 1 ? 'día' : 'días'}
                </p>
              </div>
            </div>
          </>
        ) : (
          <p className="mt-2 text-sm text-white/85 leading-relaxed">
            Todavía no hay propinas tuyas cargadas. Cuando se cargue el día, aparece acá.
          </p>
        )}

        <p className="mt-4 flex items-center justify-between text-xs font-semibold uppercase tracking-[0.12em] text-amber-100">
          Ver el reparto del salón
          <ChevronRight className="w-4 h-4" />
        </p>
      </div>
    </Link>
  )
}
