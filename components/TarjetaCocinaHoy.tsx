import { ChefHat, Moon, Sun } from 'lucide-react'
import { MENUS, type CuentaComida } from '@/lib/comida-cocina'

interface Props {
  almuerzo: CuentaComida
  cena: CuentaComida | null
  /** "09:12": a qué hora se contó. */
  hora: string
  error: string | null
}

const texto = (p: string) => MENUS.find((m) => m.preferencia === p)?.texto ?? p

/**
 * Para la cocina, arriba de todo en Inicio (Enzo, 04/12: "entran a las 8 y les
 * aparece: hoy para almorzar van a ser 50"). Los anotados de hoy por menú; en
 * la cena, sin los que ya se fueron y no vuelven.
 */
export default function TarjetaCocinaHoy({ almuerzo, cena, hora, error }: Props) {
  return (
    <section className="relative overflow-hidden rounded-2xl p-5 text-white shadow-lg shadow-[#2f4538]/25 bg-gradient-to-br from-[#2f4538] via-[#3f5a4a] to-[#5a7a66]">
      <span aria-hidden className="absolute -top-10 -right-8 w-36 h-36 rounded-full bg-amber-300/15" />
      <div className="relative">
        <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-200">
          <ChefHat className="w-4 h-4" />
          Hoy en la cocina
        </p>
        {error ? (
          <p className="mt-2 text-sm text-white/85">No se pudo contar: {error}</p>
        ) : (
          <div className={cena ? 'mt-3 grid grid-cols-2 gap-3' : 'mt-3'}>
            <Bloque icono={<Sun className="w-4 h-4" />} titulo="Almuerzo" cuenta={almuerzo} />
            {cena && <Bloque icono={<Moon className="w-4 h-4" />} titulo="Cena" cuenta={cena} />}
          </div>
        )}
        <p className="mt-3 text-[10px] text-white/55">
          Los anotados en Comida, y los que no se anotaron pero trabajan según el horario o ya ficharon · contado a
          las {hora}. Tirá para abajo para actualizar.
        </p>
      </div>
    </section>
  )
}

function Bloque({ icono, titulo, cuenta }: { icono: React.ReactNode; titulo: string; cuenta: CuentaComida }) {
  // Los que no se anotaron pero comen según el horario o las fichadas (Enzo, 08/12).
  const sinAnotarse = cuenta.sinAnotarse ?? 0
  const total = cuenta.platos + sinAnotarse
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-xs text-white/75">
        {icono}
        {titulo}
      </p>
      <p className="text-4xl font-semibold tracking-tight text-amber-200 tabular-nums leading-tight">
        {total}
        <span className="ml-1.5 text-sm font-medium text-white/70">{total === 1 ? 'plato' : 'platos'}</span>
      </p>
      {cuenta.porMenu.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 text-xs text-white/85">
          {cuenta.porMenu.map((m) => (
            <li key={m.preferencia} className="flex justify-between gap-2">
              <span className="truncate">{texto(m.preferencia)}</span>
              <span className="font-semibold tabular-nums">{m.cantidad}</span>
            </li>
          ))}
        </ul>
      )}
      {sinAnotarse > 0 && (
        <p className="mt-1.5 flex justify-between gap-2 text-xs text-amber-100">
          <span className="truncate">Sin anotarse</span>
          <span className="font-semibold tabular-nums">{sinAnotarse}</span>
        </p>
      )}
      {cuenta.traen > 0 && (
        <p className="mt-1 text-[11px] text-white/60">
          {cuenta.traen} {cuenta.traen === 1 ? 'se lo trae' : 'se lo traen'}
        </p>
      )}
      {cuenta.seFueron > 0 && (
        <p className="mt-1 text-[11px] text-amber-100/90">
          {cuenta.seFueron} ya {cuenta.seFueron === 1 ? 'se fue' : 'se fueron'} y no {cuenta.seFueron === 1 ? 'vuelve' : 'vuelven'}: no {cuenta.seFueron === 1 ? 'cuenta' : 'cuentan'}
        </p>
      )}
    </div>
  )
}
