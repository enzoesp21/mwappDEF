// Período de prueba: hasta cuándo se ve solo la guía principal.
//
// Quien está a prueba (profiles.experience = 'nuevo') ve solo la guía
// principal hasta que la aprueba; ahí se le abren las de su puesto, aunque
// siga "a prueba" hasta que un encargado lo pase al equipo (Enzo, 06/12). El
// freno de verdad es puede_usar_guia en la base (fix_prueba_guias_al_aprobar.sql).

import type { SupabaseClient } from '@supabase/supabase-js'

/** Si ya aprobó el examen de la guía principal. */
async function aproboLaPrincipal(supabase: SupabaseClient, userId: string): Promise<boolean> {
  const { data: principal } = await supabase.from('guides').select('id').eq('is_primary', true).limit(1).maybeSingle()
  if (!principal) return false
  const { data: examen } = await supabase.from('exams').select('id').eq('guide_id', principal.id).maybeSingle()
  if (!examen) return false
  const { data: aprobado } = await supabase
    .from('exam_results')
    .select('id')
    .eq('user_id', userId)
    .eq('exam_id', examen.id)
    .eq('passed', true)
    .limit(1)
    .maybeSingle()
  return aprobado !== null
}

/**
 * Si todavía tiene que ver solo la guía principal: está a prueba y no la
 * aprobó. A quien no está a prueba no le hace ninguna consulta.
 */
export async function soloLaPrincipal(
  supabase: SupabaseClient,
  userId: string,
  experience: string | null | undefined
): Promise<boolean> {
  if (experience !== 'nuevo') return false
  return !(await aproboLaPrincipal(supabase, userId))
}
