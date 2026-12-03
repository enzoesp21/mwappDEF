-- ============================================================
-- Mesas personalizadas: aviso 5 días antes y la víspera a los involucrados
--
-- Enzo, 03/12: "que les llegue una notificación 4 o 5 días antes de un evento
-- a los que están involucrados". Eligió:
--   - solo las mesas personalizadas (no bodas ni XV);
--   - a los de las tildes (Paz, Bruno, Facu, Nahue, Enzo y Luciano: los de
--     eventos_tareas);
--   - 5 días antes a todos, y la víspera solo a quien todavía no tildó lo suyo;
--   - a la campanita y al teléfono.
--
-- Qué hace:
-- - eventos_avisos: qué aviso le llegó a quién y de qué mesa. Así nunca llega
--   dos veces el mismo. Si a la mesa le cambian la fecha, se vuelve a avisar.
-- - avisar_mesas(): arma los avisos del día y los pone en la campanita
--   (notifications). Una mesa cargada con menos de 5 días también avisa, el
--   día que se carga (desde el día siguiente). La de mañana avisa solo a quien
--   le falta tildar.
-- - Todos los días a las 10:07 de Argentina (13:07 UTC) Supabase corre
--   avisar_mesas() y llama a la app (/api/avisos/mesas, con la clave de
--   planilla_config, como la planilla) para que mande los avisos al teléfono
--   de los que tocaron "Activar avisos". Para eso la app usa
--   avisos_mesas_para_push() y avisos_push_vencida(), que piden la clave.
-- - Al terminar de correr este SQL ya manda los de hoy.
--
-- Necesita add_eventos_tildes.sql y add_avisos_pedidos.sql. No toca ninguna
-- mesa ni ninguna tilde. Se puede correr dos veces: no duplica avisos ni la
-- tarea programada.
-- ============================================================

-- Freno: tiene que estar todo lo que usa.
DO $$
BEGIN
  IF to_regclass('public.eventos_tareas') IS NULL OR to_regclass('public.eventos_tildes') IS NULL THEN
    RAISE EXCEPTION 'Faltan las tildes de las mesas: corré primero supabase/add_eventos_tildes.sql.';
  END IF;
  IF to_regclass('public.push_suscripciones') IS NULL THEN
    RAISE EXCEPTION 'Faltan los avisos al teléfono: corré primero supabase/add_avisos_pedidos.sql.';
  END IF;
  IF to_regclass('public.notifications') IS NULL THEN
    RAISE EXCEPTION 'Falta la campanita (tabla notifications).';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM planilla_config WHERE id = 1) THEN
    RAISE EXCEPTION 'Falta planilla_config (la clave y la dirección de la app): corré primero supabase/add_planilla_proceso.sql.';
  END IF;
  IF to_regnamespace('cron') IS NULL THEN
    RAISE EXCEPTION 'Falta pg_cron (las tareas programadas): corré primero supabase/add_planilla_proceso.sql.';
  END IF;
END $$;

-- 1. Qué aviso le llegó a quién.
CREATE TABLE IF NOT EXISTS eventos_avisos (
  evento_id    uuid NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
  profile_id   uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  -- 'antes': hasta 5 días antes, a todos. 'vispera': el día anterior, a quien le falta tildar.
  tipo         text NOT NULL CHECK (tipo IN ('antes', 'vispera')),
  -- La fecha de la mesa cuando se avisó: si cambia, se vuelve a avisar.
  fecha        date NOT NULL,
  mensaje      text NOT NULL,
  creado_en    timestamptz NOT NULL DEFAULT now(),
  push_enviado boolean NOT NULL DEFAULT false,
  PRIMARY KEY (evento_id, profile_id, tipo, fecha)
);
ALTER TABLE eventos_avisos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON eventos_avisos FROM anon, authenticated;

