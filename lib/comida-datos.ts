// Lo que se lee de la base para la comida semanal: los francos de cada uno
// según el horario publicado de esa semana. La lógica está en lib/comida.ts.

import type { SupabaseClient } from '@supabase/supabase-js'
import { buscarPersona, primerDia, sumarDias, validarDatos, type DatosHorario } from '@/lib/horarios'
import { misNombresDeHorario } from '@/lib/horarios-datos'
import { comidasSegunNoches, francosSegunHorario } from '@/lib/comida'
import { leerComensal, type ComensalHoy } from '@/lib/comida-cocina'
import { getNextWeekDates, type WeekDay } from '@/lib/meals-utils'

/**
 * Los días de franco de una persona en la semana de la comida, si el horario
 * de esa semana ya está publicado y se la encuentra (con la misma búsqueda
 * que su pantalla de Horario). Si algo falla, no hay ninguno: se le pregunta
 * todo, que es lo seguro (nunca le saca un plato a nadie).
 */
export async function francosDeLaSemana(
  supabase: SupabaseClient,
  nombreCompleto: string,
  semana: WeekDay[]
): Promise<Set<string>> {
  if (semana.length === 0 || !nombreCompleto.trim()) return new Set()
  const lunes = semana[0].date
  // Esta semana y la anterior: si el lunes y el martes ya se armaron allá como
  // días extra (finde largo), salen de ahí.
  const [{ data: semanas }, { data: usuarios }, propios] = await Promise.all([
    supabase
      .from('schedule_weeks')
      .select('week_start, data')
      .in('week_start', [lunes, sumarDias(lunes, -7)])
      .eq('status', 'published'),
    supabase.from('profiles').select('full_name'),
    misNombresDeHorario(supabase),
  ])
  const horario = (semanas ?? []).find((s) => s.week_start === lunes)
  if (!horario || !validarDatos(horario.data)) return new Set()
  const datos = horario.data as DatosHorario
  const otros = (usuarios ?? []).map((u) => (u.full_name as string) ?? '')
  const filasDe = (d: DatosHorario) => buscarPersona(d, nombreCompleto, otros, propios).map((f) => f.persona)
  const previa = primerDia(datos) > 0 ? (semanas ?? []).find((s) => s.week_start !== lunes) : undefined
  const anterior =
    previa && validarDatos(previa.data) ? { datos: previa.data as DatosHorario, filas: filasDe(previa.data as DatosHorario) } : null
  return francosSegunHorario(datos, filasDe(datos), semana, anterior)
}

/**
 * Lo de hoy para la cocina (RPC comida_de_hoy, add_comida_cocina.sql): una
 * fila por comida anotada, sin nombres. null si todavía no se corrió el SQL.
 */
export async function traerComidaDeHoy(
  supabase: SupabaseClient
): Promise<{ comensales: ComensalHoy[]; error: string | null } | null> {
  const { data, error } = await supabase.rpc('comida_de_hoy')
  if (error) {
    if (/comida_de_hoy/i.test(error.message) && /does not exist|schema cache|could not find/i.test(error.message)) return null
    return { comensales: [], error: error.message }
  }
  return { comensales: ((data ?? []) as Record<string, unknown>[]).map(leerComensal), error: null }
}

/**
 * Qué días de ese rango tienen servicio de noche según el horario de esa
 * semana, aunque todavía sea borrador (RPC noches_del_horario,
 * add_comida_noches_horario.sql; solo dice sí o no por día). Sin el SQL, o si
 * falla, viene vacío y la comida sigue con viernes y sábado.
 */
export async function nochesDelHorario(
  supabase: SupabaseClient,
  desde: string,
  hasta: string
): Promise<Map<string, boolean>> {
  const { data, error } = await supabase.rpc('noches_del_horario', { p_desde: desde, p_hasta: hasta })
  if (error || !Array.isArray(data)) return new Map()
  return new Map(
    (data as { fecha: string; noche: boolean }[]).map((f) => [String(f.fecha).slice(0, 10), f.noche === true])
  )
}

/** La semana que viene de la comida, con la cena los días que el horario dice que hay noche. */
export async function semanaDeComida(supabase: SupabaseClient): Promise<WeekDay[]> {
  const semana = getNextWeekDates()
  const noches = await nochesDelHorario(supabase, semana[0].date, semana[semana.length - 1].date)
  return comidasSegunNoches(semana, noches)
}
