-- ============================================================
-- Planilla: alta de Gianna Fiore (moza), enlazada con su usuario y el reloj
--
-- Enzo, 08/12: "667 es Gianna Fiore, agendala". Revisado en la base:
-- - Su usuario de la app está aprobado (puesto Mozos, se registró el 08/12).
-- - En el reloj es el 667: una sola fichada, el 08/12 a las 16:09 (la de
--   enrolarse). No estaba en la planilla ni asociada a nadie.
-- - Todavía no figura en el horario: queda "Gianna Fiore" como su nombre en
--   Horarios. Si Facu la escribe distinto, se cambia en Fichadas → Empleados.
--
-- Qué hace: la suma al final de la planilla (como "Agregar" en Empleados), con
-- su usuario y su nombre en Horarios, y le asocia el 667 del reloj. Así sale
-- con su nombre en Fichadas, sus horas entran en la planilla y "Traer horas
-- del reloj" de la propina la trae. No toca fichadas, horas ni propinas. Se
-- puede correr dos veces.
-- ============================================================

-- Freno: el usuario tiene que estar, y ni el 667 ni el usuario pueden ser de otra fila.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = 'd39dbec3-b07c-4b67-9512-48301a4f3a42' AND btrim(full_name) = 'Gianna Fiore') THEN
    RAISE EXCEPTION 'No encuentro el usuario de Gianna Fiore: no se cambió nada. Avisale a Claude.';
  END IF;
  IF EXISTS (SELECT 1 FROM planilla_reloj_alias a LEFT JOIN planilla_empleados e ON e.id = a.empleado_id
             WHERE a.userid = '667' AND (a.ignorar OR e.nombre IS DISTINCT FROM 'GIANNA FIORE')) THEN
    RAISE EXCEPTION 'El 667 del reloj ya está asociado a otra persona (o marcado para ignorar): no se cambió nada.';
  END IF;
  IF EXISTS (SELECT 1 FROM planilla_empleados
             WHERE profile_id = 'd39dbec3-b07c-4b67-9512-48301a4f3a42' AND nombre <> 'GIANNA FIORE') THEN
    RAISE EXCEPTION 'El usuario de Gianna Fiore ya está enlazado a otra fila de la planilla: no se cambió nada.';
  END IF;
END $$;

-- 1. Al final de la planilla, con su usuario y su nombre en Horarios.
INSERT INTO planilla_empleados (nombre, orden, profile_id, nombres_horario)
SELECT 'GIANNA FIORE', coalesce(max(orden), 0) + 1, 'd39dbec3-b07c-4b67-9512-48301a4f3a42', ARRAY['Gianna Fiore']
FROM planilla_empleados
ON CONFLICT (nombre) DO NOTHING;

UPDATE planilla_empleados
SET profile_id = coalesce(profile_id, 'd39dbec3-b07c-4b67-9512-48301a4f3a42'),
    nombres_horario = CASE WHEN cardinality(nombres_horario) = 0 THEN ARRAY['Gianna Fiore'] ELSE nombres_horario END
WHERE nombre = 'GIANNA FIORE';

-- 2. El 667 del reloj es ella.
INSERT INTO planilla_reloj_alias (userid, empleado_id, ignorar)
SELECT '667', id, false FROM planilla_empleados WHERE nombre = 'GIANNA FIORE'
ON CONFLICT (userid) DO NOTHING;

-- Verificación: una fila, con su usuario, su nombre en Horarios y el 667.
SELECT e.orden, e.nombre AS en_la_planilla,
       coalesce(p.full_name, 'FALTA') AS usuario_de_la_app,
       array_to_string(e.nombres_horario, ', ') AS en_horarios,
       coalesce((SELECT string_agg(a.userid, ', ') FROM planilla_reloj_alias a WHERE a.empleado_id = e.id), 'FALTA') AS reloj
FROM planilla_empleados e
LEFT JOIN profiles p ON p.id = e.profile_id
WHERE e.nombre = 'GIANNA FIORE';
