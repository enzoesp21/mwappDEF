-- ============================================================
-- Mesas personalizadas: cada uno tilda que ya leyó la mesa y sabe qué hacer
--
-- Enzo, 02/12: "cuando hay una mesa personalizada con propuesta (no boda,
-- fiesta de XV y demás), Bruno, Pachi, Nahue, Luciano Pelizardi, Facu y yo
-- podamos poner que lo leímos o TILDAR que ya está registrado y sabemos qué
-- tenemos que hacer":
--   Paz:     la reserva
--   Bruno:   fiambres y stock de bebidas y vinos
--   Facu:    pedido de lomos, fiambres y resto de mercadería
--   Nahue:   es el pastelero, se encarga de los brownies
--   Enzo:    personal necesario, armado de la mesa el día previo
--   Luciano: avisarle a cocina de la mesa
--
-- Qué hace:
-- - eventos_tareas: las seis tareas, en orden, con quién la tilda (sus
--   usuarios: Facu tiene dos). Para cambiar a alguien, se cambia acá.
-- - eventos_tildes: quién tildó qué en cada mesa y cuándo.
-- - Solo en las mesas personalizadas (tipo 'mesa'), no en los eventos privados.
-- - Cada uno tilda (o destilda) solo su tarea, con tildar_evento(). Nadie
--   escribe directo en las tablas.
-- - Las ve quien ve el calendario (los admin y quien tiene "Eventos").
-- - Si a una mesa le cambian la fecha, la hora, la comida, los pax, el salón o
--   el menú y detalles, se borran sus tildes: hay que volver a leerla.
-- - mis_mesas_sin_tildar(): las mesas de hoy en adelante en las que a quien
--   pregunta le falta tildar lo suyo (para el aviso en el menú y en Inicio).
--
-- No toca ninguna mesa ni ningún evento. Se puede correr dos veces: no
-- duplica nada ni pisa a quién se le asignó cada tarea si después se cambió.
-- ============================================================

-- Freno: tiene que estar el calendario, y los usuarios de los seis tienen que ser los que eran.
DO $$
DECLARE
  v_faltan text;
BEGIN
  IF to_regclass('public.eventos') IS NULL OR to_regprocedure('public.puede_ver_eventos()') IS NULL THEN
    RAISE EXCEPTION 'Falta el calendario de eventos: corré primero supabase/add_eventos.sql.';
  END IF;
  SELECT string_agg(esperado.nombre, ', ') INTO v_faltan
  FROM (VALUES
    ('2ef889c8-dca3-4fce-ae9d-646faa5cdc2c'::uuid, 'Paz Rave'),
    ('bf9e5c40-b9bf-4eb9-a2b3-aec309613139'::uuid, 'Bruno Molina'),
    ('24088d68-47b5-4da1-ad75-7c8e91e3fd5b'::uuid, 'Facundo Nuñez'),
    ('e27cdacf-5373-4800-87e1-3df18f50e33c'::uuid, 'Facundo Nuñez'),
    ('5b618e67-9b8c-4330-b54f-39d440002889'::uuid, 'Nahuel Baldiviezo'),
    ('39505461-9001-4230-b180-e83d182f6e63'::uuid, 'Enzo Espiño'),
    ('acdbc271-6077-4697-9661-42b3501fbc77'::uuid, 'Luciano Pelizardi')
  ) AS esperado(id, nombre)
  WHERE NOT EXISTS (SELECT 1 FROM profiles p WHERE p.id = esperado.id AND btrim(p.full_name) = esperado.nombre);
  IF v_faltan IS NOT NULL THEN
    RAISE EXCEPTION 'No encuentro estos usuarios como estaban: %. No se cambió nada. Avisale a Claude.', v_faltan;
  END IF;
END $$;

-- 1. Las tareas y quién tilda cada una.
CREATE TABLE IF NOT EXISTS eventos_tareas (
  clave      text PRIMARY KEY CHECK (clave ~ '^[a-z_]{2,30}$'),
  orden      int  NOT NULL,
  tarea      text NOT NULL CHECK (char_length(btrim(tarea)) BETWEEN 1 AND 120),
  -- Cómo se lo nombra en la pantalla: "Paz", "Facu".
  encargado  text NOT NULL CHECK (char_length(btrim(encargado)) BETWEEN 1 AND 40),
  -- Los usuarios que la pueden tildar (alguien puede tener dos).
  personas   uuid[] NOT NULL DEFAULT '{}'
);

INSERT INTO eventos_tareas (clave, orden, tarea, encargado, personas) VALUES
  ('reserva',    1, 'La reserva', 'Paz', ARRAY['2ef889c8-dca3-4fce-ae9d-646faa5cdc2c']::uuid[]),
  ('bebidas',    2, 'Fiambres y stock de bebidas y vinos', 'Bruno', ARRAY['bf9e5c40-b9bf-4eb9-a2b3-aec309613139']::uuid[]),
  ('mercaderia', 3, 'Pedido de lomos, fiambres y resto de mercadería', 'Facu',
                 ARRAY['24088d68-47b5-4da1-ad75-7c8e91e3fd5b', 'e27cdacf-5373-4800-87e1-3df18f50e33c']::uuid[]),
  ('brownies',   4, 'Los brownies (pastelería)', 'Nahue', ARRAY['5b618e67-9b8c-4330-b54f-39d440002889']::uuid[]),
  ('personal',   5, 'Personal necesario y armado de la mesa el día previo', 'Enzo',
                 ARRAY['39505461-9001-4230-b180-e83d182f6e63']::uuid[]),
  ('cocina',     6, 'Avisarle a cocina de la mesa', 'Luciano', ARRAY['acdbc271-6077-4697-9661-42b3501fbc77']::uuid[])
