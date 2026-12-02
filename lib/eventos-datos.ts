// Lo que se lee de la base para el calendario de eventos y mesas
// personalizadas. La lógica está en lib/eventos.ts.

import type { createClient } from '@/lib/supabase/server'
import { leerEvento, leerTarea, leerTilde, type Evento, type TareaMesa, type Tilde } from '@/lib/eventos'

type Cliente = Awaited<ReturnType<typeof createClient>>

export const FALTA_SQL_EVENTOS = 'Falta correr el SQL del calendario de eventos (supabase/add_eventos.sql) en Supabase.'

/** Si el error es porque todavía no se corrió add_eventos.sql. */
export const faltaSqlEventos = (mensaje: string) =>
  /eventos|ve_eventos/i.test(mensaje) && /does not exist|schema cache|could not find/i.test(mensaje)

/**
 * Si esa persona puede ver el calendario: los admin siempre; el resto, si un
 * admin le tildó "Eventos" en Usuarios. Con select('*'), antes de correr el SQL
 * da false en vez de anular la consulta.
 */
export async function puedeVerEventos(supabase: Cliente, userId: string): Promise<boolean> {
  const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
  if (!data) return false
  return data.role === 'admin' || (data.ve_eventos === true && data.status === 'approved')
}

/** Los eventos entre dos fechas (inclusive), con el nombre de quien los cargó o cambió. */
export async function traerEventos(
  supabase: Cliente,
  desde: string,
  hasta: string
): Promise<{ eventos: Evento[]; autores: Record<string, string>; error: string | null }> {
  const { data, error } = await supabase
    .from('eventos')
    .select('*')
    .gte('fecha', desde)
    .lte('fecha', hasta)
    .order('fecha', { ascending: true })
  if (error) return { eventos: [], autores: {}, error: faltaSqlEventos(error.message) ? FALTA_SQL_EVENTOS : error.message }

  const filas = (data ?? []) as Record<string, unknown>[]
  const ids = Array.from(
    new Set(filas.flatMap((f) => [f.creado_por, f.actualizado_por]).filter((x): x is string => typeof x === 'string'))
  )
  const nombres = new Map<string, string>()
  if (ids.length > 0) {
    // Consulta suelta, sin join anidado. Si no se pueden leer los nombres, el calendario anda igual.
    const { data: perfiles } = await supabase.from('profiles').select('id, full_name').in('id', ids)
    for (const p of perfiles ?? []) nombres.set(p.id as string, ((p.full_name as string | null) ?? '').trim())
  }

  const autores: Record<string, string> = {}
  for (const f of filas) {
    const cargo = nombres.get(f.creado_por as string)
    const cambio = nombres.get(f.actualizado_por as string)
    const creado = String(f.creado_en ?? '')
    const actualizado = String(f.actualizado_en ?? '')
    // Si se cambió más de un minuto después de cargarlo, se dice quién lo cambió.
    const seCambio = cambio && Date.parse(actualizado) - Date.parse(creado) > 60_000
    const partes = [cargo ? `Lo cargó ${cargo}` : '', seCambio ? `lo cambió ${cambio}` : ''].filter(Boolean)
    if (partes.length) autores[String(f.id)] = partes.join(' · ')
  }

  return { eventos: filas.map(leerEvento), autores, error: null }
}

/** Quiénes tienen el permiso (sin contar los admin), para mostrarlo a los encargados. */
export async function quienesVenEventos(supabase: Cliente): Promise<string[]> {
  const { data, error } = await supabase.from('profiles').select('*').eq('ve_eventos', true)
  if (error) return []
  return (data ?? [])
    .filter((p) => p.role !== 'admin')
    .map((p) => ((p.full_name as string | null) ?? '').trim())
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b))
}

export interface EventoParaPersonal {
  fecha: string
  /** "Boda", "Fiesta de 15", "Evento privado"... nunca el nombre del cliente. */
  que: string
  salon: string
}

