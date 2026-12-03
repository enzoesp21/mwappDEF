// Pruebas de la cuenta de la cocina (lib/comida-cocina.ts): cuántos comen hoy
// y, en la cena, sin los que ya se fueron y no vuelven.

import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { cuentaDeHoy, seFueHoy, type ComensalHoy } from '@/lib/comida-cocina'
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
