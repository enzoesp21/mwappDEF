-- ============================================================
-- Guía "MW - Procedimiento de Merienda": merienda y cena, como lo dijo Enzo
--
-- Enzo, 06/12: "sacá lo de MERENDÁS EN TU CASA, simplemente poné que no se
-- puede, a no ser que haga hasta las 19:30 o 20: ahí sí puede, pero NO PUEDE
-- CENAR (la cena es a las 19:00). La cena es solamente para los que se quedan
-- hasta el cierre o 23:30".
--
-- Qué cambia (solo estos dos textos; lo demás de la guía queda igual):
--   1) En "Ingreso 9:00", el renglón de la merienda.
--   2) En "Recordatorios", el recuadro de la merienda pasa a ser "Merienda y
--      cena", con la excepción de las 19:30 / 20:00 y quién cena.
--
-- No toca el examen ni las respuestas de nadie. Se puede correr dos veces.
-- ============================================================

-- Freno: la guía tiene que estar, con los textos de antes o ya con los nuevos.
DO $$
DECLARE
  v_texto text;
BEGIN
  SELECT content INTO v_texto FROM guides WHERE title = 'MW - Procedimiento de Merienda';
  IF v_texto IS NULL THEN
    RAISE EXCEPTION 'No encontré la guía "MW - Procedimiento de Merienda": no toco nada.';
  END IF;
  IF position('Merienda y cena' IN v_texto) = 0 AND (
       position('La merienda, en tu casa.' IN v_texto) = 0
    OR position('Merendás en tu casa.' IN v_texto) = 0) THEN
    RAISE EXCEPTION 'La guía cambió y no encuentro los textos a reemplazar: no toco nada. Avisale a Claude.';
  END IF;
END $$;

UPDATE guides
SET content = replace(
      replace(
        content,
        '- **No hay merienda.** Ya tuviste el café al entrar y el almuerzo: aunque te vayas a las 17:30, '
          || '**no podés merendar a las 17:00. La merienda, en tu casa.**',
        '- **No hay merienda:** ya tuviste el café al entrar y el almuerzo. '
          || 'Solo si te quedás **hasta las 19:30 o 20:00** podés merendar, pero en ese caso **no cenás**.'
      ),
      '### 🚫 La merienda es del turno de 10:00 / 11:00' || chr(13) || chr(10) || chr(13) || chr(10)
        || 'Si ya tuviste café o desayuno al entrar **y** almuerzo, **no merendás en el local**: '
        || 'por ejemplo, si entraste a las 9:00 y te vas a las 17:30, **no podés merendar a las 17:00. '
        || 'Merendás en tu casa.**',
      '### 🚫 Merienda y cena' || chr(13) || chr(10) || chr(13) || chr(10)
        || '- Si ya tuviste café o desayuno al entrar **y** almuerzo, **no se merienda**. '
        || 'Por ejemplo: si entraste a las 9:00 y te vas a las 17:30, no podés merendar a las 17:00.'
        || chr(13) || chr(10)
        || '- **Excepción:** si te quedás **hasta las 19:30 o 20:00**, podés merendar, pero **no cenás**.'
        || chr(13) || chr(10)
        || '- **La cena es a las 19:00** y es **solo para quienes se quedan hasta el cierre o hasta las 23:30**.'
    )
WHERE title = 'MW - Procedimiento de Merienda'
  AND position('Merienda y cena' IN content) = 0;

-- Verificación: tres filas, todas "listo".
SELECT 'ya no dice "merendás en tu casa"' AS que,
       CASE WHEN position('en tu casa' IN lower(content)) = 0 THEN 'listo' ELSE 'FALTA' END AS resultado
FROM guides WHERE title = 'MW - Procedimiento de Merienda'
UNION ALL
SELECT 'excepción de las 19:30 / 20:00 (sin cena)',
       CASE WHEN position('hasta las 19:30 o 20:00' IN content) > 0 THEN 'listo' ELSE 'FALTA' END
FROM guides WHERE title = 'MW - Procedimiento de Merienda'
UNION ALL
SELECT 'la cena: 19:00, solo hasta el cierre o 23:30',
       CASE WHEN position('hasta el cierre o hasta las 23:30' IN content) > 0 THEN 'listo' ELSE 'FALTA' END
FROM guides WHERE title = 'MW - Procedimiento de Merienda';