ON CONFLICT (clave) DO NOTHING;

-- 2. Las tildes: una por mesa y tarea.
CREATE TABLE IF NOT EXISTS eventos_tildes (
  evento_id  uuid NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
  tarea      text NOT NULL REFERENCES eventos_tareas(clave) ON DELETE CASCADE,
  hecho_por  uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  hecho_en   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (evento_id, tarea)
);

-- 3. Quién las ve: quien ve el calendario. Nadie escribe directo.
ALTER TABLE eventos_tareas ENABLE ROW LEVEL SECURITY;
ALTER TABLE eventos_tildes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS eventos_tareas_ver ON eventos_tareas;
CREATE POLICY eventos_tareas_ver ON eventos_tareas FOR SELECT TO authenticated USING (puede_ver_eventos());

DROP POLICY IF EXISTS eventos_tildes_ver ON eventos_tildes;
CREATE POLICY eventos_tildes_ver ON eventos_tildes FOR SELECT TO authenticated USING (puede_ver_eventos());

REVOKE INSERT, UPDATE, DELETE ON eventos_tareas, eventos_tildes FROM anon, authenticated;
GRANT SELECT ON eventos_tareas, eventos_tildes TO authenticated;

-- 4. Tildar o destildar lo suyo.
CREATE OR REPLACE FUNCTION tildar_evento(p_evento uuid, p_tarea text, p_listo boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tipo text;
  v_tarea eventos_tareas%ROWTYPE;
BEGIN
  IF NOT puede_ver_eventos() THEN
    RAISE EXCEPTION 'No tenés permiso para el calendario de eventos.' USING ERRCODE = '42501';
  END IF;
  SELECT tipo INTO v_tipo FROM eventos WHERE id = p_evento;
  IF v_tipo IS NULL THEN
    RAISE EXCEPTION 'Esa mesa ya no está: puede que la hayan borrado.';
  END IF;
  IF v_tipo <> 'mesa' THEN
    RAISE EXCEPTION 'Las tildes son solo para las mesas personalizadas.';
  END IF;
  SELECT * INTO v_tarea FROM eventos_tareas WHERE clave = p_tarea;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No existe esa tarea.';
  END IF;
  IF NOT (auth.uid() = ANY (v_tarea.personas)) THEN
    RAISE EXCEPTION 'Esa la tilda %: cada uno tilda solo lo suyo.', v_tarea.encargado USING ERRCODE = '42501';
  END IF;

  IF p_listo THEN
    INSERT INTO eventos_tildes (evento_id, tarea, hecho_por) VALUES (p_evento, p_tarea, auth.uid())
    ON CONFLICT (evento_id, tarea) DO NOTHING;
  ELSE
    DELETE FROM eventos_tildes WHERE evento_id = p_evento AND tarea = p_tarea;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION tildar_evento(uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION tildar_evento(uuid, text, boolean) TO authenticated;

-- 5. Si cambia lo que hay que saber de una mesa, sus tildes se borran.
CREATE OR REPLACE FUNCTION eventos_borrar_tildes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.fecha IS DISTINCT FROM OLD.fecha
     OR NEW.hora IS DISTINCT FROM OLD.hora
     OR NEW.comida IS DISTINCT FROM OLD.comida
     OR NEW.pax IS DISTINCT FROM OLD.pax
     OR NEW.salon IS DISTINCT FROM OLD.salon
     OR NEW.notas IS DISTINCT FROM OLD.notas
     OR NEW.tipo IS DISTINCT FROM OLD.tipo THEN
    DELETE FROM eventos_tildes WHERE evento_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS eventos_borrar_tildes ON eventos;
CREATE TRIGGER eventos_borrar_tildes AFTER UPDATE ON eventos
  FOR EACH ROW EXECUTE FUNCTION eventos_borrar_tildes();

-- 6. Lo que le falta tildar a quien pregunta, de hoy (en Argentina) en adelante.
CREATE OR REPLACE FUNCTION mis_mesas_sin_tildar()
RETURNS TABLE (evento_id uuid, fecha date, nombre text, tarea text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT e.id, e.fecha, e.nombre, t.tarea
  FROM eventos e
  JOIN eventos_tareas t ON auth.uid() = ANY (t.personas)
  WHERE e.tipo = 'mesa'
    AND e.fecha >= (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
    AND puede_ver_eventos()
    AND NOT EXISTS (SELECT 1 FROM eventos_tildes x WHERE x.evento_id = e.id AND x.tarea = t.clave)
  ORDER BY e.fecha, e.hora NULLS LAST, t.orden;
$$;
REVOKE ALL ON FUNCTION mis_mesas_sin_tildar() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION mis_mesas_sin_tildar() TO authenticated;

-- Verificación: las seis tareas con quién las tilda, y cuántas mesas de hoy en
-- adelante le faltan a cada uno (al principio, todas).
SELECT t.orden,
       t.encargado AS quien,
       t.tarea,
       (SELECT string_agg(p.full_name || CASE WHEN p.role = 'admin' THEN ' (admin)' ELSE '' END, ', ')
        FROM profiles p WHERE p.id = ANY (t.personas)) AS usuarios,
       (SELECT count(*) FROM eventos e
        WHERE e.tipo = 'mesa'
          AND e.fecha >= (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
          AND NOT EXISTS (SELECT 1 FROM eventos_tildes x WHERE x.evento_id = e.id AND x.tarea = t.clave)) AS mesas_sin_tildar
FROM eventos_tareas t
ORDER BY t.orden;
