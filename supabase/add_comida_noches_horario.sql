-- ============================================================
-- Comida del personal: la cena, los días que el horario dice que hay noche
--
-- Enzo, 06/12: "cuando se anotan en la comida de la próxima semana es
-- importante que SEGÚN EL HORARIO puedas identificar si va a haber noche o
-- no. Es temporal: el 26 de diciembre abrimos cena todos los días hasta
-- Semana Santa, pero para ahora sirve". Con esto, cuando abran todos los
-- días, alcanza con marcar las noches en el horario.
--
-- Qué hace: noches_del_horario(desde, hasta) dice, por fecha, si el horario
-- de esa semana tiene servicio de noche (los días que Facu marca en el editor;
-- si no marcó ninguno, viernes y sábado). Lee también el horario en borrador,
-- porque el personal se anota el sábado y el domingo, muchas veces antes de
-- que se publique. Solo devuelve la fecha y sí o no: nada de nombres ni
-- turnos. Si una semana todavía no tiene horario, esa fecha no viene y la app
-- sigue con viernes y sábado.
--
-- No toca ningún horario ni ninguna comida. Se puede correr dos veces.
-- ============================================================

-- Freno: tienen que estar los horarios.
DO $$
BEGIN
  IF to_regclass('public.schedule_weeks') IS NULL THEN
    RAISE EXCEPTION 'Faltan los horarios (schedule_weeks).';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION noches_del_horario(p_desde date, p_hasta date)
RETURNS TABLE (fecha date, noche boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT d::date AS fecha,
         coalesce(w.data->'noches', '[4,5]'::jsonb) @> to_jsonb(d::date - w.week_start) AS noche
  FROM generate_series(p_desde, least(p_hasta, p_desde + 20), interval '1 day') AS d
  -- La semana que trae ese día: con días extra o sacados (finde largo), la que corresponde.
  CROSS JOIN LATERAL (
    SELECT s.week_start, s.data
    FROM schedule_weeks s
    WHERE s.week_start <= d::date
      AND (d::date - s.week_start) >= coalesce((s.data->>'diasQuitados')::int, 0)
      AND (d::date - s.week_start) < 7 + coalesce((s.data->>'diasExtra')::int, 0)
    ORDER BY s.week_start DESC
    LIMIT 1
  ) w
  WHERE auth.uid() IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION noches_del_horario(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION noches_del_horario(date, date) TO authenticated;

-- Verificación: la semana que viene, día por día, con y sin noche según el horario
-- (si no aparece ningún día, esa semana todavía no tiene horario: se queda viernes y sábado).
SELECT to_char(w.week_start + i, 'Dy DD/MM') AS dia,
       CASE WHEN coalesce(w.data->'noches', '[4,5]'::jsonb) @> to_jsonb(i) THEN 'con noche: almuerzo y cena'
            ELSE 'sin noche: solo almuerzo' END AS comida
FROM schedule_weeks w, generate_series(0, 6) i
WHERE w.week_start = date_trunc('week', (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date + 7)::date
ORDER BY i;
