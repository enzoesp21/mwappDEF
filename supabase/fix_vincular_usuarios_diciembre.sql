-- ============================================================
-- Planilla: vincular a los usuarios nuevos con su fila y su nombre en Horarios
--
-- Enzo, 02/12: "hubo bastantes usuarios nuevos, fijate que estén todos
-- enlazados con su horario, y principalmente los mozos con la propina".
--
-- Revisado contra la base el 02/12:
-- - 10 usuarios aprobados no estaban vinculados a su fila de la planilla
--   (Fichadas → Empleados): Facundo Viera, Alan Toledo, Uriel Zabala, Martina
--   Silvera, Rodrigo Alfaro, Emilia Burgardt, Luciano Alfaro, Alma Montes,
--   Laureano Valotta y Keren Garzón. Cada uno tiene una sola fila con su
--   nombre: se le pone su usuario.
-- - Sofía Vuotto no viene más (Enzo): se le da de baja en la planilla
--   (activo = false; no se borra nada). Su usuario de la app queda como está.
-- - Keren Garzón es runner y camarera (Enzo): su puesto en la app pasa a
--   Mozos ("Mozos y Runners"); tenía Calienta Platos.
-- - Alma, Keren y seis empleados más (Juan Prado, Mara Chapa, Adrián Moreno,
--   Mateo Villani, Camila Vidal y Lola Martorella) no tenían su "nombre en
--   Horarios" aunque figuran así, tal cual, en los horarios de noviembre: se
--   les pone.
-- - Las propinas ya cargadas están todas con su usuario, salvo Federico
--   Fernandez, Diego y Azul Pretel, que no tienen usuario en la app.
--
-- Solo completa lo que está vacío: no cambia un vínculo ni un nombre que ya
-- esté puesto. No toca fichadas, horas ni propinas. Se puede correr dos veces.
-- ============================================================

-- Freno: cada fila de la planilla y cada usuario tienen que estar, y el usuario no puede estar ya en otra fila.
DO $$
DECLARE
  v_problema text;
BEGIN
  WITH lista(nombre, profile_id) AS (VALUES
    ('VIERA FACUNDO ALEJANDRO', '183a5418-05ea-44a6-b00f-7fca7d98901d'::uuid),
    ('TOLEDO ALAN EZEQUIEL',    'e7a6e006-2bd7-4cc8-970e-dd71a7f4fc07'::uuid),
    ('URIEL ZABALA',            'ceedc78c-9269-4b67-97bd-5fe92869cf31'::uuid),
    ('MARTINA SILVERA',         '9aa67372-fc08-436d-b218-368f9cf165f6'::uuid),
    ('RODRIGO ALFARO',          '56f15acb-17d4-4345-afae-9c228e3d0a7e'::uuid),
    ('EMILIA BURGARDT',         '4467ee00-45be-4c5e-9e68-4f8b981911fd'::uuid),
    ('LUCIANO ALFARO',          'c738c65f-06d1-4378-af08-fcc67108cdc0'::uuid),
    ('MONTES ALMA',             'ab6a7ef6-d793-413a-8d5c-d1cffd612778'::uuid),
    ('LAUREANO',                '4b0c9c9b-740c-42f9-bd7b-e0ca7946b40e'::uuid),
    ('KEREN GARZON',            '3bbf0fdc-6f75-43c1-a743-d128b9102d01'::uuid)
  )
  SELECT string_agg(l.nombre, ', ') INTO v_problema
  FROM lista l
  WHERE NOT EXISTS (SELECT 1 FROM planilla_empleados e WHERE e.nombre = l.nombre)
     OR NOT EXISTS (SELECT 1 FROM profiles p WHERE p.id = l.profile_id)
     OR EXISTS (SELECT 1 FROM planilla_empleados e WHERE e.profile_id = l.profile_id AND e.nombre <> l.nombre)
     OR EXISTS (SELECT 1 FROM planilla_empleados e WHERE e.nombre = l.nombre AND e.profile_id IS NOT NULL AND e.profile_id <> l.profile_id);
  IF v_problema IS NOT NULL THEN
    RAISE EXCEPTION 'Algo cambió con: %. No se tocó nada. Avisale a Claude.', v_problema;
  END IF;
