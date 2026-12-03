-- ============================================================
-- Planilla: alta de Rocío Correa (moza), enlazada con su usuario y su horario
--
-- Enzo, 03/12: "se registró Rocío Correa". Revisado en la base:
-- - Su usuario de la app está aprobado (puesto Mozos).
-- - En el horario figura como "Rocio Correa", en Camareros y runners.
-- - En el reloj ya está cargada con el número 287 ("ROCIO CORREA"), pero
--   todavía no fichó y no estaba en la planilla ni asociada a nadie.
--
-- Sin esto, cuando fiche, sus horas no entran en la planilla (un número del
-- reloj sin asociar queda esperando en Fichadas → Reloj) y "Traer horas del
-- reloj" de la propina no la trae.
--
-- Qué hace: la suma al final de la planilla (como "Agregar" en Empleados), con
-- su usuario y su nombre en Horarios, y le asocia el 287 del reloj. No toca
-- fichadas, horas ni propinas. Se puede correr dos veces.
-- ============================================================

-- Freno: el usuario tiene que estar, y ni el 287 ni el usuario pueden ser de otra fila.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = '58313fc5-86b3-4318-b862-23d104b7162d' AND btrim(full_name) = 'Rocio Correa') THEN
    RAISE EXCEPTION 'No encuentro el usuario de Rocio Correa: no se cambió nada. Avisale a Claude.';
  END IF;
  IF EXISTS (SELECT 1 FROM planilla_reloj_alias a LEFT JOIN planilla_empleados e ON e.id = a.empleado_id
             WHERE a.userid = '287' AND (a.ignorar OR e.nombre IS DISTINCT FROM 'ROCIO CORREA')) THEN
    RAISE EXCEPTION 'El 287 del reloj ya está asociado a otra persona (o marcado para ignorar): no se cambió nada.';
  END IF;
  IF EXISTS (SELECT 1 FROM planilla_empleados
             WHERE profile_id = '58313fc5-86b3-4318-b862-23d104b7162d' AND nombre <> 'ROCIO CORREA') THEN
    RAISE EXCEPTION 'El usuario de Rocio Correa ya está enlazado a otra fila de la planilla: no se cambió nada.';
  END IF;
END $$;

-- 1. Al final de la planilla, con su usuario y su nombre en Horarios.
INSERT INTO planilla_empleados (nombre, orden, profile_id, nombres_horario)
SELECT 'ROCIO CORREA', coalesce(max(orden), 0) + 1, '58313fc5-86b3-4318-b862-23d104b7162d', ARRAY['Rocio Correa']
FROM planilla_empleados
ON CONFLICT (nombre) DO NOTHING;

UPDATE planilla_empleados
SET profile_id = coalesce(profile_id, '58313fc5-86b3-4318-b862-23d104b7162d'),
    nombres_horario = CASE WHEN cardinality(nombres_horario) = 0 THEN ARRAY['Rocio Correa'] ELSE nombres_horario END
WHERE nombre = 'ROCIO CORREA';

-- 2. El 287 del reloj es ella.
INSERT INTO planilla_reloj_alias (userid, empleado_id, ignorar)
SELECT '287', id, false FROM planilla_empleados WHERE nombre = 'ROCIO CORREA'
ON CONFLICT (userid) DO NOTHING;

-- Verificación: una fila, con su usuario, su nombre en Horarios y el 287.
SELECT e.orden, e.nombre AS en_la_planilla,
       coalesce(p.full_name, 'FALTA') AS usuario_de_la_app,
       array_to_string(e.nombres_horario, ', ') AS en_horarios,
       coalesce((SELECT string_agg(a.userid, ', ') FROM planilla_reloj_alias a WHERE a.empleado_id = e.id), 'FALTA') AS reloj
FROM planilla_empleados e
LEFT JOIN profiles p ON p.id = e.profile_id
WHERE e.nombre = 'ROCIO CORREA';
