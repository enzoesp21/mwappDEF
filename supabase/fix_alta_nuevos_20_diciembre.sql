-- ============================================================
-- Planilla: los nuevos del reloj (675, 676, 677), Ramón en Horarios y
-- Emilia Burgardt en la propina de los mozos al 25 %
--
-- Enzo, 20/12: "677 Agustin Nuñez Fernando (mozo), 675 Agostina Maimone, 676
-- Ainara (camarera), y poneme en la propina tipo mozos a Emilia Burgardt al
-- 25". Revisado en la base:
-- - 677: fichó 3 veces desde el 18/12. En el horario de la semana del 21/12
--   figura "Agustin Nuñez" en Camareros y runners. No tiene usuario de la app.
-- - 675: fichó 4 veces desde el 16/12. En el horario figura "Agostina
--   Maimone" en Comiss (la "Agostina" de Recepción es otra). Sin usuario.
-- - 676: todavía no fichó ni figura en el horario. Sin usuario. Queda "Ainara"
--   como su nombre en Horarios; si Facu la escribe distinto, se cambia en
--   Fichadas → Empleados.
-- - Ramón (669) ya estaba en la planilla como NUÑEZ RAMON, pero sin su nombre
--   en Horarios: ahora figura "Ramon Nuñez" en Cocina. Se le pone, así ve su
--   horario y la cocina lo cuenta.
-- - Emilia Burgardt (EMILIA BURGARDT, reloj 421) no tenía porcentaje en
--   Propinas → Porcentaje de cada mozo: queda al 25 %.
--
-- Qué hace: suma los tres al final de la planilla con su número del reloj y su
-- nombre en Horarios, le pone su nombre en Horarios a Ramón y deja a Emilia al
-- 25 %. No toca fichadas, horas ni propinas ya cargadas. Se puede correr dos
-- veces.
-- ============================================================

-- Freno: los números del reloj no pueden ser de otra persona, y tiene que estar el 25 %.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM planilla_reloj_alias a LEFT JOIN planilla_empleados e ON e.id = a.empleado_id
             WHERE (a.userid = '677' AND (a.ignorar OR e.nombre IS DISTINCT FROM 'AGUSTIN NUÑEZ FERNANDO'))
                OR (a.userid = '675' AND (a.ignorar OR e.nombre IS DISTINCT FROM 'AGOSTINA MAIMONE'))
                OR (a.userid = '676' AND (a.ignorar OR e.nombre IS DISTINCT FROM 'AINARA'))) THEN
    RAISE EXCEPTION 'El 675, el 676 o el 677 del reloj ya están asociados a otra persona: no se cambió nada.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM planilla_empleados WHERE id = '2068e766-6a7a-400b-817b-8d63e0178980' AND nombre = 'EMILIA BURGARDT') THEN
    RAISE EXCEPTION 'No encuentro a EMILIA BURGARDT en la planilla: no se cambió nada. Avisale a Claude.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conrelid = 'public.propina_grupos'::regclass AND contype = 'c'
                   AND pg_get_constraintdef(oid) LIKE '%cuarto%') THEN
    RAISE EXCEPTION 'Falta el 25 %% en la propina: corré primero supabase/add_propina_25.sql.';
  END IF;
END $$;

-- 1. Los tres nuevos, al final de la planilla, con su nombre en Horarios.
INSERT INTO planilla_empleados (nombre, orden, nombres_horario)
SELECT 'AGUSTIN NUÑEZ FERNANDO', coalesce(max(orden), 0) + 1, ARRAY['Agustin Nuñez'] FROM planilla_empleados
ON CONFLICT (nombre) DO NOTHING;
INSERT INTO planilla_empleados (nombre, orden, nombres_horario)
SELECT 'AGOSTINA MAIMONE', coalesce(max(orden), 0) + 1, ARRAY['Agostina Maimone'] FROM planilla_empleados
ON CONFLICT (nombre) DO NOTHING;
INSERT INTO planilla_empleados (nombre, orden, nombres_horario)
SELECT 'AINARA', coalesce(max(orden), 0) + 1, ARRAY['Ainara'] FROM planilla_empleados
ON CONFLICT (nombre) DO NOTHING;

-- 2. Sus números del reloj.
INSERT INTO planilla_reloj_alias (userid, empleado_id, ignorar)
SELECT '677', id, false FROM planilla_empleados WHERE nombre = 'AGUSTIN NUÑEZ FERNANDO'
ON CONFLICT (userid) DO NOTHING;
INSERT INTO planilla_reloj_alias (userid, empleado_id, ignorar)
SELECT '675', id, false FROM planilla_empleados WHERE nombre = 'AGOSTINA MAIMONE'
ON CONFLICT (userid) DO NOTHING;
INSERT INTO planilla_reloj_alias (userid, empleado_id, ignorar)
SELECT '676', id, false FROM planilla_empleados WHERE nombre = 'AINARA'
ON CONFLICT (userid) DO NOTHING;

-- 3. Ramón: su nombre en Horarios (solo si no tiene ninguno).
UPDATE planilla_empleados SET nombres_horario = ARRAY['Ramon Nuñez']
WHERE nombre = 'NUÑEZ RAMON' AND cardinality(nombres_horario) = 0;

-- 4. Emilia Burgardt al 25 % en la propina de los mozos.
INSERT INTO propina_grupos (empleado_id, grupo, updated_at)
VALUES ('2068e766-6a7a-400b-817b-8d63e0178980', 'cuarto', now())
ON CONFLICT (empleado_id) DO UPDATE SET grupo = 'cuarto', updated_at = now()
WHERE propina_grupos.grupo IS DISTINCT FROM 'cuarto';

-- Verificación: los cinco, con su nombre en Horarios, su número y su porcentaje.
SELECT e.nombre AS en_la_planilla,
       array_to_string(e.nombres_horario, ', ') AS en_horarios,
       coalesce((SELECT string_agg(a.userid, ', ') FROM planilla_reloj_alias a WHERE a.empleado_id = e.id), '—') AS reloj,
       CASE (SELECT g.grupo FROM propina_grupos g WHERE g.empleado_id = e.id)
         WHEN 'cuarto' THEN 'al 25 %' WHEN 'prueba' THEN 'al 50 %' WHEN 'reducido' THEN 'al 75 %'
         WHEN 'camarero' THEN 'al 100 %' WHEN 'afuera' THEN 'no es mozo' ELSE '—' END AS propina_mozos
FROM planilla_empleados e
WHERE e.nombre IN ('AGUSTIN NUÑEZ FERNANDO', 'AGOSTINA MAIMONE', 'AINARA', 'NUÑEZ RAMON', 'EMILIA BURGARDT')
ORDER BY e.orden;