END $$;

-- 1. El usuario de cada uno.
UPDATE planilla_empleados e
SET profile_id = l.profile_id
FROM (VALUES
  ('VIERA FACUNDO ALEJANDRO', '183a5418-05ea-44a6-b00f-7fca7d98901d'::uuid),
  ('TOLEDO ALAN EZEQUIEL',    'e7a6e006-2bd7-4cc8-970e-dd71a7f4fc07'::uuid),
  ('URIEL ZABALA',            'ceedc78c-9269-4b67-97bd-5fe92869cf31'::uuid),
  ('MARTINA SILVERA',         '9aa67372-fc08-436d-b218-368f9cf165f6'::uuid),
  ('RODRIGO ALFARO',          '56f15acb-17d4-4345-afae-9c228e3d0a7e'::uuid),
  ('EMILIA BURGARDT',         '4467ee00-45be-4c5e-9e68-4f8b981911fd'::uuid),
  ('LUCIANO ALFARO',          'c738c65f-06d1-4378-af08-fcc67108cdc0'::uuid),
  ('MONTES ALMA',             'ab6a7ef6-d793-413a-8d5c-d1cffd612778'::uuid),
  ('LAUREANO',                '4b0c9c9b-740c-42f9-bd7b-e0ca7946b40e'::uuid),
  ('KEREN GARZON',            '3bbf0fdc-6f75-43c1-a743-d128b9102d01'::uuid)
) AS l(nombre, profile_id)
WHERE e.nombre = l.nombre AND e.profile_id IS NULL;

-- 2. Su nombre en Horarios, solo a quien no tiene ninguno.
UPDATE planilla_empleados e
SET nombres_horario = l.nombres
FROM (VALUES
  ('MONTES ALMA',     ARRAY['Alma']),
  ('KEREN GARZON',    ARRAY['Keren Garzon']),
  ('JUAN PRADO',      ARRAY['Juan Prado']),
  ('MARA CHAPA',      ARRAY['Mara Chapa']),
  ('ADRIAN MORENO',   ARRAY['Adrian Moreno']),
  ('MATEO VILLANI',   ARRAY['Mateo Villani']),
  ('CAMILA VIDAL',    ARRAY['Camila Vidal']),
  ('LOLA MARTORELLA', ARRAY['Lola Martorella'])
) AS l(nombre, nombres)
WHERE e.nombre = l.nombre AND cardinality(e.nombres_horario) = 0;

-- 3. Sofía Vuotto: baja en la planilla.
UPDATE planilla_empleados SET activo = false WHERE nombre = 'SOFIA VUOTTO' AND activo;

-- 4. Keren Garzón: puesto Mozos (runner y camarera).
UPDATE profiles SET puesto = 'Mozos'
WHERE id = '3bbf0fdc-6f75-43c1-a743-d128b9102d01' AND puesto IS DISTINCT FROM 'Mozos';

-- Verificación: cada uno con su usuario y su nombre en Horarios; Sofía de baja y Keren en Mozos.
SELECT e.nombre AS en_la_planilla,
       coalesce(p.full_name, '—') AS usuario_de_la_app,
       CASE WHEN cardinality(e.nombres_horario) = 0 THEN 'FALTA' ELSE array_to_string(e.nombres_horario, ', ') END AS en_horarios,
       CASE WHEN e.activo THEN 'sí' ELSE 'BAJA' END AS activo,
       coalesce(p.puesto, '—') AS puesto_en_la_app
FROM planilla_empleados e
LEFT JOIN profiles p ON p.id = e.profile_id
WHERE e.nombre IN ('VIERA FACUNDO ALEJANDRO', 'TOLEDO ALAN EZEQUIEL', 'URIEL ZABALA', 'MARTINA SILVERA',
                   'RODRIGO ALFARO', 'EMILIA BURGARDT', 'LUCIANO ALFARO', 'MONTES ALMA', 'LAUREANO',
                   'KEREN GARZON', 'SOFIA VUOTTO', 'JUAN PRADO', 'MARA CHAPA', 'ADRIAN MORENO',
                   'MATEO VILLANI', 'CAMILA VIDAL', 'LOLA MARTORELLA')
ORDER BY e.orden;
