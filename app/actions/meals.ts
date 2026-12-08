'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import {
  isSignupOpen,
  mananaAbierta,
  MANANA_CUTOFF_LABEL,
  type WeekDay,
  isValidPreference,
  isValidMealType,
  SIGNUP_WINDOW_LABEL,
} from '@/lib/meals-utils'
import { comidaDeManana, esFrancoSegunHorario, francosDeLaSemana, semanaDeComida } from '@/lib/comida-datos'

export interface MealChange {
  mealDate: string
  mealType: string
  preference: string | null
}

export type SaveResult = { ok: true; saved: number } | { ok: false; error: string }

export async function saveMealSignupsAction(changes: MealChange[]): Promise<SaveResult> {
  if (changes.length === 0) return { ok: true, saved: 0 }

  const supabase = await createClient()
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session) return { ok: false, error: 'Se cerró tu sesión. Volvé a iniciar sesión e intentá de nuevo.' }

  // Dos ventanas (Enzo): el sábado y el domingo hasta las 21, la semana que
  // viene; y todos los días hasta las 21, lo de mañana (08/12).
  const ahora = Date.now()
  const [{ data: yo }, semana, manana] = await Promise.all([
    supabase.from('profiles').select('full_name').eq('id', session.user.id).single(),
    isSignupOpen() ? semanaDeComida(supabase) : Promise.resolve([] as WeekDay[]),
    mananaAbierta(ahora) ? comidaDeManana(supabase, ahora) : Promise.resolve(null),
  ])
  const nombre = (yo?.full_name as string) ?? ''
  const abiertos = [...(manana ? [manana] : []), ...semana]
  if (abiertos.length === 0) {
    return {
      ok: false,
      error:
        'Ahora está cerrado. La semana que viene se elige ' +
        SIGNUP_WINDOW_LABEL +
        ', y lo de mañana, ' +
        MANANA_CUTOFF_LABEL +
        '.',
    }
  }
  const allowed = new Map(abiertos.map((d) => [d.date, d.meals as string[]]))

  for (const c of changes) {
    const meals = allowed.get(c.mealDate)
    if (!meals) return { ok: false, error: 'Ese día ya no se puede cambiar (o todavía no se abrió).' }
    if (!isValidMealType(c.mealType) || !meals.includes(c.mealType)) {
      return { ok: false, error: 'Ese día no tiene ese tipo de comida.' }
    }
    if (c.preference !== null && !isValidPreference(c.preference)) {
      return { ok: false, error: 'Opción de menú inválida.' }
    }
  }

  // Los días de franco del horario publicado no se eligen: ese día no viene (Enzo, 04/12).
  const [francos, mananaFranco] = await Promise.all([
    semana.length > 0 ? francosDeLaSemana(supabase, nombre, semana) : Promise.resolve(new Set<string>()),
    manana ? esFrancoSegunHorario(supabase, nombre, manana.date) : Promise.resolve(false),
  ])
  if (manana && mananaFranco) francos.add(manana.date)
  if (changes.some((c) => francos.has(c.mealDate) && c.preference !== null && c.preference !== 'no')) {
    return { ok: false, error: 'Uno de los días es franco según el horario: ese día no se elige comida.' }
  }

  const toUpsert = changes
    .filter((c) => c.preference !== null)
    .map((c) => ({
      user_id: session.user.id,
      meal_date: c.mealDate,
      meal_type: c.mealType,
      preference: c.preference as string,
      updated_at: new Date().toISOString(),
    }))

  if (toUpsert.length > 0) {
    const { error } = await supabase
      .from('meal_signups')
      .upsert(toUpsert, { onConflict: 'user_id,meal_date,meal_type' })
    if (error) return { ok: false, error: 'No se pudo guardar: ' + error.message }
  }

  for (const c of changes.filter((x) => x.preference === null)) {
    const { error } = await supabase
      .from('meal_signups')
      .delete()
      .eq('user_id', session.user.id)
      .eq('meal_date', c.mealDate)
      .eq('meal_type', c.mealType)
    if (error) return { ok: false, error: 'No se pudo borrar una opción: ' + error.message }
  }

  revalidatePath('/dashboard/comida')
  revalidatePath('/admin/comida')
  // Inicio cuenta las que faltan: sin esto seguía diciendo "te faltan" un rato.
  revalidatePath('/dashboard')
  return { ok: true, saved: changes.length }
}
