// Cuántos comen hoy, para la cocina (Enzo, 04/12: "que los de cocina vean
// cuántos son para almorzar, y en la cena que no cuente a los que se fueron
// temprano"). Es puro: no lee la base ni la hora; lo de la base viene de la
// RPC comida_de_hoy (supabase/add_comida_cocina.sql).

import { inicioJornada, leerFichadas, type Fichada } from '@/lib/fichadas'
import { esNoche, estaAlAlmuerzo, tipoCelda } from '@/lib/horarios'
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
  /**
   * Los que no se anotaron pero comen según el horario o las fichadas (Enzo,
   * 08/12). No se sabe qué menú: van aparte y se suman al total.
   */
  sinAnotarse?: number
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

// ---------------------------------------------------------------------------
// Con los que no se anotaron (RPC cocina_de_hoy, add_cocina_sin_anotarse.sql)
// ---------------------------------------------------------------------------

/** Una persona que hoy puede comer: del horario, anotada o fichada. Sin el nombre. */
export interface PersonaCocina {
  persona: string
  almuerzo: MealPreference | null
  cena: MealPreference | null
  /** Sus celdas de hoy en el horario publicado ("11C", "8 A 16.30"); vacío si no figura. */
  celdas: string[]
  /** Si hoy hay servicio de noche según el horario. */
  hayNoche: boolean
  /** Sus fichadas de las últimas 48 h, con userid = persona. */
  fichadas: Fichada[]
}

/** Hasta qué hora una entrada fichada sin horario cuenta para el almuerzo (15:00). */
const ALMUERZO_ULTIMA_ENTRADA = 15

function primeraEntradaDeHoy(fichadas: Fichada[], ahora: number, desde: string): number | null {
  const hoy = Date.parse(inicioJornada(ahora))
  const leidas = leerFichadas(fichadas, [desde]).filter(
    (f) => !f.sobra && f.sentido === 'entrada' && Date.parse(f.fecha_hora) >= hoy && Date.parse(f.fecha_hora) <= ahora
  )
  return leidas.length > 0 ? Date.parse(leidas[0].fecha_hora) : null
}

/** La hora de Argentina (en horas, 13.5) de un momento. */
const horaAR = (ms: number) => {
  const d = new Date(ms - 3 * 3600000)
  return d.getUTCHours() + d.getUTCMinutes() / 60
}

/**
 * Lo de hoy para la cocina, también con los que no se anotaron (Enzo, 08/12).
 *
 * Almuerzo: los anotados por menú (sin "No vengo"; "Me lo traigo" aparte). De
 * los que no se anotaron, cuentan los que el horario pone entre las 12 y las
 * 15:30, y los que no figuran trabajando hoy pero ficharon la entrada antes de
 * las 15.
 *
 * Cena (si hoy hay noche o alguien se anotó): los anotados, menos los que ya se
 * fueron y el horario no dice que vuelven. De los que no se anotaron, cuentan
 * los que hacen noche según el horario ("11C" un día con noche, "+ NOCHE").
 */
export function cuentaCocina(
  personas: PersonaCocina[],
  ahora: number,
  desde: string
): { almuerzo: CuentaComida; cena: CuentaComida | null } {
  const comensal = (p: PersonaCocina, comida: 'almuerzo' | 'cena', vuelveNoche: boolean | null): ComensalHoy => ({
    persona: p.persona,
    comida,
    preferencia: p[comida] as MealPreference,
    vuelveNoche,
    fichadas: p.fichadas,
  })
  const trabaja = (p: PersonaCocina) => p.celdas.some((c) => tipoCelda(c) === 'turno')
  const haceNoche = (p: PersonaCocina) => p.celdas.some((c) => esNoche(c, p.hayNoche))

  // Almuerzo.
  const anotadosAlmuerzo = personas.filter((p) => p.almuerzo !== null).map((p) => comensal(p, 'almuerzo', null))
  const sinAnotarAlmuerzo = personas.filter((p) => {
    if (p.almuerzo !== null) return false
    if (p.celdas.some((c) => estaAlAlmuerzo(c))) return true
    if (trabaja(p)) return false
    const entro = primeraEntradaDeHoy(p.fichadas, ahora, desde)
    return entro !== null && horaAR(entro) < ALMUERZO_ULTIMA_ENTRADA
  }).length
  const almuerzo = { ...cuentaDeHoy(anotadosAlmuerzo, ahora, desde).almuerzo, sinAnotarse: sinAnotarAlmuerzo }

  // Cena.
  const hayNoche = personas.some((p) => p.hayNoche)
  const anotadosCena = personas.filter((p) => p.cena !== null).map((p) => comensal(p, 'cena', haceNoche(p)))
  const sinAnotarCena = hayNoche ? personas.filter((p) => p.cena === null && haceNoche(p)).length : 0
  if (!hayNoche && anotadosCena.length === 0) return { almuerzo, cena: null }
  const cenaAnotados = cuentaDeHoy(anotadosCena, ahora, desde).cena ?? {
    platos: 0,
    porMenu: [],
    traen: 0,
    seFueron: 0,
  }
  return { almuerzo, cena: { ...cenaAnotados, sinAnotarse: sinAnotarCena } }
}

/** Una fila de la RPC cocina_de_hoy, como la usa la pantalla. */
export function leerPersonaCocina(f: Record<string, unknown>): PersonaCocina {
  const persona = 'p' + String(f.persona)
  const crudas = Array.isArray(f.fichadas) ? (f.fichadas as Record<string, unknown>[]) : []
  const pref = (v: unknown) => (typeof v === 'string' && v ? (v as MealPreference) : null)
  return {
    persona,
    almuerzo: pref(f.almuerzo),
    cena: pref(f.cena),
    celdas: Array.isArray(f.celdas) ? (f.celdas as unknown[]).map(String) : [],
    hayNoche: f.hay_noche === true,
    fichadas: crudas.map((x, i) => ({
      logid: Number(x.logid ?? i),
      userid: persona,
      fecha_hora: String(x.fecha_hora),
      tipo: Number(x.tipo),
      dispositivo: null,
    })),
  }
}
