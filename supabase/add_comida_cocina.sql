-- ============================================================
-- Comida del personal: lo de hoy para la cocina, y el aviso para anotarse
--
-- Enzo, 04/12: "todos los sábados y domingos el personal tiene que anotarse
-- en las comidas de la semana siguiente", "los de cocina que vean cuántos son
-- para almorzar, y en la cena que no cuente a los que se fueron temprano".
-- Eligió:
--   - anotarse solo el sábado y el domingo hasta las 21 (eso lo frena la app);
--   - el contador lo ve el puesto Cocina (y los encargados);
--   - en la cena no cuenta quien ya se fue, salvo que el horario de hoy diga
--     que vuelve a la noche ("11C" un día con noche, o "+ NOCHE").
--
-- Qué hace:
-- 1) comida_de_hoy(): una fila por cada comida anotada para hoy, SIN el nombre
--    (una clave por persona), con el menú, si el horario publicado de hoy dice
--    que vuelve a la noche y, para la cena, sus fichadas de las últimas 48 h
--    (solo la hora y la tecla). La app cuenta con eso (lib/comida-cocina.ts).
--    Solo la pueden usar el puesto Cocina y los admin.
-- 2) avisar_comida(): a la campanita de cada uno que todavía no se anotó para
--    la semana que viene. Lo corre Supabase el sábado a las 10:07 y el domingo
--    a las 17:07 (Argentina). Nunca dos veces el mismo día a la misma persona.
--
-- No toca ninguna comida anotada, ningún horario ni ninguna fichada. Se puede
-- correr dos veces.
-- ============================================================

-- Freno: tiene que estar lo que usa.
DO $$
BEGIN
  IF to_regclass('public.meal_signups') IS NULL THEN
    RAISE EXCEPTION 'Falta la comida semanal (meal_signups).';
  END IF;
  IF to_regclass('public.planilla_empleados') IS NULL OR to_regclass('public.planilla_reloj_alias') IS NULL THEN
    RAISE EXCEPTION 'Falta la planilla: corré primero supabase/add_fichadas_planilla.sql.';
  END IF;
  IF to_regclass('public.fichadas') IS NULL OR to_regclass('public.schedule_weeks') IS NULL THEN
    RAISE EXCEPTION 'Faltan las fichadas o los horarios.';
  END IF;
  IF to_regclass('public.notifications') IS NULL THEN
    RAISE EXCEPTION 'Falta la campanita (tabla notifications).';
  END IF;
  IF to_regnamespace('cron') IS NULL THEN
    RAISE EXCEPTION 'Falta pg_cron: corré primero supabase/add_planilla_proceso.sql.';
  END IF;
END $$;

-- 1. Lo de hoy, para la cocina -------------------------------------------------

