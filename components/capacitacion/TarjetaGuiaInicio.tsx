import Link from 'next/link'
import { BookOpen, ChevronRight, Clock3 } from 'lucide-react'
import type { GuiaParaInicio } from '@/lib/guias-inicio'

/**
 * Arriba de todo en Inicio: una guía que todo el equipo tiene que hacer (la de
 * merienda, Enzo, 06/12). Queda hasta que la persona aprueba el examen; lleva
 * a la guía, que termina en el examen.
 */
export default function TarjetaGuiaInicio({ g }: { g: GuiaParaInicio }) {
  const href = '/dashboard/guides/' + g.id

  return (
    <Link
      href={href}
      className="block bg-brand-card border-2 border-brand-accent rounded-2xl p-5 space-y-4 hover:bg-brand-accent/5 transition-colors cursor-pointer"
    >
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-xl bg-brand-accent flex items-center justify-center flex-shrink-0">
          <BookOpen className="w-6 h-6 text-white" />
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-accent">
            Para todo el equipo
          </p>
          <h2 className="text-lg font-semibold text-brand-text leading-tight mt-0.5">{g.titulo}</h2>
        </div>
      </div>

      {g.estado === 'esperando' ? (
        <p className="flex items-start gap-2 text-sm text-brand-muted leading-relaxed">
          <Clock3 className="w-4 h-4 mt-0.5 flex-shrink-0 text-brand-accent" />
          Tu examen está esperando que lo corrija un encargado.
        </p>
      ) : g.estado === 'desaprobo' ? (
        <p className="text-sm text-brand-text leading-relaxed">
          Sacaste <span className="font-semibold text-brand-error">{g.nota}</span>. Se aprueba con {g.aprobarCon}:
          repasala y volvé a rendir.
        </p>
      ) : (
        <p className="text-sm text-brand-muted leading-relaxed">
          Leela entera y rendí el examen corto del final. Se aprueba con {g.aprobarCon}.
        </p>
      )}

      {g.estado !== 'esperando' && (
        <span className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-brand-accent text-white text-xs font-semibold uppercase tracking-[0.12em] min-h-[48px]">
          {g.estado === 'desaprobo' ? 'Repasar y volver a rendir' : 'Leer la guía'}
          <ChevronRight className="w-4 h-4" />
        </span>
      )}
    </Link>
  )
}
