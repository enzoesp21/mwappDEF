// Pruebas de la cuenta de la cocina (lib/comida-cocina.ts): cuántos comen hoy
// y, en la cena, sin los que ya se fueron y no vuelven.

import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { cuentaCocina, cuentaDeHoy, seFueHoy, type ComensalHoy, type PersonaCocina } from '@/lib/comida-cocina'
import type { Fichada } from '@/lib/fichadas'

// Sábado 5/12 a las 19:00 de Argentina (22:00 UTC).
const AHORA = Date.parse('2026-12-05T22:00:00Z')
const DESDE = '2026-12-03T22:00:00Z'
let logid = 1
const fichada = (persona: string, horaAR: string, tipo = 0): Fichada => ({
  logid: logid++,
  userid: persona,
  fecha_hora: new Date(Date.parse('2026-12-05T' + horaAR + ':00-03:00')).toISOString(),
  tipo,
  dispositivo: null,
})
const comensal = (persona: string, comida: 'almuerzo' | 'cena', preferencia: string, extra: Partial<ComensalHoy> = {}): ComensalHoy => ({
  persona,
  comida,
  preferencia: preferencia as ComensalHoy['preferencia'],
  vuelveNoche: null,
  fichadas: [],
  ...extra,
})

describe('si ya se fue', () => {
  test('entró y salió hoy: se fue; entró y sigue: no; no vino todavía: no', () => {
    assert.equal(seFueHoy([fichada('a', '09:00'), fichada('a', '17:00', 1)], AHORA, DESDE), true)
    assert.equal(seFueHoy([fichada('b', '11:00')], AHORA, DESDE), false)
    assert.equal(seFueHoy([], AHORA, DESDE), false)
  })

  test('no le cree a la tecla: entró y salió apretando "Entrada" las dos veces', () => {
    assert.equal(seFueHoy([fichada('c', '08:00', 0), fichada('c', '16:30', 0)], AHORA, DESDE), true)
  })

  test('lo de ayer no cuenta como "se fue hoy"', () => {
    const ayer: Fichada = { ...fichada('d', '08:00'), fecha_hora: '2026-12-04T11:00:00Z' }
    const ayerSale: Fichada = { ...fichada('d', '08:00', 1), fecha_hora: '2026-12-04T20:00:00Z' }
    assert.equal(seFueHoy([ayer, ayerSale], AHORA, DESDE), false)
  })
})

describe('la cuenta de hoy', () => {
  test('almuerzo: platos por menú, sin "No vengo" ni "Me lo traigo"', () => {
    const r = cuentaDeHoy(
      [
        comensal('a', 'almuerzo', 'tradicional'),
        comensal('b', 'almuerzo', 'tradicional'),
        comensal('c', 'almuerzo', 'vegetariano'),
        comensal('d', 'almuerzo', 'propio'),
        comensal('e', 'almuerzo', 'no'),
      ],
      AHORA,
      DESDE
    )
    assert.equal(r.almuerzo.platos, 3)
    assert.deepEqual(r.almuerzo.porMenu, [
      { preferencia: 'tradicional', cantidad: 2 },
      { preferencia: 'vegetariano', cantidad: 1 },
    ])
    assert.equal(r.almuerzo.traen, 1)
    assert.equal(r.cena, null)
  })

  test('cena: no cuenta quien se fue y no vuelve; sí quien corta y vuelve a la noche', () => {
    const r = cuentaDeHoy(
      [
        // Se fue a las 17 y el horario no dice noche: no cuenta.
        comensal('a', 'cena', 'tradicional', { vuelveNoche: false, fichadas: [fichada('a', '09:00'), fichada('a', '17:00', 1)] }),
        // Cortó a las 16 pero cierra a la noche ("11C" un sábado): cuenta.
        comensal('b', 'cena', 'tradicional', { vuelveNoche: true, fichadas: [fichada('b', '11:00'), fichada('b', '16:00', 1)] }),
        // Sigue adentro: cuenta.
        comensal('c', 'cena', 'vegano', { vuelveNoche: false, fichadas: [fichada('c', '12:00')] }),
        // Entra más tarde, todavía no fichó: cuenta.
        comensal('d', 'cena', 'tradicional'),
        // Se fue y no está en el horario: no cuenta.
        comensal('e', 'cena', 'celiaco', { fichadas: [fichada('e', '08:00'), fichada('e', '15:00', 1)] }),
      ],
      AHORA,
      DESDE
    )
    assert.equal(r.cena?.platos, 3)
    assert.equal(r.cena?.seFueron, 2)
    assert.deepEqual(r.cena?.porMenu, [
      { preferencia: 'tradicional', cantidad: 2 },
      { preferencia: 'vegano', cantidad: 1 },
    ])
  })
})

describe('la cocina con los que no se anotaron (Enzo, 08/12)', () => {
  const HOY = '2026-12-08'
  const ar = (hhmm: string, dia = HOY) => new Date(Date.parse(`${dia}T${hhmm}:00-03:00`)).toISOString()
  const fichada = (logid: number, hhmm: string, tipo = 0) => ({ logid, userid: 'x', fecha_hora: ar(hhmm), tipo, dispositivo: null })
  const p = (persona: string, extra: Partial<PersonaCocina>): PersonaCocina => ({
    persona,
    almuerzo: null,
    cena: null,
    celdas: [],
    hayNoche: true,
    fichadas: [],
    ...extra,
  })
  const ahora = Date.parse(`${HOY}T19:30:00-03:00`)
  const desde = new Date(ahora - 48 * 3600000).toISOString()

  test('almuerzo: anotados por menú y, aparte, los del horario que no se anotaron', () => {
    const { almuerzo } = cuentaCocina(
      [
        p('a', { almuerzo: 'tradicional', celdas: ['8 A 16.30'] }),
        p('b', { almuerzo: 'no', celdas: ['8 A 16.30'] }),
        p('c', { celdas: ['11C'] }), // no se anotó y está al almuerzo
        p('d', { celdas: ['16C'] }), // entra a las 16: no almuerza
        p('e', { celdas: ['X'] }), // franco
      ],
      ahora,
      desde
    )
    assert.equal(almuerzo.platos, 1)
    assert.equal(almuerzo.sinAnotarse, 1)
  })

  test('almuerzo: sin turno en el horario pero fichó antes de las 15, cuenta', () => {
    const { almuerzo } = cuentaCocina(
      [p('f', { fichadas: [fichada(1, '10:02')] }), p('g', { fichadas: [fichada(2, '15:40')] })],
      ahora,
      desde
    )
    assert.equal(almuerzo.sinAnotarse, 1)
  })

  test('cena: los que hacen noche sin anotarse, y no cuenta al anotado que se fue', () => {
    const { cena } = cuentaCocina(
      [
        p('a', { celdas: ['11C'] }), // cierra un día con noche: cena
        p('b', { celdas: ['8 A 16.30'] }), // no hace noche
        p('c', { celdas: ['8 + NOCHE'] }),
        p('d', { cena: 'vegetariano', celdas: ['8 A 16.30'], fichadas: [fichada(3, '08:00'), fichada(4, '16:35', 1)] }),
      ],
      ahora,
      desde
    )
    assert.ok(cena)
    assert.equal(cena.sinAnotarse, 2)
    assert.equal(cena.platos, 0)
    assert.equal(cena.seFueron, 1)
  })

  test('sin noche y nadie anotado a la cena: no hay cena', () => {
    const { cena } = cuentaCocina([p('a', { celdas: ['11C'], hayNoche: false })], ahora, desde)
    assert.equal(cena, null)
  })
})
