-- ============================================================
-- Cocina: cuántos comen hoy, también los que no se anotaron
--
-- Enzo, 08/12: "si NO SE ANOTARON, que igual la cocina, según el horario y
-- quienes están fichados, pueda saber para cuántos cocina, tanto de día como
-- de noche".
--
-- Qué hace: cocina_de_hoy() devuelve una fila por persona que hoy puede comer,
-- SIN el nombre (una clave por persona):
--   - los que figuran hoy en el horario publicado (con lo que dice su celda);
--   - los que se anotaron para hoy (con lo que eligieron);
--   - los que ficharon hoy aunque no estén en el horario.
-- Con sus fichadas de las últimas 48 h (solo la hora y la tecla), para saber
-- si ya se fueron, y si hoy hay servicio de noche. La cuenta la hace la app
-- (lib/comida-cocina.ts): al almuerzo, los que el horario pone entre las 12 y
-- las 15:30; a la noche, los que hacen noche ("11C" un día con noche o
-- "+ NOCHE"). Quien está en el horario y se anotó cuenta una sola vez (se los
-- junta por la planilla: Fichadas → Empleados, o por el nombre).
--
-- Solo la pueden usar el puesto Cocina y los admin. No toca ninguna comida,
-- horario ni fichada. Se puede correr dos veces.
-- ============================================================

-- Freno: tiene que estar lo que usa.
DO $$
BEGIN
  IF to_regclass('public.meal_signups') IS NULL OR to_regclass('public.schedule_weeks') IS NULL
     OR to_regclass('public.fichadas') IS NULL THEN
    RAISE EXCEPTION 'Faltan la comida, los horarios o las fichadas.';
  END IF;
  IF to_regclass('public.planilla_empleados') IS NULL OR to_regclass('public.planilla_reloj_alias') IS NULL THEN
    RAISE EXCEPTION 'Falta la planilla: corré primero supabase/add_fichadas_planilla.sql.';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION cocina_de_hoy()
