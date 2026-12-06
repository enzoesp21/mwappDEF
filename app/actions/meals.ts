'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import {
  isSignupOpen,
  isValidPreference,
  isValidMealType,
  SIGNUP_WINDOW_LABEL,
} from '@/lib/meals-utils'
import { francosDeLaSemana, semanaDeComida } from '@/lib/comida-datos'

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

  if (!isSignupOpen()) {
    return {
      ok: false,
      error: 'La comida de la semana que viene se elige ' + SIGNUP_WINDOW_LABEL + '. Ahora está cerrada.',
    }
  }

  // La cena, los días que el horario dice que hay noche (Enzo, 06/12).
  const weekDays = await semanaDeComida(supabase)
  const allowed = new Map(weekDays.map((d) => [d.date, d.meals as string[]]))

  for (const c of changes) {
    const meals = allowed.get(c.mealDate)
    if (!meals) return { ok: false, error: 'Uno de los días no corresponde a la semana que viene.' }
    if (!isValidMealType(c.mealType) || !meals.includes(c.mealType)) {
      return { ok: false, error: 'Ese día no tiene ese tipo de comida.' }
    }
    if (c.preference !== null && !isValidPreference(c.preference)) {
      return { ok: false, error: 'Opción de menú inválida.' }
    }
  }

  // Los días de franco del horario publicado no se eligen: ese día no viene (Enzo, 04/12).
  const { data: yo } = await supabase.from('profiles').select('full_name').eq('id', session.user.id).single()
  const francos = await francosDeLaSemana(supabase, (yo?.full_name as string) ?? '', weekDays)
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
