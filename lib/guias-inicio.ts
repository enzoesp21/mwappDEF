// Guías que van arriba de todo en Inicio hasta que la persona las aprueba
// (guides.en_inicio; la de merienda, Enzo, 06/12: "que todo el personal tenga
// que hacer esta guía"). Es puro: recibe lo que la pantalla ya pidió.

export interface GuiaParaInicio {
  id: string
  titulo: string
  aprobarCon: number
  /** pendiente: no rindió; desaprobo: su último intento no llegó; esperando: hay escritas sin corregir. */
  estado: 'pendiente' | 'desaprobo' | 'esperando'
  /** La nota del último intento, si desaprobó. */
  nota: number | null
}

interface Guia {
  id: string
  title: string
  en_inicio?: boolean | null
  para_todos?: boolean | null
}
interface Examen {
  id: string
  guide_id: string
  passing_score: number | null
}
interface Resultado {
  exam_id: string
  score: number | null
  passed: boolean | null
  completed_at: string | null
  review_status?: string | null
}

/**
 * Las guías marcadas para Inicio que la persona todavía no aprobó. Solo de las
 * que ya puede ver (las que trae la pantalla: las de su puesto, y a prueba
 * solo la principal) y con examen cargado; sin examen no hay cómo aprobarla.
 */
export function guiasParaInicio(guias: Guia[], examenes: Examen[], resultados: Resultado[]): GuiaParaInicio[] {
  const lista: GuiaParaInicio[] = []
  for (const g of guias) {
    if (g.en_inicio !== true || g.para_todos === true) continue
    const examen = examenes.find((e) => e.guide_id === g.id)
    if (!examen) continue
    const intentos = resultados
      .filter((r) => r.exam_id === examen.id)
      .sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''))
    if (intentos.some((r) => r.passed === true)) continue
    const ultimo = intentos[0]
    const esperando = intentos.some((r) => r.review_status === 'pending_review')
    lista.push({
      id: g.id,
      titulo: g.title,
      aprobarCon: examen.passing_score ?? 90,
      estado: esperando ? 'esperando' : ultimo ? 'desaprobo' : 'pendiente',
      nota: !esperando && ultimo ? ultimo.score ?? 0 : null,
    })
  }
  return lista
}