CREATE OR REPLACE FUNCTION comida_de_hoy()
RETURNS TABLE (persona bigint, comida text, preferencia text, vuelve_noche boolean, fichadas jsonb)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_hoy   date := (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
  v_ini   date;
  v_datos jsonb;
BEGIN
  IF NOT (is_admin() OR EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND status = 'approved' AND puesto = 'Cocina'
  )) THEN
    RAISE EXCEPTION 'Esto lo ve la cocina y los encargados.' USING ERRCODE = '42501';
  END IF;

  -- El horario publicado que trae el día de hoy (con días extra o sacados, el que corresponde).
  SELECT w.week_start, w.data INTO v_ini, v_datos
  FROM schedule_weeks w
  WHERE w.week_start <= v_hoy AND w.status = 'published'
  ORDER BY (v_hoy - w.week_start) >= coalesce((w.data->>'diasQuitados')::int, 0)
           AND (v_hoy - w.week_start) < 7 + coalesce((w.data->>'diasExtra')::int, 0) DESC,
           w.week_start DESC
  LIMIT 1;

  RETURN QUERY
  WITH s AS (
    SELECT m.user_id, m.meal_type, m.preference, dense_rank() OVER (ORDER BY m.user_id) AS persona
    FROM meal_signups m
    WHERE m.meal_date = v_hoy
  ),
  emp AS (
    SELECT e.id, e.profile_id,
           ARRAY(SELECT lower(regexp_replace(translate(btrim(n), 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun'), '\s+', ' ', 'g'))
                 FROM unnest(e.nombres_horario) n) AS claves
    FROM planilla_empleados e
    WHERE e.profile_id IN (SELECT user_id FROM s)
  ),
  celdas AS (
    SELECT emp.profile_id, btrim(p->'dias'->>(v_hoy - v_ini)) AS celda
    FROM emp,
         jsonb_array_elements(coalesce(v_datos->'sectores', '[]'::jsonb)) sec,
         jsonb_array_elements(coalesce(sec->'personas', '[]'::jsonb)) p
    WHERE v_ini IS NOT NULL
      AND (v_hoy - v_ini) >= coalesce((v_datos->>'diasQuitados')::int, 0)
      AND (v_hoy - v_ini) < 7 + coalesce((v_datos->>'diasExtra')::int, 0)
      AND lower(regexp_replace(translate(btrim(p->>'nombre'), 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun'), '\s+', ' ', 'g')) = ANY (emp.claves)
  ),
  noche AS (
    -- Vuelve (o se queda) a la noche: "+ NOCHE", o cierra ("11C") un día con servicio de noche.
    SELECT c.profile_id,
           bool_or(c.celda ~* 'NOCHE'
                   OR (c.celda ~* '^\d{1,2}([.:]\d{2})?\s*(A\s*)?C$'
                       AND coalesce(v_datos->'noches', '[4,5]'::jsonb) @> to_jsonb(v_hoy - v_ini))) AS vuelve
    FROM celdas c
    WHERE coalesce(c.celda, '') <> ''
    GROUP BY c.profile_id
  )
  SELECT s.persona,
         s.meal_type,
         s.preference,
         noche.vuelve,
         CASE WHEN s.meal_type = 'cena' THEN coalesce((
           SELECT jsonb_agg(jsonb_build_object('logid', f.logid, 'fecha_hora', f.fecha_hora, 'tipo', f.tipo) ORDER BY f.fecha_hora)
           FROM fichadas f
           WHERE f.fecha_hora > now() - interval '48 hours'
             AND f.userid IN (SELECT a.userid FROM planilla_reloj_alias a JOIN emp ON emp.id = a.empleado_id
                              WHERE emp.profile_id = s.user_id AND NOT a.ignorar)
         ), '[]'::jsonb) END
  FROM s
  LEFT JOIN noche ON noche.profile_id = s.user_id;
END;
$$;
REVOKE ALL ON FUNCTION comida_de_hoy() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION comida_de_hoy() TO authenticated;

-- 2. El aviso para anotarse ----------------------------------------------------

CREATE OR REPLACE FUNCTION avisar_comida()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hoy    date := (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
  -- El lunes de la semana que viene (el sábado y el domingo, el que sigue).
  v_lunes  date := date_trunc('week', ((now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date + 7))::date;
  v_texto  text;
  v_n      integer;
BEGIN
  v_texto := CASE WHEN extract(dow FROM v_hoy) = 0
    THEN 'Hoy hasta las 21 te anotás a la comida de la semana que viene. Entrá a Comida y elegí lo tuyo.'
    ELSE 'Ya podés anotarte a la comida de la semana que viene (hasta el domingo a las 21). Entrá a Comida y elegí lo tuyo.'
  END;

  INSERT INTO notifications (user_id, message)
  SELECT p.id, v_texto
  FROM profiles p
  WHERE p.status = 'approved'
    AND p.role <> 'admin'
    AND NOT EXISTS (SELECT 1 FROM meal_signups m
                    WHERE m.user_id = p.id AND m.meal_date BETWEEN v_lunes AND v_lunes + 6)
    AND NOT EXISTS (SELECT 1 FROM notifications n
                    WHERE n.user_id = p.id AND n.message = v_texto AND n.created_at > now() - interval '12 hours');
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;
REVOKE ALL ON FUNCTION avisar_comida() FROM PUBLIC, anon, authenticated;

-- Sábado 10:07 y domingo 17:07 de Argentina (13:07 y 20:07 UTC). Con el mismo
-- nombre, volver a correrlo actualiza la tarea en vez de duplicarla.
SELECT cron.schedule('avisos-comida-sabado', '7 13 * * 6', $cron$ SELECT public.avisar_comida(); $cron$);
SELECT cron.schedule('avisos-comida-domingo', '7 20 * * 0', $cron$ SELECT public.avisar_comida(); $cron$);

-- Verificación: tres filas, todas "listo".
SELECT 'lo de hoy para la cocina' AS que,
       CASE WHEN to_regprocedure('comida_de_hoy()') IS NOT NULL
                 AND NOT has_function_privilege('anon', 'comida_de_hoy()', 'EXECUTE')
            THEN 'listo' ELSE 'FALTA' END AS resultado
UNION ALL
SELECT 'aviso del sábado a las 10:07',
       CASE WHEN EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'avisos-comida-sabado' AND active) THEN 'listo' ELSE 'FALTA' END
UNION ALL
SELECT 'aviso del domingo a las 17:07',
       CASE WHEN EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'avisos-comida-domingo' AND active) THEN 'listo' ELSE 'FALTA' END;
