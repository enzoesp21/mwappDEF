-- ============================================================
-- Planilla: el 669 del reloj es Ramón (Cocina)
--
-- Enzo, 11/12: "es RAMÓN COCINA 669". Le registró la huella el miércoles
-- 09/12 a las 17:39 y, como el reloj no tiene su nombre ni estaba asociado,
-- en Fichadas salía como "669".
--
-- Qué hace:
-- - Si Ramón ya está en la planilla (una sola fila con "Ramón" en el nombre o
--   en sus nombres de Horarios), le asocia el 669.
-- - Si no está, lo suma al final (como "Agregar" en Empleados), con el nombre
--   con que figura en el horario de Cocina (si lo encuentra una sola vez), y le
--   asocia el 669.
-- - Si hay dos Ramón en la planilla, o el 669 ya es de otra persona, se cancela
--   sin tocar nada.
--
-- No toca fichadas, horas ni propinas. Se puede correr dos veces.
-- ============================================================

DO $$
DECLARE
  v_ids      uuid[];
  v_id       uuid;
  v_horario  text[];
  v_otro     text;
BEGIN
  -- Ramón en la planilla (sin tildes ni mayúsculas).
  SELECT array_agg(e.id) INTO v_ids
  FROM planilla_empleados e
  WHERE lower(translate(e.nombre, 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou')) ~ '\mramon\M'
     OR lower(translate(array_to_string(e.nombres_horario, ' '), 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou')) ~ '\mramon\M';

  IF coalesce(cardinality(v_ids), 0) > 1 THEN
    RAISE EXCEPTION 'Hay % filas con "Ramón" en la planilla: no sé cuál es. No se cambió nada. Avisale a Claude.', cardinality(v_ids);
  END IF;

  -- El 669 no puede ser de otra persona.
  SELECT coalesce(e.nombre, '(marcado para ignorar)') INTO v_otro
  FROM planilla_reloj_alias a LEFT JOIN planilla_empleados e ON e.id = a.empleado_id
  WHERE a.userid = '669' AND (a.ignorar OR a.empleado_id IS DISTINCT FROM coalesce(v_ids[1], '00000000-0000-0000-0000-000000000000'));
  IF v_otro IS NOT NULL THEN
    RAISE EXCEPTION 'El 669 del reloj ya está asociado a % : no se cambió nada.', v_otro;
  END IF;

  IF coalesce(cardinality(v_ids), 0) = 1 THEN
    v_id := v_ids[1];
  ELSE
    -- Cómo figura en el horario de Cocina de las últimas semanas (si es uno solo).
    SELECT array_agg(DISTINCT btrim(p->>'nombre')) INTO v_horario
    FROM schedule_weeks w,
         jsonb_array_elements(coalesce(w.data->'sectores', '[]'::jsonb)) sec,
         jsonb_array_elements(coalesce(sec->'personas', '[]'::jsonb)) p
    WHERE w.week_start >= current_date - 21
      AND lower(sec->>'nombre') LIKE '%cocina%'
      AND lower(translate(p->>'nombre', 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou')) ~ '\mramon\M';
    IF coalesce(cardinality(v_horario), 0) <> 1 THEN
      v_horario := ARRAY['Ramon'];
    END IF;

    INSERT INTO planilla_empleados (nombre, orden, nombres_horario)
    SELECT upper(translate(v_horario[1], 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou')), coalesce(max(orden), 0) + 1, v_horario
    FROM planilla_empleados
    ON CONFLICT (nombre) DO NOTHING;
    SELECT id INTO v_id FROM planilla_empleados
    WHERE nombre = upper(translate(v_horario[1], 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou'));
  END IF;

  INSERT INTO planilla_reloj_alias (userid, empleado_id, ignorar)
  VALUES ('669', v_id, false)
  ON CONFLICT (userid) DO NOTHING;
END $$;

-- Verificación: una fila, con el 669 y cómo figura en Horarios.
SELECT e.orden, e.nombre AS en_la_planilla,
       array_to_string(e.nombres_horario, ', ') AS en_horarios,
       (SELECT string_agg(x.userid, ', ') FROM planilla_reloj_alias x WHERE x.empleado_id = e.id) AS reloj
FROM planilla_reloj_alias a
JOIN planilla_empleados e ON e.id = a.empleado_id
WHERE a.userid = '669';
