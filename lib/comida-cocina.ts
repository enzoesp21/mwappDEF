// Cuántos comen hoy, para la cocina (Enzo, 04/12: "que los de cocina vean
// cuántos son para almorzar, y en la cena que no cuente a los que se fueron
// temprano"). Es puro: no lee la base ni la hora; lo de la base viene de la
// RPC comida_de_hoy (supabase/add_comida_cocina.sql).

import { inicioJornada, leerFichadas, type Fichada } from '@/lib/fichadas'
import type { MealPreference, MealType } from '@/lib/meals-utils'

export interface ComensalHoy {
  /** Una clave por persona, sin el nombre (la cocina no ve quién es). */
  persona: string
  comida: MealType
  preferencia: MealPreference
  /**
   * El horario publicado de hoy dice que se queda o vuelve a la noche ("11C"
   * un día con noche, o "+ NOCHE"). null si no se la encuentra en el horario.
   */
  vuelveNoche: boolean | null
  /** Sus fichadas de las últimas 48 h (solo para la cena), con userid = persona. */
  fichadas: Fichada[]
}

export interface CuentaComida {
  /** Los platos a cocinar: los anotados, menos "No vengo" y "Me lo traigo". */
  platos: number
  porMenu: { preferencia: MealPreference; cantidad: number }[]
  /** Los que eligieron "Me lo traigo". */
  traen: number
  /** Cena: los anotados que ya se fueron y no vuelven a la noche (no cuentan). */
  seFueron: number
}

/** El orden en que se muestran los menús. */
export const MENUS: { preferencia: MealPreference; texto: string }[] = [
  { preferencia: 'tradicional', texto: 'Tradicional' },
  { preferencia: 'vegetariano', texto: 'Vegetariano' },
  { preferencia: 'vegano', texto: 'Vegano' },
  { preferencia: 'celiaco', texto: 'Celíaco' },
]

/**
 * Si hoy ya se fue: fichó en la jornada de hoy y lo último que hizo (leído
 * como siempre, sin creerle a la tecla) fue salir. Si todavía no vino, no se
 * fue.
 */
export function seFueHoy(fichadas: Fichada[], ahora: number, desde: string): boolean {
  if (fichadas.length === 0) return false
  const hoy = Date.parse(inicioJornada(ahora))
  const leidas = leerFichadas(fichadas, [desde]).filter((f) => !f.sobra && Date.parse(f.fecha_hora) <= ahora)
  const ultima = leidas[leidas.length - 1]
  return Boolean(ultima && Date.parse(ultima.fecha_hora) >= hoy && ultima.sentido === 'salida')
}

function contar(lista: ComensalHoy[]): CuentaComida {
  const comen = lista.filter((c) => c.preferencia !== 'no' && c.preferencia !== 'propio')
  return {
    platos: comen.length,
    porMenu: MENUS.map((m) => ({
      preferencia: m.preferencia,
      cantidad: comen.filter((c) => c.preferencia === m.preferencia).length,
    })).filter((m) => m.cantidad > 0),
    traen: lista.filter((c) => c.preferencia === 'propio').length,
    seFueron: 0,
  }
}

/**
 * Lo de hoy: el almuerzo, y la cena si hay alguien anotado. En la cena no
 * cuenta quien ya se fue, salvo que el horario de hoy diga que vuelve a la
 * noche (así no se descuenta a quien corta y vuelve). Si no se la encuentra en
 * el horario, nada dice que vuelve: no cuenta.
 */
export function cuentaDeHoy(
  comensales: ComensalHoy[],
  ahora: number,
  desde: string
): { almuerzo: CuentaComida; cena: CuentaComida | null } {
  const almuerzo = contar(comensales.filter((c) => c.comida === 'almuerzo'))
  const anotadosCena = comensales.filter((c) => c.comida === 'cena')
  if (anotadosCena.length === 0) return { almuerzo, cena: null }

  const seFueron = anotadosCena.filter(
    (c) => c.preferencia !== 'no' && c.vuelveNoche !== true && seFueHoy(c.fichadas, ahora, desde)
  )
  const quedan = anotadosCena.filter((c) => !seFueron.includes(c))
  return { almuerzo, cena: { ...contar(quedan), seFueron: seFueron.length } }
}

/** Una fila de la RPC comida_de_hoy, como la usa la pantalla. */
export function leerComensal(f: Record<string, unknown>): ComensalHoy {
  const persona = 'p' + String(f.persona)
  const crudas = Array.isArray(f.fichadas) ? (f.fichadas as Record<string, unknown>[]) : []
  return {
    persona,
    comida: f.comida === 'cena' ? 'cena' : 'almuerzo',
    preferencia: String(f.preferencia) as MealPreference,
    vuelveNoche: typeof f.vuelve_noche === 'boolean' ? f.vuelve_noche : null,
    fichadas: crudas.map((x, i) => ({
      logid: Number(x.logid ?? i),
      userid: persona,
      fecha_hora: String(x.fecha_hora),
      tipo: Number(x.tipo),
      dispositivo: null,
    })),
  }
}
