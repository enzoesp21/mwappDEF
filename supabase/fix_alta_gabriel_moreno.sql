-- ============================================================
-- Planilla: el 682 del reloj es Gabriel Moreno (alta al final)
--
-- Enzo, 04/12: "682 es Gabriel Moreno". Revisado en la base: el 682 fichó por
-- primera vez el 03/12 a las 19:52, pero no tenía nombre en el reloj ni estaba
-- en la planilla, así que esa fichada (y las que vengan) no entraban en las
-- horas. Todavía no figura en Horarios ni tiene usuario de la app.
--
-- Qué hace: lo suma al final de la planilla (como "Agregar" en Empleados) y le
-- asocia el 682. Su sector, su nombre en Horarios y su usuario se completan
-- en Fichadas → Empleados cuando estén. Después, "Actualizar ahora" en la
-- planilla para que entre la fichada del 03/12. No toca fichadas ni horas. Se
-- puede correr dos veces.
-- ============================================================

-- Freno: el 682 no puede estar asociado a otra persona.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM planilla_reloj_alias a LEFT JOIN planilla_empleados e ON e.id = a.empleado_id
             WHERE a.userid = '682' AND (a.ignorar OR e.nombre IS DISTINCT FROM 'GABRIEL MORENO')) THEN
    RAISE EXCEPTION 'El 682 del reloj ya está asociado a otra persona (o marcado para ignorar): no se cambió nada.';
  END IF;
END $$;

INSERT INTO planilla_empleados (nombre, orden)
SELECT 'GABRIEL MORENO', coalesce(max(orden), 0) + 1 FROM planilla_empleados
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO planilla_reloj_alias (userid, empleado_id, ignorar)
SELECT '682', id, false FROM planilla_empleados WHERE nombre = 'GABRIEL MORENO'
ON CONFLICT (userid) DO NOTHING;

-- Verificación: una fila, con el 682 y su fichada.
SELECT e.orden, e.nombre AS en_la_planilla,
       coalesce((SELECT string_agg(a.userid, ', ') FROM planilla_reloj_alias a WHERE a.empleado_id = e.id), 'FALTA') AS reloj,
       (SELECT count(*) FROM fichadas f WHERE f.userid = '682') AS fichadas
FROM planilla_empleados e
WHERE e.nombre = 'GABRIEL MORENO';
