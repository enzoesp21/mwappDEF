-- ============================================================
-- Horarios: el lunes y el martes después de un finde largo (Facu, 02/12)
--
-- Facu, cuando arma la semana después de un finde largo (a la anterior le
-- sumó el lunes y el martes como días extra), quiere sacarle esos días a la
-- semana siguiente para no armarlos dos veces. La app ya lo hace sola al
-- crear la semana copiando la anterior, y se puede sacar o volver a poner en
-- el editor. Esos días quedan en "diasQuitados" dentro del horario.
--
-- Este archivo cambia SOLO una cosa de reloj_para_propinas() (lo que usa
-- "Traer horas del reloj" en Propinas): para saber el horario de un día, toma
-- la semana que de verdad trae ese día. Antes tomaba siempre la del lunes de
-- esa fecha; un lunes feriado armado como día extra de la semana anterior
-- quedaba sin horario. Todo lo demás de la función queda igual.
--
-- No toca ninguna tabla ni ningún dato. Se puede correr dos veces.
-- ============================================================

-- Freno: tiene que estar la versión de la función con las entradas y salidas (add_propina_25.sql).
DO $$
BEGIN
  IF to_regprocedure('public.reloj_para_propinas(date)') IS NULL
     OR pg_get_functiondef('reloj_para_propinas(date)'::regprocedure) NOT LIKE '%''salida'', to_char%' THEN
    RAISE EXCEPTION 'Falta la versión nueva de reloj_para_propinas: corré primero supabase/add_propina_25.sql.';
  END IF;
  IF to_regclass('public.schedule_weeks') IS NULL THEN
    RAISE EXCEPTION 'Falta la tabla de horarios (schedule_weeks).';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION reloj_para_propinas(p_fecha date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inicio date;
  v_datos jsonb;
BEGIN
  IF NOT puede_cargar_propinas() THEN
    RAISE EXCEPTION 'Solo quien carga propinas puede traer las horas del reloj.' USING ERRCODE = '42501';
  END IF;

  -- La semana de Horarios que incluye ese día (publicada o en borrador). Un
  -- lunes feriado puede estar en la anterior como día extra (diasExtra) y
  -- sacado de la suya (diasQuitados, finde largo): manda la que lo trae. Si
  -- ninguna lo trae, la última anterior: sirve para saber el sector, no la celda.
  SELECT week_start, data INTO v_inicio, v_datos
  FROM schedule_weeks
  WHERE week_start <= p_fecha
  ORDER BY (p_fecha - week_start) >= coalesce((data->>'diasQuitados')::int, 0)
           AND (p_fecha - week_start) < 7 + coalesce((data->>'diasExtra')::int, 0) DESC,
           week_start DESC
  LIMIT 1;

  RETURN (
    WITH gente AS (
      SELECT btrim(s->>'nombre') AS sector,
             btrim(p->>'nombre') AS nombre,
             -- Nombre comparable: sin tildes, en minúscula y con un solo espacio.
             lower(regexp_replace(translate(btrim(p->>'nombre'), 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun'), '\s+', ' ', 'g')) AS clave,
             -- La celda de ese día (si la semana es otra, el índice no existe y queda vacía).
             -- Un día sacado de esa semana (ya estaba en la anterior) tampoco vale.
             CASE WHEN (p_fecha - v_inicio) >= coalesce((v_datos->>'diasQuitados')::int, 0)
                  THEN nullif(btrim(p->'dias'->>(p_fecha - v_inicio)), '') END AS celda
      FROM jsonb_array_elements(coalesce(v_datos->'sectores', '[]'::jsonb)) s,
           jsonb_array_elements(coalesce(s->'personas', '[]'::jsonb)) p
      WHERE btrim(coalesce(p->>'nombre', '')) <> ''
    ),
    del_dia AS (
      SELECT e.orden, e.nombre, e.profile_id, e.cargo, coalesce(e.nombres_horario, '{}') AS nombres_horario,
             c.horas, c.minutos, c.estado, c.origen, c.entrada, c.salida, c.tramos,
             c.sugerencia->>'falta' AS falta,
             pr.puesto,
             ARRAY(
               SELECT lower(regexp_replace(translate(btrim(n), 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun'), '\s+', ' ', 'g'))
               FROM unnest(coalesce(e.nombres_horario, '{}')) n
             ) AS claves
      FROM planilla_celdas c
      JOIN planilla_empleados e ON e.id = c.empleado_id
      LEFT JOIN profiles pr ON pr.id = e.profile_id
      WHERE c.periodo = date_trunc('month', p_fecha)::date
        AND c.dia = extract(day FROM p_fecha)::int
        AND (c.horas > 0 OR c.estado <> 'ok')
    )
    SELECT jsonb_build_object(
      'semana', v_inicio,
      'personas', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
          'nombre', d.nombre,
          'profile_id', d.profile_id,
          'nombres_horario', to_jsonb(d.nombres_horario),
          'horas', d.horas,
          'minutos', d.minutos,
          'estado', d.estado,
          'origen', d.origen,
          'entrada', to_char(d.entrada, 'HH24:MI'),
          'salida', to_char(d.salida, 'HH24:MI'),
          'tramos', coalesce(d.tramos, '[]'::jsonb),
          'falta', d.falta,
          'cargo', d.cargo,
          'puesto', d.puesto,
          'horario', coalesce((
            SELECT jsonb_agg(jsonb_build_object('sector', g.sector, 'celda', g.celda))
            FROM gente g
            WHERE g.clave = ANY (d.claves)
          ), '[]'::jsonb)
        ) ORDER BY d.orden)
        FROM del_dia d
      ), '[]'::jsonb),
      'sin_reloj', coalesce((
        SELECT jsonb_agg(jsonb_build_object('sector', g.sector, 'nombre', g.nombre, 'celda', g.celda))
        FROM gente g
        WHERE g.celda IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM del_dia d WHERE g.clave = ANY (d.claves))
      ), '[]'::jsonb)
    )
  );
END;
$$;
REVOKE ALL ON FUNCTION reloj_para_propinas(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION reloj_para_propinas(date) TO authenticated;

-- Verificación: dos filas, las dos "listo".
SELECT 'Traer horas del reloj: el lunes del finde largo' AS que,
       CASE WHEN pg_get_functiondef('reloj_para_propinas(date)'::regprocedure) LIKE '%diasQuitados%'
            THEN 'listo' ELSE 'FALTA: corré de nuevo este archivo entero' END AS resultado
UNION ALL
SELECT 'quién puede usar esa función',
       CASE WHEN has_function_privilege('anon', 'reloj_para_propinas(date)', 'EXECUTE') THEN 'MAL: cualquiera'
            ELSE 'listo: solo quien carga propinas' END;
