-- ============================================================
-- Guía "MW - Procedimiento de Merienda": quien ya tuvo café y almuerzo no merienda
--
-- Enzo, 02/12: "es muy importante aclarar que si por ejemplo uno entra a las 9
-- y tuvo café cuando entró y encima tuvo almuerzo y se va 17:30, NO PUEDE
-- MERENDAR A LAS 17: merienda en su casa".
--
-- Qué hace (solo agrega texto a la guía, no borra nada):
--   1) En "Ingreso 9:00", debajo del almuerzo, la regla con el ejemplo.
--   2) En "Recordatorios", primero de todo, el recordatorio general: la
--      merienda es del turno de 10:00 / 11:00.
--
-- No toca el examen ni las respuestas de nadie. Se puede correr dos veces: si
-- el texto ya está, no lo vuelve a agregar.
-- ============================================================

-- Freno: la guía tiene que estar, y los dos lugares donde se agrega, una sola vez.
DO $$
DECLARE
  v_texto text;
BEGIN
  SELECT content INTO v_texto FROM guides WHERE title = 'MW - Procedimiento de Merienda';
  IF v_texto IS NULL THEN
    RAISE EXCEPTION 'No encontré la guía "MW - Procedimiento de Merienda": no toco nada.';
  END IF;
  IF position('merendás en tu casa' IN lower(v_texto)) = 0 AND (
       (length(v_texto) - length(replace(v_texto, '- **Almuerzo incluido** al mediodía.', '')))
         / length('- **Almuerzo incluido** al mediodía.') <> 1
    OR (length(v_texto) - length(replace(v_texto, '### ☕ Café antes del cierre', '')))
         / length('### ☕ Café antes del cierre') <> 1) THEN
    RAISE EXCEPTION 'La guía cambió y no encuentro dónde agregar el texto: no toco nada. Avisale a Claude.';
  END IF;
END $$;

UPDATE guides
SET content = replace(
      replace(
        content,
        '- **Almuerzo incluido** al mediodía.',
        '- **Almuerzo incluido** al mediodía.' || chr(13) || chr(10)
          || '- **No hay merienda.** Ya tuviste el café al entrar y el almuerzo: aunque te vayas a las 17:30, '
          || '**no podés merendar a las 17:00. La merienda, en tu casa.**'
      ),
      '### ☕ Café antes del cierre',
      '### 🚫 La merienda es del turno de 10:00 / 11:00' || chr(13) || chr(10) || chr(13) || chr(10)
        || 'Si ya tuviste café o desayuno al entrar **y** almuerzo, **no merendás en el local**: '
        || 'por ejemplo, si entraste a las 9:00 y te vas a las 17:30, **no podés merendar a las 17:00. '
        || 'Merendás en tu casa.**' || chr(13) || chr(10) || chr(13) || chr(10)
        || '### ☕ Café antes del cierre'
    )
WHERE title = 'MW - Procedimiento de Merienda'
  AND position('merendás en tu casa' IN lower(content)) = 0;

-- Verificación: dos filas, las dos "está".
SELECT 'en el turno de 9:00' AS que,
       CASE WHEN position('La merienda, en tu casa.' IN content) > 0 THEN 'está' ELSE 'FALTA' END AS resultado
FROM guides WHERE title = 'MW - Procedimiento de Merienda'
UNION ALL
SELECT 'en los recordatorios',
       CASE WHEN position('Merendás en tu casa.' IN content) > 0 THEN 'está' ELSE 'FALTA' END
FROM guides WHERE title = 'MW - Procedimiento de Merienda';
