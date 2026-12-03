-- ============================================================
-- Propinas de los mozos: cuánto entró en efectivo y cuánto por transferencia
--
-- Enzo, 04/12: "que las cajeras puedan poner PROPINA EN EFECTIVO y PROPINA EN
-- TRANSFERENCIA, porque tienen que sumar las dos para poner el total, y que
-- les diga cuánto transferirle a cada uno (las menos transferencias posibles,
-- 2 o 3 máximo)".
--
-- La suma y a quién transferirle los hace la app. Esto solo guarda los dos
-- números de cada día, para que al volver a abrirlo sigan ahí:
--   - tip_days.efectivo y tip_days.transferencia (pueden quedar vacíos: los
--     días cargados antes de esto solo tienen el total).
--   - guardar_medios_propina(): la usa la app después de guardar el día. Solo
--     quien puede cargar propinas. No cambia la versión del día.
--
-- No toca ninguna propina ya cargada. Se puede correr dos veces.
-- ============================================================

-- Freno: tienen que estar las propinas.
DO $$
BEGIN
  IF to_regclass('public.tip_days') IS NULL OR to_regprocedure('public.puede_cargar_propinas()') IS NULL THEN
    RAISE EXCEPTION 'Faltan las propinas: corré primero supabase/add_propinas.sql.';
  END IF;
END $$;

ALTER TABLE tip_days ADD COLUMN IF NOT EXISTS efectivo integer CHECK (efectivo IS NULL OR efectivo >= 0);
ALTER TABLE tip_days ADD COLUMN IF NOT EXISTS transferencia integer CHECK (transferencia IS NULL OR transferencia >= 0);

CREATE OR REPLACE FUNCTION guardar_medios_propina(p_fecha date, p_efectivo integer, p_transferencia integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT puede_cargar_propinas() THEN
    RAISE EXCEPTION 'Solo quien carga propinas.' USING ERRCODE = '42501';
  END IF;
  UPDATE tip_days SET efectivo = p_efectivo, transferencia = p_transferencia WHERE fecha = p_fecha;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No está cargado ese día.';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION guardar_medios_propina(date, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION guardar_medios_propina(date, integer, integer) TO authenticated;

-- Verificación: dos filas, las dos "listo".
SELECT 'efectivo y transferencia de cada día' AS que,
       CASE WHEN (SELECT count(*) FROM information_schema.columns
                  WHERE table_name = 'tip_days' AND column_name IN ('efectivo', 'transferencia')) = 2
            THEN 'listo' ELSE 'FALTA' END AS resultado
UNION ALL
SELECT 'guardarlos (solo quien carga propinas)',
       CASE WHEN to_regprocedure('guardar_medios_propina(date, integer, integer)') IS NOT NULL
                 AND NOT has_function_privilege('anon', 'guardar_medios_propina(date, integer, integer)', 'EXECUTE')
            THEN 'listo' ELSE 'FALTA' END;
