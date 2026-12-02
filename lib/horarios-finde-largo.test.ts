// Pruebas de los días sacados del principio de una semana (Facu, 02/12):
// después de un finde largo, el lunes y el martes ya se armaron en la semana
// anterior como días extra y no se repiten en la siguiente.

import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  copiarDatos,
  devolverDiaDelPrincipio,
  diaEnLaSemana,
  diasDeLaSemana,
  etiquetaSemana,
  primerDia,
  quitarDiaDelPrincipio,
  validarDatos,
  type DatosHorario,
} from '@/lib/horarios'
import { horarioDelDia } from '@/lib/planilla'
import { francosSegunHorario } from '@/lib/comida'
import type { WeekDay } from '@/lib/meals-utils'

// Semana del 30/11 con el lunes 7 y el martes 8 de diciembre sumados al final.
const ANTERIOR: DatosHorario = {
  diasExtra: 2,
  sectores: [
    {
      nombre: 'CAMAREROS',
      personas: [{ nombre: 'Bruno', dias: ['X', '11C', '11C', 'X', '11C', '9 A 17', '9 A 17', '10 A 18', 'X'] }],
    },
  ],
}

describe('sacar días del principio', () => {
  test('al copiar la semana justo anterior, el lunes y el martes salen sacados con lo de allá', () => {
    const nueva = copiarDatos(ANTERIOR, true)
    assert.equal(primerDia(nueva), 2)
    assert.deepEqual(diasDeLaSemana(nueva), [2, 3, 4, 5, 6])
    assert.deepEqual(nueva.sectores[0].personas[0].dias, ['10 A 18', 'X', '11C', 'X', '11C', '9 A 17', '9 A 17'])
    assert.ok(validarDatos(nueva))
    assert.equal(etiquetaSemana('2026-12-07', 7, primerDia(nueva)), '9 al 13 de diciembre')
  })

  test('copiando otra semana (no la de justo antes) no se saca nada', () => {
    const nueva = copiarDatos(ANTERIOR)
    assert.equal(primerDia(nueva), 0)
    assert.equal(nueva.diasQuitados, undefined)
  })

  test('sacar y volver a poner: lo escrito no se pierde, las marcas de ese día sí', () => {
    const semana: DatosHorario = {
      feriados: [0],
      noches: [0, 4, 5],
      sectores: [{ nombre: 'BARRA', personas: [{ nombre: 'Ana', dias: ['8 A 16', '11C', '', '', '', '', ''] }] }],
    }
    const una = quitarDiaDelPrincipio(semana)
    assert.equal(primerDia(una), 1)
    assert.deepEqual(una.feriados, [])
    assert.deepEqual(una.noches, [4, 5])
    assert.equal(diaEnLaSemana(una, 0), false)
    assert.equal(diaEnLaSemana(una, 1), true)
    const dos = quitarDiaDelPrincipio(una)
    assert.equal(primerDia(dos), 2)
    assert.equal(primerDia(quitarDiaDelPrincipio(dos)), 2, 'como mucho dos')
    const vuelta = devolverDiaDelPrincipio(devolverDiaDelPrincipio(dos))
    assert.equal(primerDia(vuelta), 0)
    assert.equal(vuelta.diasQuitados, undefined)
    assert.deepEqual(vuelta.sectores[0].personas[0].dias, ['8 A 16', '11C', '', '', '', '', ''])
  })

  test('no se guarda un valor raro', () => {
    assert.equal(validarDatos({ sectores: [], diasQuitados: 3 }), false)
    assert.equal(validarDatos({ sectores: [], diasQuitados: 1.5 }), false)
    assert.equal(validarDatos({ sectores: [], diasQuitados: 2 }), true)
  })
})

describe('los días sacados se leen de la semana anterior', () => {
  const siguiente = copiarDatos(ANTERIOR, true)
  // En la de esta semana Facu ya había escrito otra cosa el lunes: no cuenta.
  siguiente.sectores[0].personas[0].dias[0] = '7 A 15'
  const semanas = [
    { week_start: '2026-11-30', data: ANTERIOR },
    { week_start: '2026-12-07', data: siguiente },
  ]

  test('el horario del lunes y el martes es el de la anterior', () => {
    assert.equal(horarioDelDia(semanas, ['Bruno'], '2026-12-07')?.texto, '10 A 18')
    assert.equal(horarioDelDia(semanas, ['Bruno'], '2026-12-08')?.tipo, 'franco')
    assert.equal(horarioDelDia(semanas, ['Bruno'], '2026-12-09')?.texto, '11C')
  })

  test('los francos de la comida también', () => {
    const SEMANA: WeekDay[] = ['07', '08', '09', '10', '11', '12', '13'].map((d) => ({
      date: '2026-12-' + d,
      dayName: '',
      meals: ['almuerzo'],
    }))
    const bruno = (d: DatosHorario) => d.sectores[0].personas
    const conAnterior = francosSegunHorario(siguiente, bruno(siguiente), SEMANA, {
      datos: ANTERIOR,
      filas: bruno(ANTERIOR),
    })
    assert.deepEqual(Array.from(conAnterior), ['2026-12-08', '2026-12-10'])
    // Sin la anterior, esos dos días se preguntan (nunca se saca un plato).
    assert.deepEqual(Array.from(francosSegunHorario(siguiente, bruno(siguiente), SEMANA)), ['2026-12-10'])
  })
})
