// Pruebas de las guías que van arriba en Inicio hasta aprobarlas (lib/guias-inicio.ts).

import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { guiasParaInicio } from '@/lib/guias-inicio'

const MERIENDA = { id: 'g-mer', title: 'MW - Procedimiento de Merienda', en_inicio: true }
const OTRA = { id: 'g-caja', title: 'MW - Caja', en_inicio: false }
const EXAMENES = [
  { id: 'e-mer', guide_id: 'g-mer', passing_score: 90 },
  { id: 'e-caja', guide_id: 'g-caja', passing_score: 90 },
]
const intento = (score: number, passed: boolean, completed_at: string, review_status = 'graded') => ({
  exam_id: 'e-mer',
  score,
  passed,
  completed_at,
  review_status,
})

describe('guiasParaInicio', () => {
  test('sin rendir: aparece, y solo la marcada para Inicio', () => {
    const l = guiasParaInicio([MERIENDA, OTRA], EXAMENES, [])
    assert.deepEqual(l, [
      { id: 'g-mer', titulo: 'MW - Procedimiento de Merienda', aprobarCon: 90, estado: 'pendiente', nota: null },
    ])
  })

  test('aprobada en algún intento: sale de Inicio', () => {
    const l = guiasParaInicio([MERIENDA], EXAMENES, [
      intento(70, false, '2026-12-06T10:00:00Z'),
      intento(100, true, '2026-12-06T11:00:00Z'),
    ])
    assert.equal(l.length, 0)
  })

  test('desaprobó: muestra la nota del último intento', () => {
    const l = guiasParaInicio([MERIENDA], EXAMENES, [
      intento(80, false, '2026-12-06T11:00:00Z'),
      intento(60, false, '2026-12-06T10:00:00Z'),
    ])
    assert.equal(l[0].estado, 'desaprobo')
    assert.equal(l[0].nota, 80)
  })

  test('con escritas sin corregir: esperando, sin nota', () => {
    const l = guiasParaInicio([MERIENDA], EXAMENES, [intento(0, false, '2026-12-06T10:00:00Z', 'pending_review')])
    assert.equal(l[0].estado, 'esperando')
    assert.equal(l[0].nota, null)
  })

  test('sin examen cargado, o si es una charla, no aparece', () => {
    assert.equal(guiasParaInicio([MERIENDA], [], []).length, 0)
    assert.equal(guiasParaInicio([{ ...MERIENDA, para_todos: true }], EXAMENES, []).length, 0)
  })

  test('sin el SQL (no hay columna en_inicio), no aparece nada', () => {
    assert.equal(guiasParaInicio([{ id: 'g-mer', title: 'x' }], EXAMENES, []).length, 0)
  })
})
