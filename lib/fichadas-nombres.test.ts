// Pruebas de conNombresDePlanilla (lib/fichadas.ts): los números que el reloj
// tiene sin nombre salen con el de la planilla (Enzo, 07/12).

import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { conNombresDePlanilla } from '@/lib/fichadas'

const EMPLEADOS = [
  { id: 'e1', nombre: 'MATEO VILLANI', nombres_horario: ['Mateo Villani'] },
  { id: 'e2', nombre: 'GABRIEL MORENO', nombres_horario: [] },
  { id: 'e3', nombre: 'LOPEZ IGNACIO GASTON', nombres_horario: ['Ignacio Gaston', 'Ignacio Lopez'] },
]
const ALIAS = [
  { userid: '659', empleado_id: 'e1' },
  { userid: '682', empleado_id: 'e2' },
  { userid: '274', empleado_id: 'e3' },
]

describe('conNombresDePlanilla', () => {
  test('sin nombre en el reloj: el de Horarios o, si no, el de la planilla', () => {
    const r = conNombresDePlanilla(
      [
        { userid: '659', nombre: '', sector: null },
        { userid: '682', nombre: '682', sector: null },
      ],
      ALIAS.slice(0, 2),
      EMPLEADOS
    )
    assert.deepEqual(r.map((p) => p.nombre), ['Mateo Villani', 'Gabriel Moreno'])
  })

  test('el nombre que el reloj sí tiene no se toca', () => {
    const r = conNombresDePlanilla([{ userid: '274', nombre: 'LOPEZ IGNACIO', sector: 'Mirador Waikiki' }], ALIAS, EMPLEADOS)
    assert.equal(r[0].nombre, 'LOPEZ IGNACIO')
  })

  test('el número que el reloj ni lista se suma con el nombre de la planilla', () => {
    const r = conNombresDePlanilla([], ALIAS.slice(0, 1), EMPLEADOS)
    assert.deepEqual(r, [{ userid: '659', nombre: 'Mateo Villani', sector: null }])
  })

  test('sin asociar en la planilla, queda como está', () => {
    const r = conNombresDePlanilla([{ userid: '660', nombre: '', sector: null }], ALIAS, EMPLEADOS)
    assert.equal(r[0].nombre, '')
  })
})