RETURNS TABLE (
  persona      bigint,
  almuerzo     text,
  cena         text,
  celdas       text[],
  hay_noche    boolean,
  en_horario   boolean,
  fichadas     jsonb
)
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
  v_i     int;
  v_noche boolean := false;
  -- La jornada de hoy arranca a las 4 de la mañana de Argentina.
  v_desde timestamptz := ((now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date + time '04:00')
                         AT TIME ZONE 'America/Argentina/Buenos_Aires';
BEGIN
  IF NOT (is_admin() OR EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND status = 'approved' AND puesto = 'Cocina'
  )) THEN
    RAISE EXCEPTION 'Esto lo ve la cocina y los encargados.' USING ERRCODE = '42501';
  END IF;
  -- Antes de las 4, la jornada es la de ayer.
  IF now() < v_desde THEN
    v_hoy := v_hoy - 1;
    v_desde := v_desde - interval '1 day';
  END IF;

  -- El horario publicado que trae el día de hoy (con días extra o sacados, el que corresponde).
  SELECT w.week_start, w.data INTO v_ini, v_datos
  FROM schedule_weeks w
  WHERE w.week_start <= v_hoy AND w.status = 'published'
    AND (v_hoy - w.week_start) >= coalesce((w.data->>'diasQuitados')::int, 0)
    AND (v_hoy - w.week_start) < 7 + coalesce((w.data->>'diasExtra')::int, 0)
  ORDER BY w.week_start DESC
  LIMIT 1;
  IF v_ini IS NOT NULL THEN
    v_i := v_hoy - v_ini;
    v_noche := coalesce(v_datos->'noches', '[4,5]'::jsonb) @> to_jsonb(v_i);
  END IF;

  RETURN QUERY
  WITH emp AS (
    SELECT e.id, e.profile_id,
           ARRAY(SELECT lower(regexp_replace(translate(btrim(n), 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun'), '\s+', ' ', 'g'))
                 FROM unnest(e.nombres_horario) n) AS claves
    FROM planilla_empleados e
  ),
  -- Hoy en el horario: una fila por celda (quien está en dos sectores, dos).
  hor AS (
    SELECT lower(regexp_replace(translate(btrim(p->>'nombre'), 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun'), '\s+', ' ', 'g')) AS clave,
           btrim(p->'dias'->>v_i) AS celda
    FROM jsonb_array_elements(coalesce(v_datos->'sectores', '[]'::jsonb)) sec,
         jsonb_array_elements(coalesce(sec->'personas', '[]'::jsonb)) p
    WHERE v_ini IS NOT NULL AND btrim(coalesce(p->>'nombre', '')) <> ''
      AND btrim(coalesce(p->'dias'->>v_i, '')) <> ''
  ),
  hor_k AS (
    SELECT coalesce('e:' || (SELECT e.id::text FROM emp e WHERE h.clave = ANY (e.claves) LIMIT 1), 'h:' || h.clave) AS k,
           h.celda
    FROM hor h
  ),
  anot AS (
    SELECT m.user_id,
           max(m.preference) FILTER (WHERE m.meal_type = 'almuerzo') AS almuerzo,
           max(m.preference) FILTER (WHERE m.meal_type = 'cena') AS cena
    FROM meal_signups m
    WHERE m.meal_date = v_hoy
    GROUP BY m.user_id
  ),
  anot_k AS (
    SELECT coalesce(
             'e:' || (SELECT e.id::text FROM emp e WHERE e.profile_id = a.user_id LIMIT 1),
             -- Sin planilla: el mismo nombre en el horario.
             (SELECT 'h:' || h.clave FROM hor h JOIN profiles p ON p.id = a.user_id
              WHERE h.clave = lower(regexp_replace(translate(btrim(p.full_name), 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun'), '\s+', ' ', 'g'))
              LIMIT 1),
             'u:' || a.user_id::text
           ) AS k,
           a.almuerzo, a.cena
    FROM anot a
  ),
  fich_k AS (
    SELECT DISTINCT 'e:' || a.empleado_id::text AS k
    FROM fichadas f
    JOIN planilla_reloj_alias a ON a.userid = f.userid::text AND NOT a.ignorar AND a.empleado_id IS NOT NULL
    WHERE f.fecha_hora >= v_desde
  ),
  todas AS (
    SELECT k FROM hor_k UNION SELECT k FROM anot_k UNION SELECT k FROM fich_k
  )
  SELECT dense_rank() OVER (ORDER BY t.k) AS persona,
         (SELECT max(x.almuerzo) FROM anot_k x WHERE x.k = t.k),
         (SELECT max(x.cena) FROM anot_k x WHERE x.k = t.k),
         coalesce((SELECT array_agg(h.celda) FROM hor_k h WHERE h.k = t.k), '{}'::text[]),
         v_noche,
         EXISTS (SELECT 1 FROM hor_k h WHERE h.k = t.k),
         CASE WHEN t.k LIKE 'e:%' THEN coalesce((
           SELECT jsonb_agg(jsonb_build_object('logid', f.logid, 'fecha_hora', f.fecha_hora, 'tipo', f.tipo) ORDER BY f.fecha_hora)
           FROM fichadas f
           JOIN planilla_reloj_alias a ON a.userid = f.userid::text AND NOT a.ignorar
           WHERE a.empleado_id::text = substr(t.k, 3)
             AND f.fecha_hora > now() - interval '48 hours'
         ), '[]'::jsonb) ELSE '[]'::jsonb END
  FROM todas t;
END;
$$;
REVOKE ALL ON FUNCTION cocina_de_hoy() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION cocina_de_hoy() TO authenticated;

-- Verificación: una fila, "listo", y cuántas personas hay hoy entre horario,
-- anotados y fichados (sin nombres).
SELECT 'cocina: lo de hoy con los que no se anotaron' AS que,
       CASE WHEN to_regprocedure('cocina_de_hoy()') IS NOT NULL
                 AND NOT has_function_privilege('anon', 'cocina_de_hoy()', 'EXECUTE')
            THEN 'listo' ELSE 'FALTA' END AS resultado;
