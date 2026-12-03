import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { clavesListas, enviarPush, type SuscripcionPush } from '@/lib/avisos-push'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

/**
 * Los avisos de las mesas personalizadas al teléfono (Enzo, 03/12: 5 días
 * antes y la víspera, a los involucrados). Supabase llama acá todos los días a
 * las 10:07 (pg_cron, ver supabase/add_avisos_mesas.sql), después de poner los
 * avisos en la campanita, con la clave de planilla_config en x-clave. No hay
 * usuario: la clave la valida la base.
 */
export async function POST(request: Request) {
  const clave = request.headers.get('x-clave')
  if (!clave) return NextResponse.json({ ok: false, error: 'Falta la clave.' }, { status: 401 })
  // Sin las claves de Vercel no se toca nada: los avisos quedan pendientes y en la campanita.
  if (!clavesListas()) return NextResponse.json({ ok: false, error: 'Faltan las claves de los avisos en Vercel.' }, { status: 500 })

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const llave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !llave) {
    return NextResponse.json({ ok: false, error: 'Faltan las variables de Supabase en el servidor.' }, { status: 500 })
  }

  // Nunca un error mudo: lo que falle vuelve con su mensaje (queda en net._http_response).
  try {
    const supabase = createClient(url, llave, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data, error } = await supabase.rpc('avisos_mesas_para_push', { p_clave: clave })
    if (error) {
      const status = /clave/i.test(error.message) ? 401 : 500
      return NextResponse.json({ ok: false, error: error.message }, { status })
    }
    const filas = (data ?? []) as (SuscripcionPush & { mensaje: string; url: string })[]
    let enviados = 0
    const errores: string[] = []
    const vencidas = new Set<string>()
    for (const f of filas) {
      const r = await enviarPush([f], { titulo: 'Mesa personalizada', cuerpo: f.mensaje, url: f.url })
      enviados += r.enviados
      r.vencidas.forEach((v) => vencidas.add(v))
      if (r.error) errores.push(r.error)
    }
    for (const endpoint of Array.from(vencidas)) {
      await supabase.rpc('avisos_push_vencida', { p_clave: clave, p_endpoint: endpoint })
    }
    return NextResponse.json({ ok: errores.length === 0, avisos: filas.length, enviados, vencidas: vencidas.size, errores })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 })
  }
}
