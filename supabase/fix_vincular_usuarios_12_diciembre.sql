-- ============================================================
-- Planilla: los nuevos de la app, enlazados con su horario (y el reloj)
--
-- Enzo, 12/12: "coordiname a los nuevos de la app con sus horarios". Revisado
-- en la base, los usuarios aprobados que no estaban enlazados a la planilla:
--
-- - Juan Prado (Barra, 11/12): ya estaba en la planilla (JUAN PRADO, reloj 655,
--   "Juan Prado" en Horarios). Faltaba enlazar su usuario.
-- - Mateo Villani (Commis, 07/12): ya estaba (MATEO VILLANI, reloj 659). Faltaba
--   enlazar su usuario.
-- - Gianna Fiore (Mozos, 08/12): no estaba. Se suma al final con el 667 (Enzo,
--   08/12). Es lo mismo que fix_alta_gianna_fiore.sql: si ya lo corriste, no
--   cambia nada.
-- - Jazmín Aymara Rodríguez (Mozos, 02/12): figura en el horario como "Jazmin
--   Rodriguez" (Camareros y runners) y no estaba en la planilla. Ficha con el
--   660: sus fichadas calzan con su horario todos los días (lun 10:03–18:00 y
--   mar 10:01–17:24 con "10 a 18.30", el miércoles franco sin fichadas, jue
--   08:58 y vie 09:00 con "9 A 17.30"), y la primera fue el 02/12, el día que
--   se registró. Se suma al final con el 660. La fila FERNANDEZ JAZMIN (608) no
--   se toca: no fichó en el último mes.
--   Además, sus dos propinas del 02/12 y del 03/12 se cargaron como "Jazmin" y
--   no se le veían: se le enlazan (desde el 05/12 ya figuran a su nombre).
--
-- Quedan afuera los usuarios de prueba ("Prueba11", "Enzo Espiño 1").
-- No toca fichadas ni horas. Se puede correr dos veces.
-- ============================================================

-- Freno: los usuarios tienen que estar, y los números del reloj no pueden ser de otra persona.
DO $$
BEGIN
  IF (SELECT count(*) FROM profiles WHERE id IN (
        'cb01bc34-fc32-4acc-aba1-ff182962d66e', '803cd108-53fd-4cdf-a68d-8d43806d4698',
        'd39dbec3-b07c-4b67-9512-48301a4f3a42', '1073414d-0eb1-450a-ac51-afe261894004')) <> 4 THEN
    RAISE EXCEPTION 'Falta alguno de los cuatro usuarios: no se cambió nada. Avisale a Claude.';
  END IF;
  IF EXISTS (SELECT 1 FROM planilla_empleados
             WHERE nombre IN ('JUAN PRADO', 'MATEO VILLANI') AND profile_id IS NOT NULL
               AND profile_id NOT IN ('cb01bc34-fc32-4acc-aba1-ff182962d66e', '803cd108-53fd-4cdf-a68d-8d43806d4698')) THEN
    RAISE EXCEPTION 'JUAN PRADO o MATEO VILLANI ya están enlazados a otro usuario: no se cambió nada.';
  END IF;
  IF EXISTS (SELECT 1 FROM planilla_reloj_alias a LEFT JOIN planilla_empleados e ON e.id = a.empleado_id
             WHERE (a.userid = '667' AND (a.ignorar OR e.nombre IS DISTINCT FROM 'GIANNA FIORE'))
                OR (a.userid = '660' AND (a.ignorar OR e.nombre IS DISTINCT FROM 'JAZMIN RODRIGUEZ'))) THEN
    RAISE EXCEPTION 'El 667 o el 660 del reloj ya están asociados a otra persona: no se cambió nada.';
  END IF;
END $$;

-- 1. Juan Prado y Mateo Villani: solo el usuario.
UPDATE planilla_empleados SET profile_id = 'cb01bc34-fc32-4acc-aba1-ff182962d66e'
WHERE nombre = 'JUAN PRADO' AND profile_id IS NULL;
UPDATE planilla_empleados SET profile_id = '803cd108-53fd-4cdf-a68d-8d43806d4698'
WHERE nombre = 'MATEO VILLANI' AND profile_id IS NULL;

-- 2. Gianna Fiore y Jazmín Rodríguez: al final de la planilla, con su usuario y su nombre en Horarios.
INSERT INTO planilla_empleados (nombre, orden, profile_id, nombres_horario)
SELECT 'GIANNA FIORE', coalesce(max(orden), 0) + 1, 'd39dbec3-b07c-4b67-9512-48301a4f3a42', ARRAY['Gianna Fiore']
FROM planilla_empleados
ON CONFLICT (nombre) DO NOTHING;
INSERT INTO planilla_empleados (nombre, orden, profile_id, nombres_horario)
SELECT 'JAZMIN RODRIGUEZ', coalesce(max(orden), 0) + 1, '1073414d-0eb1-450a-ac51-afe261894004', ARRAY['Jazmin Rodriguez']
FROM planilla_empleados
ON CONFLICT (nombre) DO NOTHING;

-- 3. Sus números del reloj.
INSERT INTO planilla_reloj_alias (userid, empleado_id, ignorar)
SELECT '667', id, false FROM planilla_empleados WHERE nombre = 'GIANNA FIORE'
ON CONFLICT (userid) DO NOTHING;
INSERT INTO planilla_reloj_alias (userid, empleado_id, ignorar)
SELECT '660', id, false FROM planilla_empleados WHERE nombre = 'JAZMIN RODRIGUEZ'
ON CONFLICT (userid) DO NOTHING;

-- 4. Las dos propinas de Jazmín cargadas como "Jazmin" (02/12 y 03/12), si ese día no tiene otra fila suya.
UPDATE tip_entries t
SET user_id = '1073414d-0eb1-450a-ac51-afe261894004'
FROM tip_days d
WHERE d.id = t.day_id
  AND d.fecha IN ('2026-12-02', '2026-12-03')
  AND btrim(t.nombre) = 'Jazmin'
  AND t.user_id IS NULL
  AND NOT EXISTS (SELECT 1 FROM tip_entries x
                  WHERE x.day_id = t.day_id AND x.user_id = '1073414d-0eb1-450a-ac51-afe261894004');

-- Verificación: los cuatro, con su usuario, su nombre en Horarios y su número del reloj.
SELECT e.nombre AS en_la_planilla,
       coalesce(p.full_name, 'FALTA') AS usuario_de_la_app,
       array_to_string(e.nombres_horario, ', ') AS en_horarios,
       coalesce((SELECT string_agg(a.userid, ', ') FROM planilla_reloj_alias a WHERE a.empleado_id = e.id), '—') AS reloj
FROM planilla_empleados e
LEFT JOIN profiles p ON p.id = e.profile_id
WHERE e.nombre IN ('JUAN PRADO', 'MATEO VILLANI', 'GIANNA FIORE', 'JAZMIN RODRIGUEZ')
UNION ALL
SELECT 'propinas de Jazmín a su nombre', count(*)::text, '', ''
FROM tip_entries WHERE user_id = '1073414d-0eb1-450a-ac51-afe261894004';
