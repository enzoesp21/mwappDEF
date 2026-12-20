-- ============================================================
-- Planilla: alta de Daiana (672) y Soledad (673), con su usuario y su horario
--
-- Enzo, 15/12: "672 es Daiana y 673 es Soledad". Revisado en la base:
-- - Daiana Garzia: usuario aprobado (puesto Commis). En el horario figura como
--   "Daiana" en Camareros y runners (desde la semana del 14/12). El 672
--   todavía no fichó.
-- - Soledad Estefanía: usuario aprobado (puesto Commis). En el horario figura
--   como "Soledad" en Camareros y runners (semana del 21/12). El 673 fichó una
--   vez, el domingo 13/12 a las 16:09 (la de enrolarse).
-- - Ninguna de las dos estaba en la planilla.
--
-- Qué hace: las suma al final de la planilla (como "Agregar" en Empleados), con
-- su usuario y su nombre en Horarios, y les asocia su número del reloj. Así
-- salen con su nombre en Fichadas, ven su horario y sus horas entran en la
-- planilla. No toca fichadas, horas ni propinas. Se puede correr dos veces.
-- ============================================================

-- Freno: los usuarios tienen que estar, y ni los números ni los usuarios pueden ser de otra fila.
DO $$
BEGIN
  IF (SELECT count(*) FROM profiles WHERE id IN (
        '24207a73-a6a9-4508-9e5f-eff86c1000a8', '1c27a4df-e366-4611-8adc-bb0e5518ae4f')) <> 2 THEN
    RAISE EXCEPTION 'No encuentro el usuario de Daiana o el de Soledad: no se cambió nada. Avisale a Claude.';
  END IF;
  IF EXISTS (SELECT 1 FROM planilla_reloj_alias a LEFT JOIN planilla_empleados e ON e.id = a.empleado_id
             WHERE (a.userid = '672' AND (a.ignorar OR e.nombre IS DISTINCT FROM 'DAIANA GARZIA'))
                OR (a.userid = '673' AND (a.ignorar OR e.nombre IS DISTINCT FROM 'SOLEDAD ESTEFANIA'))) THEN
    RAISE EXCEPTION 'El 672 o el 673 del reloj ya están asociados a otra persona: no se cambió nada.';
  END IF;
  IF EXISTS (SELECT 1 FROM planilla_empleados
             WHERE (profile_id = '24207a73-a6a9-4508-9e5f-eff86c1000a8' AND nombre <> 'DAIANA GARZIA')
                OR (profile_id = '1c27a4df-e366-4611-8adc-bb0e5518ae4f' AND nombre <> 'SOLEDAD ESTEFANIA')) THEN
    RAISE EXCEPTION 'El usuario de Daiana o el de Soledad ya está enlazado a otra fila de la planilla: no se cambió nada.';
  END IF;
END $$;

-- 1. Al final de la planilla, con su usuario y su nombre en Horarios.
INSERT INTO planilla_empleados (nombre, orden, profile_id, nombres_horario)
SELECT 'DAIANA GARZIA', coalesce(max(orden), 0) + 1, '24207a73-a6a9-4508-9e5f-eff86c1000a8', ARRAY['Daiana']
FROM planilla_empleados
ON CONFLICT (nombre) DO NOTHING;
INSERT INTO planilla_empleados (nombre, orden, profile_id, nombres_horario)
SELECT 'SOLEDAD ESTEFANIA', coalesce(max(orden), 0) + 1, '1c27a4df-e366-4611-8adc-bb0e5518ae4f', ARRAY['Soledad']
FROM planilla_empleados
ON CONFLICT (nombre) DO NOTHING;

-- 2. Sus números del reloj.
INSERT INTO planilla_reloj_alias (userid, empleado_id, ignorar)
SELECT '672', id, false FROM planilla_empleados WHERE nombre = 'DAIANA GARZIA'
ON CONFLICT (userid) DO NOTHING;
INSERT INTO planilla_reloj_alias (userid, empleado_id, ignorar)
SELECT '673', id, false FROM planilla_empleados WHERE nombre = 'SOLEDAD ESTEFANIA'
ON CONFLICT (userid) DO NOTHING;

-- Verificación: dos filas, con su usuario, su nombre en Horarios y su número.
SELECT e.orden, e.nombre AS en_la_planilla,
       coalesce(p.full_name, 'FALTA') AS usuario_de_la_app,
       array_to_string(e.nombres_horario, ', ') AS en_horarios,
       coalesce((SELECT string_agg(a.userid, ', ') FROM planilla_reloj_alias a WHERE a.empleado_id = e.id), 'FALTA') AS reloj
FROM planilla_empleados e
LEFT JOIN profiles p ON p.id = e.profile_id
WHERE e.nombre IN ('DAIANA GARZIA', 'SOLEDAD ESTEFANIA')
ORDER BY e.orden;