/**
 * Los eventos privados que ve todo el personal (Enzo, 23/11: "que le aparezca
 * al personal si hay algún evento, tipo el sábado boda en Ala Wai"): solo el
 * día, qué es y el salón, sin pax ni detalles. La base arma el "qué"
 * (`eventos_para_personal`). Si falta el SQL o falla, no se muestra nada: es
 * solo un aviso, no se guarda nada.
 */
export async function traerEventosParaPersonal(supabase: Cliente, desde: string, hasta: string): Promise<EventoParaPersonal[]> {
  const { data, error } = await supabase.rpc('eventos_para_personal', { p_desde: desde, p_hasta: hasta })
  if (error) {
    if (!faltaSqlEventos(error.message) && !/eventos_para_personal/.test(error.message)) {
      console.error('Eventos para el personal:', error.message)
    }
    return []
  }
  return ((data ?? []) as { fecha: string; que: string; salon: string }[]).map((e) => ({
    fecha: String(e.fecha),
    que: e.que,
    salon: e.salon,
  }))
}

export interface DatosTildes {
  tareas: TareaMesa[]
  tildes: Tilde[]
  /** Nombre de quien tildó, por id. */
  nombres: Record<string, string>
  /** false si todavía no se corrió add_eventos_tildes.sql: la parte de las tildes no aparece. */
  disponible: boolean
  error: string | null
}

const faltaSqlTildes = (mensaje: string) =>
  /eventos_tareas|eventos_tildes|mis_mesas_sin_tildar/i.test(mensaje) && /does not exist|schema cache|could not find/i.test(mensaje)

/**
 * Las tareas de las mesas personalizadas y lo que ya se tildó en esas mesas
 * (Enzo, 02/12). Sin el SQL no aparece nada; otro error se muestra.
 */
export async function traerTildes(supabase: Cliente, eventoIds: string[]): Promise<DatosTildes> {
  const vacio: DatosTildes = { tareas: [], tildes: [], nombres: {}, disponible: false, error: null }
  const [tareasRes, tildesRes] = await Promise.all([
    supabase.from('eventos_tareas').select('*').order('orden', { ascending: true }),
    eventoIds.length > 0
      ? supabase.from('eventos_tildes').select('*').in('evento_id', eventoIds)
      : Promise.resolve({ data: [], error: null }),
  ])
  const error = tareasRes.error ?? tildesRes.error
  if (error) {
    if (faltaSqlTildes(error.message)) return vacio
    return { ...vacio, error: 'No se pudieron leer las tildes de las mesas: ' + error.message }
  }
  const tareas = (tareasRes.data ?? []).map((f) => leerTarea(f as Record<string, unknown>))
  const tildes = (tildesRes.data ?? []).map((f) => leerTilde(f as Record<string, unknown>))
  const ids = Array.from(new Set(tildes.map((t) => t.hechoPor)))
  const nombres: Record<string, string> = {}
  if (ids.length > 0) {
    // Consulta suelta, sin join anidado.
    const { data: perfiles } = await supabase.from('profiles').select('id, full_name').in('id', ids)
    for (const p of perfiles ?? []) nombres[p.id as string] = ((p.full_name as string | null) ?? '').trim()
  }
  return { tareas, tildes, nombres, disponible: tareas.length > 0, error: null }
}

export interface MesaSinTildar {
  eventoId: string
  fecha: string
  nombre: string
  tarea: string
}

/**
 * Las mesas de hoy en adelante en las que a quien pregunta le falta tildar lo
 * suyo (para el número en el menú y la tarjeta de Inicio). Sin el SQL, ninguna.
 */
export async function misMesasSinTildar(supabase: Cliente): Promise<MesaSinTildar[]> {
  const { data, error } = await supabase.rpc('mis_mesas_sin_tildar')
  if (error) {
    if (!faltaSqlTildes(error.message)) console.error('Mesas sin tildar:', error.message)
    return []
  }
  return ((data ?? []) as Record<string, unknown>[]).map((f) => ({
    eventoId: String(f.evento_id),
    fecha: String(f.fecha),
    nombre: String(f.nombre ?? ''),
    tarea: String(f.tarea ?? ''),
  }))
}