-- 2. Los avisos del día, a la campanita. Devuelve cuántos salieron.
CREATE OR REPLACE FUNCTION avisar_mesas()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hoy date := (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
  v_n integer;
BEGIN
  WITH resp AS (
    SELECT e.id AS evento_id, e.fecha, e.nombre, e.comida, e.hora, e.pax, e.salon,
           p.id AS profile_id,
           string_agg(lower(t.tarea), ', ' ORDER BY t.orden) AS tareas,
           string_agg(lower(t.tarea), ', ' ORDER BY t.orden) FILTER (
             WHERE NOT EXISTS (SELECT 1 FROM eventos_tildes x WHERE x.evento_id = e.id AND x.tarea = t.clave)
           ) AS faltan
    FROM eventos e
    CROSS JOIN eventos_tareas t
    JOIN profiles p ON p.id = ANY (t.personas) AND p.status = 'approved'
    WHERE e.tipo = 'mesa'
      AND e.fecha BETWEEN v_hoy + 1 AND v_hoy + 5
    GROUP BY e.id, p.id
  ),
  textos AS (
    SELECT r.*,
           (ARRAY['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'])[extract(dow FROM r.fecha)::int + 1]
             || ' ' || to_char(r.fecha, 'DD/MM') AS dia,
           r.comida || coalesce(' ' || to_char(r.hora, 'HH24:MI'), '')
             || coalesce(', ' || r.pax || ' pax', '')
             || coalesce(', ' || nullif(btrim(r.salon), ''), '') AS detalle
    FROM resp r
  ),
  avisos AS (
    SELECT evento_id, profile_id, 'antes' AS tipo, fecha,
           'En ' || (fecha - v_hoy) || ' días (' || dia || '): mesa personalizada ' || nombre
             || ' · ' || detalle || '. Lo tuyo: ' || tareas || '.'
             || CASE WHEN faltan IS NULL THEN ' Ya lo tenés tildado.' ELSE ' Leela en Eventos y tildá lo tuyo.' END
             AS mensaje
    FROM textos
    WHERE fecha >= v_hoy + 2
    UNION ALL
    SELECT evento_id, profile_id, 'vispera', fecha,
           'Mañana (' || dia || '): mesa personalizada ' || nombre || ' · ' || detalle
             || '. Te falta tildar: ' || faltan || '.'
    FROM textos
    WHERE fecha = v_hoy + 1 AND faltan IS NOT NULL
  ),
  nuevos AS (
    INSERT INTO eventos_avisos (evento_id, profile_id, tipo, fecha, mensaje)
    SELECT evento_id, profile_id, tipo, fecha, mensaje FROM avisos
    ON CONFLICT DO NOTHING
    RETURNING profile_id, mensaje
  )
  INSERT INTO notifications (user_id, message)
  SELECT profile_id, mensaje FROM nuevos;

  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;
REVOKE ALL ON FUNCTION avisar_mesas() FROM PUBLIC, anon, authenticated;

-- 3. Para la app: los avisos que todavía no salieron al teléfono, con cada
--    teléfono de esa persona. Los marca como enviados. Solo con la clave.
CREATE OR REPLACE FUNCTION avisos_mesas_para_push(p_clave text)
RETURNS TABLE (endpoint text, p256dh text, auth text, mensaje text, url text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
BEGIN
  IF p_clave IS NULL OR NOT EXISTS (SELECT 1 FROM planilla_config c WHERE c.id = 1 AND c.clave = p_clave) THEN
    RAISE EXCEPTION 'Clave inválida.' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  WITH marcados AS (
    UPDATE eventos_avisos a
    SET push_enviado = true
    WHERE NOT a.push_enviado AND a.creado_en > now() - interval '2 days'
    RETURNING a.profile_id, a.mensaje, a.fecha
  )
  SELECT s.endpoint, s.p256dh, s.auth, m.mensaje,
         CASE WHEN pr.role = 'admin' THEN '/admin/eventos' ELSE '/dashboard/eventos' END
           || '?mes=' || to_char(m.fecha, 'YYYY-MM') || '&dia=' || to_char(m.fecha, 'YYYY-MM-DD')
  FROM marcados m
  JOIN push_suscripciones s ON s.user_id = m.profile_id
  JOIN profiles pr ON pr.id = m.profile_id;
END;
$$;
REVOKE ALL ON FUNCTION avisos_mesas_para_push(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION avisos_mesas_para_push(text) TO anon, authenticated;

-- 4. Para la app: borrar un teléfono que ya no recibe avisos. Solo con la clave.
CREATE OR REPLACE FUNCTION avisos_push_vencida(p_clave text, p_endpoint text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_clave IS NULL OR NOT EXISTS (SELECT 1 FROM planilla_config c WHERE c.id = 1 AND c.clave = p_clave) THEN
    RAISE EXCEPTION 'Clave inválida.' USING ERRCODE = '42501';
  END IF;
  DELETE FROM push_suscripciones WHERE endpoint = p_endpoint;
END;
$$;
REVOKE ALL ON FUNCTION avisos_push_vencida(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION avisos_push_vencida(text, text) TO anon, authenticated;

-- 5. Todos los días a las 10:07 de Argentina. Con el mismo nombre, volver a
--    correrlo actualiza la tarea en vez de duplicarla.
SELECT cron.schedule(
  'avisos-mesas',
  '7 13 * * *',
  $cron$
  SELECT public.avisar_mesas();
  SELECT net.http_post(
    url := (SELECT url FROM public.planilla_config WHERE id = 1) || '/api/avisos/mesas',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-clave', (SELECT clave FROM public.planilla_config WHERE id = 1)),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $cron$
);

-- 6. Los de hoy, ya: a la campanita ahora y al teléfono cuando termina este SQL.
SELECT avisar_mesas() AS avisos_de_hoy_a_la_campanita;
SELECT net.http_post(
  url := (SELECT url FROM planilla_config WHERE id = 1) || '/api/avisos/mesas',
  headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'x-clave', (SELECT clave FROM planilla_config WHERE id = 1)),
  body := '{}'::jsonb,
  timeout_milliseconds := 30000
) AS llamada_a_la_app;

-- Verificación: la tarea, y por cada uno de los involucrados cuántos teléfonos
-- tienen los avisos activados y los avisos que le salieron hoy.
SELECT 'tarea de todos los días a las 10:07' AS que,
       CASE WHEN EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'avisos-mesas' AND active)
            THEN 'listo' ELSE 'FALTA' END AS resultado
UNION ALL
SELECT p.full_name || ' (' || t.encargado || ')',
       (SELECT count(*) FROM push_suscripciones s WHERE s.user_id = p.id) || ' teléfono(s) con avisos · '
       || (SELECT count(*) FROM eventos_avisos a
           WHERE a.profile_id = p.id AND a.creado_en > now() - interval '1 day') || ' aviso(s) hoy'
FROM eventos_tareas t
JOIN profiles p ON p.id = ANY (t.personas);
