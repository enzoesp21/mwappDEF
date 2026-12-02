-- ============================================================
-- Eventos: lo que confirmó Enzo para la semana del 23 al 29/11 (24/11)
--
-- - Miércoles 25/11, Cena Roche (Ala Wai): arranca a las 20:00 y al final son
--   150 invitados (antes decía 80 y sin hora).
-- - Viernes 27/11: se suma Vinagora, evento privado en Hula Kai (en el salón
--   de abajo), desde las 19:00. Ética Paella sigue como estaba.
-- - Sábado 28/11: la boda de Virginia y Pablo (19:00) y los XV de Mia (21:00)
--   ya estaban así: no se tocan.
--
-- Queda como cargado o cambiado por Enzo. Se puede correr dos veces: no repite
-- Vinagora y la cena queda igual.
-- ============================================================

-- Freno: la Cena Roche del 25/11 tiene que estar, y una sola.
DO $$
BEGIN
  IF (SELECT count(*) FROM eventos WHERE fecha = date '2026-11-25' AND nombre = 'Cena Roche') <> 1 THEN
    RAISE EXCEPTION 'No se encuentra una sola "Cena Roche" el 25/11: no se cambia nada. Avisale a Claude.';
  END IF;
END $$;

UPDATE eventos
SET hora = time '20:00',
    pax = 150,
    actualizado_por = (SELECT id FROM profiles WHERE role = 'admin' AND full_name = 'Enzo Espiño' LIMIT 1)
WHERE fecha = date '2026-11-25' AND nombre = 'Cena Roche'
  AND (hora IS DISTINCT FROM time '20:00' OR pax IS DISTINCT FROM 150);

INSERT INTO eventos (fecha, tipo, comida, hora, nombre, pax, salon, notas, creado_por, actualizado_por)
SELECT date '2026-11-27', 'evento', 'cena', time '19:00', 'Vinagora', NULL, 'Hula Kai', 'En el salón de abajo.', enzo.id, enzo.id
FROM (SELECT (SELECT id FROM profiles WHERE role = 'admin' AND full_name = 'Enzo Espiño' LIMIT 1) AS id) enzo
WHERE NOT EXISTS (SELECT 1 FROM eventos WHERE fecha = date '2026-11-27' AND lower(nombre) = 'vinagora');

-- Verificación: la semana como queda.
SELECT to_char(fecha, 'DD/MM') AS fecha,
       CASE tipo WHEN 'evento' THEN 'Evento privado' ELSE 'Mesa' END AS tipo,
       coalesce(to_char(hora, 'HH24:MI'), 'sin hora') AS hora,
       nombre,
       pax,
       coalesce(salon, 'a definir') AS salon
FROM eventos
WHERE fecha BETWEEN date '2026-11-23' AND date '2026-11-29'
ORDER BY fecha, hora NULLS LAST;
