/**
 * Cuántas comidas le faltan contestar a cada uno (Enzo, 06/11: "no todos
 * están en todos los horarios").
 *
 * - Cada comida se contesta con una opción de menú o con "No vengo" ('no').
 * - Los días de franco del horario publicado de esa semana cuentan solos como
 *   "No vengo": no hace falta tocarlos, pero se pueden cambiar.
 * - Franco es lo que en la planilla dice "X", "VAC", "LIC" o "M9" (trabaja en
 *   Mirador 9). Una celda vacía no se sabe qué es: se sigue preguntando.
 *
 * Lógica pura: no lee la base ni la hora.
 */

import { diaEnLaSemana, tipoCelda, type DatosHorario, type PersonaHorario } from '@/lib/horarios'
import type { WeekDay } from '@/lib/meals-utils'

export function claveComida(fecha: string, comida: string): string {
  return fecha + '|' + comida
}

/**
 * Las fechas en que la persona tiene franco según el horario de esa semana.
 * `filas` son sus filas en el horario (puede estar en dos sectores): es
 * franco solo si no trabaja en ninguna. Sin horario o sin encontrarla, no
 * hay ninguno y se pregunta todo, como siempre.
 *
 * Si a esa semana se le sacaron el lunes y el martes porque ya estaban en la
 * anterior como días extra (finde largo), esos días se leen de la anterior
 * (`anterior`); sin ella, se pregunta.
 */
export function francosSegunHorario(
  datos: DatosHorario | null,
  filas: PersonaHorario[],
  semana: WeekDay[],
  anterior?: { datos: DatosHorario; filas: PersonaHorario[] } | null
): Set<string> {
  const francos = new Set<string>()
  if (!datos) return francos
  const esFranco = (personas: PersonaHorario[], i: number) =>
    personas.length > 0 &&
    personas.every((p) => {
      const tipo = tipoCelda(p.dias[i] ?? '')
      return tipo === 'libre' || tipo === 'vacaciones' || tipo === 'licencia' || tipo === 'otro_lugar'
    })
  semana.forEach((dia, i) => {
    if (diaEnLaSemana(datos, i)) {
      if (esFranco(filas, i)) francos.add(dia.date)
    } else if (anterior && diaEnLaSemana(anterior.datos, 7 + i)) {
      if (esFranco(anterior.filas, 7 + i)) francos.add(dia.date)
    }
  })
  return francos
}

/** Las comidas de la semana que todavía no contestó (ni eligió ni es franco). */
export function comidasSinContestar(
  semana: WeekDay[],
  contestadas: Set<string>,
  francos: Set<string>
): number {
  let faltan = 0
  for (const dia of semana) {
    if (francos.has(dia.date)) continue
    for (const comida of dia.meals) {
      if (!contestadas.has(claveComida(dia.date, comida))) faltan++
    }
  }
  return faltan
}

/**
 * La cena según el horario (Enzo, 06/12: "que SEGÚN EL HORARIO puedas
 * identificar si va a haber noche o no"): un día con servicio de noche tiene
 * almuerzo y cena; uno sin noche, solo almuerzo. `noches` trae, por fecha, lo
 * que dice el horario que tiene ese día (datos.noches). El día que no está
 * (no hay horario de esa semana) queda como estaba: viernes y sábado.
 */
export function comidasSegunNoches(semana: WeekDay[], noches: Map<string, boolean>): WeekDay[] {
  return semana.map((dia) => {
    const noche = noches.get(dia.date)
    if (noche === undefined) return dia
    return { ...dia, meals: noche ? ['almuerzo', 'cena'] : ['almuerzo'] }
  })
}
