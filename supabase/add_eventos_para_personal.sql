-- ============================================================
-- Eventos: que el personal vea qué eventos privados hay (sin detalles)
--
-- Enzo, 23/11: "que le aparezca al personal si hay algún evento, tipo el
-- sábado BODA EN ALA WAI, sin detalle de cantidad de pax".
--
-- El calendario de eventos es privado (solo admin y quien tiene "Eventos").
-- Esta función le devuelve a cualquier usuario aprobado SOLO los eventos
-- privados (no las mesas personalizadas), y de cada uno solo el día, qué es y
-- el salón. No devuelve ni el nombre del cliente, ni pax, ni horario, ni menú:
--   "Boda Renata y Claudio" -> "Boda"; "XV años Mia" -> "Fiesta de 15";
--   "Bodas de Oro ..." -> "Bodas de oro"; "Cumpleaños ..." -> "Cumpleaños";
--   lo demás (empresas, cenas) -> "Evento privado".
-- Como mucho 31 días por pedido. No toca ninguna tabla. Se puede correr dos veces.
-- ============================================================

-- Freno: tiene que estar el calendario de eventos.
DO $$
BEGIN
  IF to_regclass('public.eventos') IS NULL THEN
    RAISE EXCEPTION 'Falta la tabla eventos: corré primero supabase/add_eventos.sql.';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION eventos_para_personal(p_desde date, p_hasta date)
RETURNS TABLE (fecha date, que text, salon text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT e.fecha,
         CASE
           WHEN e.nombre ~* '^\s*bodas?\s+de\s+oro' THEN 'Bodas de oro'
           WHEN e.nombre ~* '^\s*(boda|casamiento)' THEN 'Boda'
           WHEN e.nombre ~* '(^|\s)(xv|15)(\s|$)|quince' THEN 'Fiesta de 15'
           WHEN e.nombre ~* '^\s*cumple' THEN 'Cumpleaños'
           ELSE 'Evento privado'
         END,
         e.salon
  FROM eventos e
  WHERE e.tipo = 'evento'
    AND e.fecha BETWEEN p_desde AND least(p_hasta, p_desde + 31)
    AND EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND status = 'approved')
  ORDER BY e.fecha, e.hora NULLS LAST;
$$;
REVOKE ALL ON FUNCTION eventos_para_personal(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION eventos_para_personal(date, date) TO authenticated;

-- Verificación: lo que va a ver el personal en los próximos 31 días (desde el
-- editor SQL no hay usuario, así que se arma igual que la función, a mano).
SELECT to_char(e.fecha, 'DD/MM') AS fecha,
       CASE
         WHEN e.nombre ~* '^\s*bodas?\s+de\s+oro' THEN 'Bodas de oro'
         WHEN e.nombre ~* '^\s*(boda|casamiento)' THEN 'Boda'
         WHEN e.nombre ~* '(^|\s)(xv|15)(\s|$)|quince' THEN 'Fiesta de 15'
         WHEN e.nombre ~* '^\s*cumple' THEN 'Cumpleaños'
         ELSE 'Evento privado'
       END || ' en ' || e.salon AS lo_que_ve_el_personal,
       CASE WHEN to_regprocedure('eventos_para_personal(date, date)') IS NOT NULL THEN 'listo' ELSE 'FALTA' END AS funcion
FROM eventos e
WHERE e.tipo = 'evento'
  AND e.fecha BETWEEN (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
                  AND (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date + 31
ORDER BY e.fecha;
