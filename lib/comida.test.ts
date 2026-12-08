// Pruebas de lo que le falta contestar a cada uno en la comida semanal
// (lib/comida.ts): los francos del horario y "No vengo" cuentan como
// contestadas.

import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { claveComida, comidasSegunNoches, comidasSinContestar, francosSegunHorario } from '@/lib/comida'
import type { DatosHorario } from '@/lib/horarios'
import { mananaAbierta, mananaEnArgentina, semanaDesde, type WeekDay } from '@/lib/meals-utils'

// La semana del 9/11: almuerzo todos los días y cena viernes y sábado (9 comidas).
const SEMANA: WeekDay[] = [
  { date: '2026-11-09', dayName: 'Lunes', meals: ['almuerzo'] },
  { date: '2026-11-10', dayName: 'Martes', meals: ['almuerzo'] },
  { date: '2026-11-11', dayName: 'Miércoles', meals: ['almuerzo'] },
  { date: '2026-11-12', dayName: 'Jueves', meals: ['almuerzo'] },
  { date: '2026-11-13', dayName: 'Viernes', meals: ['almuerzo', 'cena'] },
  { date: '2026-11-14', dayName: 'Sábado', meals: ['almuerzo', 'cena'] },
  { date: '2026-11-15', dayName: 'Domingo', meals: ['almuerzo'] },
]

const persona = (nombre: string, dias: string[]) => ({ nombre, dias })

describe('los francos del horario', () => {
  test('X, VAC, LIC y M9 son franco; un turno no', () => {
    const p = persona('Bruno', ['X', '8 A 16.30', 'VAC', 'LIC', 'M9', '11C', 'x'])
    const datos: DatosHorario = { sectores: [{ nombre: 'Camareros', personas: [p] }] }
    assert.deepEqual(
      Array.from(francosSegunHorario(datos, [p], SEMANA)),
      ['2026-11-09', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-15']
    )
  })

  test('una celda vacía no se sabe qué es: se sigue preguntando', () => {
    const p = persona('Ana', ['', '', '', '', '', '', ''])
    const datos: DatosHorario = { sectores: [{ nombre: 'Caja', personas: [p] }] }
    assert.equal(francosSegunHorario(datos, [p], SEMANA).size, 0)
  })

  test('en dos sectores, es franco solo si no trabaja en ninguno', () => {
    const maestranza = persona('Gabriel', ['X', 'X', '8 A 14', 'X', 'X', 'X', 'X'])
    const ensalada = persona('Gabriel', ['X', '10 A 16', 'X', 'X', 'X', 'X', 'X'])
    const datos: DatosHorario = {
      sectores: [
        { nombre: 'Maestranza', personas: [maestranza] },
        { nombre: 'Ensalada', personas: [ensalada] },
      ],
    }
    const francos = francosSegunHorario(datos, [maestranza, ensalada], SEMANA)
    assert.equal(francos.has('2026-11-09'), true)
    assert.equal(francos.has('2026-11-10'), false)
    assert.equal(francos.has('2026-11-11'), false)
  })

  test('sin horario publicado o sin encontrarla, no hay francos', () => {
    assert.equal(francosSegunHorario(null, [], SEMANA).size, 0)
    assert.equal(francosSegunHorario({ sectores: [] }, [], SEMANA).size, 0)
  })
})

describe('cuántas le faltan', () => {
  test('sin nada contestado y sin horario, le faltan las 9', () => {
    assert.equal(comidasSinContestar(SEMANA, new Set(), new Set()), 9)
  })

  test('con francos el lunes y el viernes, le faltan 6 aunque no toque nada', () => {
    assert.equal(comidasSinContestar(SEMANA, new Set(), new Set(['2026-11-09', '2026-11-13'])), 6)
  })

  test('"No vengo" cuenta como contestada', () => {
    const contestadas = new Set([
      claveComida('2026-11-09', 'almuerzo'),
      claveComida('2026-11-13', 'almuerzo'),
      claveComida('2026-11-13', 'cena'),
    ])
    assert.equal(comidasSinContestar(SEMANA, contestadas, new Set()), 6)
  })

  test('eligió todo lo que trabaja y marcó lo demás: no le falta nada', () => {
    const contestadas = new Set(SEMANA.flatMap((d) => d.meals.map((m) => claveComida(d.date, m))))
    assert.equal(comidasSinContestar(SEMANA, contestadas, new Set()), 0)
  })
})

describe('la cena según las noches del horario', () => {
  const semana: WeekDay[] = [
    { date: '2026-12-07', dayName: 'Lunes', meals: ['almuerzo'] },
    { date: '2026-12-10', dayName: 'Jueves', meals: ['almuerzo'] },
    { date: '2026-12-11', dayName: 'Viernes', meals: ['almuerzo', 'cena'] },
    { date: '2026-12-12', dayName: 'Sábado', meals: ['almuerzo', 'cena'] },
  ]

  test('el jueves con noche suma la cena; el viernes sin noche la saca', () => {
    const r = comidasSegunNoches(
      semana,
      new Map([
        ['2026-12-07', false],
        ['2026-12-10', true],
        ['2026-12-11', false],
        ['2026-12-12', true],
      ])
    )
    assert.deepEqual(r.map((d) => d.meals), [['almuerzo'], ['almuerzo', 'cena'], ['almuerzo'], ['almuerzo', 'cena']])
  })

  test('sin horario de esa semana queda como estaba (viernes y sábado)', () => {
    assert.deepEqual(comidasSegunNoches(semana, new Map()), semana)
  })

  test('cuenta la cena del jueves como una más por contestar', () => {
    const r = comidasSegunNoches(semana, new Map([['2026-12-10', true]]))
    assert.equal(comidasSinContestar(r, new Set(), new Set()), 7)
  })
})

describe('anotarse de un día para el otro', () => {
  // Horas de Argentina (UTC-3).
  const ar = (s: string) => Date.parse(s + '-03:00')

  test('mañana, según la hora de Argentina', () => {
    assert.equal(mananaEnArgentina(ar('2026-12-08T20:59:00')), '2026-12-09')
    // 23:30 del martes en Argentina ya es miércoles en UTC: sigue siendo "mañana" el miércoles.
    assert.equal(mananaEnArgentina(ar('2026-12-08T23:30:00')), '2026-12-09')
  })

  test('se puede hasta las 21 del día anterior', () => {
    assert.equal(mananaAbierta(ar('2026-12-08T20:59:00')), true)
    assert.equal(mananaAbierta(ar('2026-12-08T21:00:00')), false)
    assert.equal(mananaAbierta(ar('2026-12-09T00:30:00')), true)
  })

  test('la semana desde un lunes, con cena viernes y sábado', () => {
    const s = semanaDesde('2026-12-07')
    assert.deepEqual(s.map((d) => d.date), [
      '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13',
    ])
    assert.deepEqual(s.map((d) => d.meals.length), [1, 1, 1, 1, 2, 2, 1])
    assert.equal(s[0].dayName, 'Lunes')
  })
})
