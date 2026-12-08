import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { soloLaPrincipal } from '@/lib/prueba-datos'
import PuestoCard from '@/components/PuestoCard'
import GuiasEnPrueba from '@/components/GuiasEnPrueba'
import type { GuideWithStatus } from '@/lib/types'
import { PUESTOS_INFO, buscarPuesto } from '@/lib/puestos'

export const dynamic = 'force-dynamic'

export default async function GuidesPage() {
  const supabase = await createClient()
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('puesto, experience')
    .eq('id', session.user.id)
    .single()
  if (!profile) redirect('/login')

  const miPuesto = buscarPuesto(profile.puesto as string)?.valor ?? null

  // En período de prueba solo está la guía principal, hasta que la aprueba
  // (Enzo, 06/12: después se le abren las de su puesto). Se arma acá mismo: mandarlo a la pantalla del puesto haría
  // un ida y vuelta, porque esa pantalla también lo devuelve para acá.
  if (await soloLaPrincipal(supabase, session.user.id, profile.experience as string | null)) {
    const { data: guia } = await supabase
      .from('guides')
      .select('*')
      .eq('is_primary', true)
      .limit(1)
      .maybeSingle()

    let principal: GuideWithStatus | null = null
    if (guia) {
      const { data: examen } = await supabase
        .from('exams')
        .select('*')
        .eq('guide_id', guia.id)
        .maybeSingle()
      const { data: aprobado } = examen
        ? await supabase
            .from('exam_results')
            .select('*')
            .eq('user_id', session.user.id)
            .eq('exam_id', examen.id)
            .eq('passed', true)
            .limit(1)
            .maybeSingle()
        : { data: null }
      principal = {
        ...guia,
        exam: examen ?? undefined,
        result: aprobado ?? undefined,
        status: aprobado ? 'passed' : examen ? 'exam_pending' : 'not_started',
      }
    }
    return <GuiasEnPrueba principal={principal} />
  }

  // Consultas sueltas, sin joins anidados: en este proyecto los joins
  // anidados de PostgREST vienen anulando consultas enteras.
  const [{ data: paths }, { data: exams }, { data: results }] = await Promise.all([
    supabase.from('guide_paths').select('puesto, guide_id'),
    supabase.from('exams').select('id, guide_id'),
    supabase
      .from('exam_results')
      .select('exam_id')
      .eq('user_id', session.user.id)
      .eq('passed', true),
  ])

  // Qué guías tiene aprobadas quien está mirando.
  const examenesAprobados = new Set((results ?? []).map((r) => r.exam_id as string))
  const guiasAprobadas = new Set(
    (exams ?? [])
      .filter((e) => examenesAprobados.has(e.id as string))
      .map((e) => e.guide_id as string)
  )

  // Por puesto: cuántas guías tiene la ruta y cuántas de esas aprobó.
  const conteo = new Map<string, { total: number; aprobadas: number }>()
  for (const row of paths ?? []) {
    const p = row.puesto as string
    const actual = conteo.get(p) ?? { total: 0, aprobadas: 0 }
    actual.total++
    if (guiasAprobadas.has(row.guide_id as string)) actual.aprobadas++
    conteo.set(p, actual)
  }

  // El puesto propio primero, el resto en el orden del catálogo.
  const ordenados = [...PUESTOS_INFO].sort((a, b) => {
    if (a.valor === miPuesto) return -1
    if (b.valor === miPuesto) return 1
    return 0
  })

  return (
    <div className="space-y-4 animate-slide-up">
      <div>
        <h1 className="text-xl font-semibold text-brand-accent">Guías</h1>
        <p className="text-brand-muted text-sm mt-0.5 leading-relaxed">
          Entrá a tu puesto para ver tu recorrido. También podés mirar el de cualquier otro
          sector.
        </p>
      </div>

      <div className="space-y-3">
        {ordenados.map((info) => {
          const c = conteo.get(info.valor) ?? { total: 0, aprobadas: 0 }
          return (
            <PuestoCard
              key={info.valor}
              info={info}
              total={c.total}
              aprobadas={c.aprobadas}
              esTuPuesto={info.valor === miPuesto}
            />
          )
        })}
      </div>
    </div>
  )
}
