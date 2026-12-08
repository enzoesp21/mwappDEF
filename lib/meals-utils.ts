// 'no' = "No vengo": cuenta como contestada y no le suma a la cocina.
export type MealPreference = 'tradicional' | 'vegetariano' | 'vegano' | 'celiaco' | 'propio' | 'no'
export type MealType = 'almuerzo' | 'cena'

export interface WeekDay {
  date: string
  dayName: string
  meals: MealType[]
}

const DAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

// Argentina no aplica horario de verano, siempre UTC-3.
function nowInBuenosAires(): Date {
  return new Date(Date.now() - 3 * 60 * 60 * 1000)
}

function toISODate(d: Date): string {
  return d.toISOString().split('T')[0]
}

/**
 * Un día de la comida, con las comidas de siempre: almuerzo, y cena el viernes
 * y el sábado. Lo que dice el horario de esa semana se aplica después
 * (comidasSegunNoches).
 */
export function diaDeComida(fecha: string): WeekDay {
  const dow = new Date(fecha + 'T12:00:00Z').getUTCDay()
  const meals: MealType[] = dow === 5 || dow === 6 ? ['almuerzo', 'cena'] : ['almuerzo']
  return { date: fecha, dayName: DAY_NAMES[dow], meals }
}

/** Los 7 días de la semana que empieza ese lunes. */
export function semanaDesde(lunes: string): WeekDay[] {
  const base = Date.parse(lunes + 'T12:00:00Z')
  return Array.from({ length: 7 }, (_, i) => diaDeComida(toISODate(new Date(base + i * 86400000))))
}

export function getNextWeekDates(): WeekDay[] {
  const today = nowInBuenosAires()
  const day = today.getUTCDay()
  const daysUntilNextMonday = day === 0 ? 1 : 8 - day
  const lunes = new Date(today)
  lunes.setUTCDate(today.getUTCDate() + daysUntilNextMonday)
  return semanaDesde(toISODate(lunes))
}

/** Mañana en Argentina, "2026-12-09". */
export function mananaEnArgentina(ahora: number): string {
  return toISODate(new Date(ahora - 3 * 60 * 60 * 1000 + 86400000))
}

/**
 * Lo de mañana se anota o se cambia hasta hoy a las 21 (Enzo, 08/12: "que se
 * puedan anotar de un día para el otro"), todos los días.
 */
export function mananaAbierta(ahora: number): boolean {
  return new Date(ahora - 3 * 60 * 60 * 1000).getUTCHours() < CUTOFF_HOUR
}

export const MANANA_CUTOFF_LABEL = 'hasta las 21 del día anterior'

export function getNextWeekStart(): string {
  return getNextWeekDates()[0].date
}

export function formatWeekLabel(dateStr: string): string {
  const date = new Date(dateStr + 'T00:00:00')
  const end = new Date(date)
  end.setDate(date.getDate() + 6)
  const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }
  return date.toLocaleDateString('es-AR', opts) + ' al ' + end.toLocaleDateString('es-AR', opts)
}

// Cuándo se anotan para la semana siguiente: el sábado y el domingo hasta las
// 21 (Enzo, 04/12: "todos los sábados y domingos el personal tenga que
// anotarse"). El resto de la semana se ve, pero no se cambia. Único lugar
// donde se define.
const CUTOFF_HOUR = 21

export const SIGNUP_CUTOFF_LABEL = 'el domingo a las 21hs'
export const SIGNUP_WINDOW_LABEL = 'el sábado y el domingo hasta las 21hs'

/** Si se pueden anotar a esa hora (en milisegundos): el sábado entero y el domingo antes de las 21. */
export function inscripcionAbierta(ahora: number): boolean {
  const ba = new Date(ahora - 3 * 60 * 60 * 1000)
  const dia = ba.getUTCDay()
  return dia === 6 || (dia === 0 && ba.getUTCHours() < CUTOFF_HOUR)
}

export function isSignupOpen(): boolean {
  return inscripcionAbierta(Date.now())
}

export function isValidPreference(value: string): value is MealPreference {
  return ['tradicional', 'vegetariano', 'vegano', 'celiaco', 'propio', 'no'].includes(value)
}

export function isValidMealType(value: string): value is MealType {
  return value === 'almuerzo' || value === 'cena'
}
