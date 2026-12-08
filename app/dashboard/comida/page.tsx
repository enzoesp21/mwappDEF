import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Utensils, Info } from 'lucide-react'
import MealSignupForm from '@/components/MealSignupForm'
import { formatWeekLabel, isSignupOpen, mananaAbierta } from '@/lib/meals-utils'
import { menuPorFecha, semanaDelCiclo, hoyEnArgentina, platoDe } from '@/lib/menu-semanal'
import MenuDeHoy from '@/components/MenuDeHoy'
import { comidaDeManana, esFrancoSegunHorario, francosDeLaSemana, semanaDeComida } from '@/lib/comida-datos'

export const dynamic = 'force-dynamic'

export default async function ComidaPage() {
  const supabase = await createClient()
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session) redirect('/login')

  // La cena, los días que el horario de esa semana dice que hay noche (Enzo, 06/12).
  // Arriba, mañana: se anota de un día para el otro hasta las 21 (Enzo, 08/12).
  const ahora = Date.now()
  const [weekDays, manana] = await Promise.all([semanaDeComida(supabase), comidaDeManana(supabase, ahora)])
  const dias = manana ? [{ ...manana, dayName: 'Mañana · ' + manana.dayName }, ...weekDays] : weekDays
  const weekStart = weekDays[0].date
  const weekLabel = formatWeekLabel(weekStart)
  const open = isSignupOpen()
  const mananaEditable = manana !== null && mananaAbierta(ahora)
  const abiertos = [...(mananaEditable ? [manana.date] : []), ...(open ? weekDays.map((d) => d.date) : [])]

  const menu = menuPorFecha(dias.map((d) => d.date))
  const hoy = hoyEnArgentina()

  const [{ data: rows }, { data: yo }] = await Promise.all([
    supabase
      .from('meal_signups')
      .select('meal_date, meal_type, preference')
      .eq('user_id', session.user.id)
      .gte('meal_date', dias[0].date)
      .lte('meal_date', dias[dias.length - 1].date),
    supabase.from('profiles').select('full_name').eq('id', session.user.id).single(),
  ])
  // Los días de franco del horario publicado ya aparecen como "No vengo".
  const nombre = (yo?.full_name as string) ?? ''
  const [francos, mananaFranco] = await Promise.all([
    francosDeLaSemana(supabase, nombre, weekDays),
    manana ? esFrancoSegunHorario(supabase, nombre, manana.date) : Promise.resolve(false),
  ])
  if (manana && mananaFranco) francos.add(manana.date)

  const signups: Record<string, Record<string, string>> = {}
  for (const row of rows ?? []) {
    const date = row.meal_date as string
    if (!signups[date]) signups[date] = {}
    signups[date][row.meal_type as string] = row.preference as string
  }

  return (
    <div className="space-y-6 animate-slide-up">
      <div>
        <h1 className="text-2xl font-semibold text-brand-accent flex items-center gap-2">
          <Utensils className="w-6 h-6 text-brand-accent" />
          Comida Semanal
        </h1>
        <p className="text-brand-muted text-sm mt-0.5">
          Qué se cocina y qué elegís para la semana que viene.
        </p>
      </div>

      <MenuDeHoy
        fecha={hoy}
        almuerzo={platoDe(hoy, 'almuerzo')}
        cena={platoDe(hoy, 'cena')}
      />

      <div className="flex items-start gap-2.5 bg-brand-card border border-brand-border rounded-2xl px-4 py-3">
        <Info className="w-4 h-4 text-brand-accent flex-shrink-0 mt-0.5" />
        <p className="text-xs text-brand-muted leading-relaxed">
          <span className="font-semibold text-brand-text">El menú puede cambiar.</span> En
          feriados, cuando queda comida de un evento —que aprovechamos y comemos— o ante
          cualquier imprevisto, se cocina otra cosa. Lo que figura acá es lo planificado, no una
          promesa.
        </p>
      </div>

      <div>
        <h2 className="text-xs font-semibold text-brand-muted uppercase tracking-wider">
          {manana ? 'Anotate para mañana y la semana que viene' : 'Anotate para la semana que viene'}
        </h2>
        <p className="text-brand-muted text-sm mt-0.5 mb-3 leading-relaxed">
          {manana && <>Lo de mañana se anota o se cambia hasta hoy a las 21. </>}
          Semana del {weekLabel} · Menú de la Semana {semanaDelCiclo(weekDays[0].date)}. Elegí tu
          opción por día y tocá Guardar. Los días que no venís, marcá &quot;No vengo&quot;.
        </p>
        <MealSignupForm
          weekDays={dias}
          signups={signups}
          isOpen={open}
          abiertos={abiertos}
          menu={menu}
          francos={Array.from(francos)}
        />
      </div>
    </div>
  )
}
