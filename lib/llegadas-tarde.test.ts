// Pruebas de llegaronTarde (lib/fichadas-reporte.ts): 16 minutos o más
// después de la hora de entrada del horario (Enzo, 08/12).

import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { llegaronTarde, textoDemora, type Turno } from '@/lib/fichadas-reporte'

const HOY = '2026-12-08'
// Horas de Argentina (UTC-3) pasadas a UTC.
const ar = (hhmm: string) => new Date(Date.parse(`${HOY}T${hhmm}:00-03:00`)).toISOString()
const turno = (userid: string, entrada: string, salida: string | null = null): Turno => ({
  userid,
  dia: HOY,
  entrada: ar(entrada),
  salida: salida ? ar(salida) : null,
  ms: 0,
  incompleto: salida ? null : 'en-curso',
})
const CELDAS: Record<string, string> = {
  a: '11C',
  b: '9 A 17',
  c: '11C',
  d: '7.30 A 16',
  e: 'X',
  f: '16C',
}
const datos = (userid: string) => ({ nombre: userid.toUpperCase(), sector: 'Salón' })
const celdaDe = (userid: string) => CELDAS[userid] ?? null

describe('llegaronTarde', () => {
  test('11C y cayó 11:16, o 9 y cayó 9:16: tarde; 11:15 no', () => {
    const l = llegaronTarde(
      [turno('a', '11:16'), turno('b', '09:16'), turno('c', '11:15')],
      HOY,
      celdaDe,
      datos
    )
    assert.deepEqual(
      l.map((p) => [p.userid, p.minutos, p.debia, p.entro]),
      [
        ['a', 16, '11:00', '11:16'],
        ['b', 16, '09:00', '09:16'],
      ]
    )
  })

  test('con media hora en el horario (7.30) y el más tarde primero', () => {
    const l = llegaronTarde([turno('d', '07:50'), turno('a', '12:05')], HOY, celdaDe, datos)
    assert.deepEqual(
      l.map((p) => [p.userid, p.minutos, p.debia]),
      [
        ['a', 65, '11:00'],
        ['d', 20, '07:30'],
      ]
    )
  })

  test('cuenta la primera entrada del día, no la vuelta de un corte', () => {
    const l = llegaronTarde([turno('b', '09:02', '13:00'), turno('b', '14:30')], HOY, celdaDe, datos)
    assert.equal(l.length, 0)
  })

  test('franco, sin celda o llegando antes: no entra', () => {
    const l = llegaronTarde([turno('e', '10:00'), turno('z', '10:00'), turno('f', '15:40')], HOY, celdaDe, datos)
    assert.equal(l.length, 0)
  })

  test('textoDemora', () => {
    assert.equal(textoDemora(16), '16 min')
    assert.equal(textoDemora(65), '1 h 05')
  })
})
