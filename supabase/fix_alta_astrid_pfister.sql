-- ============================================================
-- Planilla: el 662 del reloj es Astrid Pfister (alta al final)
--
-- Enzo, 04/12: "662 es una chica nueva, PFISTER ASTRID". Revisado en la base:
-- el 662 ficha desde el 02/12 (02/12 18:33; 03/12 09:53 y 19:54), pero no
-- tenía nombre en el reloj ni estaba en la planilla, así que sus horas no
-- entraban. En Horarios figura como "Astrid Pfister", en Maestranza. Todavía
-- no tiene usuario de la app.
--
-- Qué hace: la suma al final de la planilla (como "Agregar" en Empleados), con
-- su nombre en Horarios, y le asocia el 662. Después, "Actualizar ahora" en la
-- planilla para que entren sus fichadas. No toca fichadas ni horas. Se puede
-- correr dos veces.
-- ============================================================

-- Freno: el 662 no puede estar asociado a otra persona.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM planilla_reloj_alias a LEFT JOIN planilla_empleados e ON e.id = a.empleado_id
             WHERE a.userid = '662' AND (a.ignorar OR e.nombre IS DISTINCT FROM 'PFISTER ASTRID')) THEN
    RAISE EXCEPTION 'El 662 del reloj ya está asociado a otra persona (o marcado para ignorar): no se cambió nada.';
  END IF;
END $$;

INSERT INTO planilla_empleados (nombre, orden, nombres_horario)
SELECT 'PFISTER ASTRID', coalesce(max(orden), 0) + 1, ARRAY['Astrid Pfister'] FROM planilla_empleados
ON CONFLICT (nombre) DO NOTHING;

UPDATE planilla_empleados SET nombres_horario = ARRAY['Astrid Pfister']
WHERE nombre = 'PFISTER ASTRID' AND cardinality(nombres_horario) = 0;

INSERT INTO planilla_reloj_alias (userid, empleado_id, ignorar)
SELECT '662', id, false FROM planilla_empleados WHERE nombre = 'PFISTER ASTRID'
ON CONFLICT (userid) DO NOTHING;

-- Verificación: una fila, con el 662, su nombre en Horarios y sus fichadas.
SELECT e.orden, e.nombre AS en_la_planilla,
       array_to_string(e.nombres_horario, ', ') AS en_horarios,
       coalesce((SELECT string_agg(a.userid, ', ') FROM planilla_reloj_alias a WHERE a.empleado_id = e.id), 'FALTA') AS reloj,
       (SELECT count(*) FROM fichadas f WHERE f.userid = '662') AS fichadas
FROM planilla_empleados e
WHERE e.nombre = 'PFISTER ASTRID';
