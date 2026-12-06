-- ============================================================
-- Guía "MW - Procedimiento de Merienda": para todo el equipo, con horario de
-- merienda, turnos, examen corto de 10 preguntas y tarjeta en Inicio
--
-- Enzo, 06/12:
--   - "que todo el personal tenga que hacer esta guía, que esté toda la
--     información y un examen MÚLTIPLE CHOICE corto de 10 preguntas";
--   - "sacá lo de MERENDÁS EN TU CASA: no se puede, a no ser que haga hasta
--     las 19:30 o 20, pero NO PUEDE CENAR (la cena es a las 19:00). La cena es
--     solamente para los que se quedan hasta el cierre o 23:30";
--   - "se puede merendar SI HAY NOCHE de 16:30 a 17:30 y si no hay noche de 16
--     a 17"; "la merienda no es una PAUSA como la de almuerzo o cena, sino algo
--     al pasar"; "si hay 2 recep DEBEN TURNARSE, igual que los mozos, y avisar
--     para que les miren la plaza: el del pasillo 3/60 se turna con el del
--     62/fin y viceversa";
--   - "las preguntas no sean boludas" (nada de precios).
-- Eligió: la hace el equipo (a prueba siguen viendo solo la principal),
-- arriba de todo en Inicio hasta aprobarla, y el intento viejo de Morena Ruiz
-- Alvarez (06/11, con 5 escritas sin corregir) se borra y rinde el nuevo.
--
-- Qué hace:
-- 1) El texto de la guía: merienda y cena (reemplaza a
--    fix_guia_merienda_cena.sql; si ya lo corriste, sigue de ahí), el horario
--    de la merienda, que no es una pausa, y los turnos.
-- 2) guides.en_inicio: guía que aparece arriba en Inicio hasta aprobarla. La
--    de merienda queda marcada. Ya la tienen todos los puestos en su recorrido.
-- 3) Borra el intento viejo de Morena (el único, sin nota).
-- 4) Cambia el examen (22 de opción múltiple + 5 escritas) por 10 de opción
--    múltiple. Se aprueba con 90. Las correctas van 3/2/3/2 en A/B/C/D y
--    nunca son la más larga.
--
-- Se puede correr dos veces. Si alguien más rindió el examen viejo mientras
-- tanto, se cancela todo y no toca nada.
-- ============================================================

-- Freno: la guía, su examen, y que nadie más haya rendido el viejo.
DO $$
DECLARE
  v_texto text;
BEGIN
  SELECT content INTO v_texto FROM guides WHERE id = 'bcdb0a2a-6d7e-401f-ad5a-d6f498b33718';
  IF v_texto IS NULL THEN
    RAISE EXCEPTION 'No encontré la guía de merienda: no toco nada.';
  END IF;
  IF position('Merienda y cena' IN v_texto) = 0 AND (
       position('La merienda, en tu casa.' IN v_texto) = 0
    OR position('Merendás en tu casa.' IN v_texto) = 0) THEN
    RAISE EXCEPTION 'El texto de la guía cambió y no encuentro lo que hay que reemplazar: no toco nada. Avisale a Claude.';
  END IF;
  IF position('Merienda: horario y turnos' IN v_texto) = 0
     AND position('- **Merienda:** café con algo para comer, se abona a precio personal.' IN v_texto) = 0 THEN
    RAISE EXCEPTION 'No encuentro el renglón de la merienda del turno de 10:00 / 11:00: no toco nada. Avisale a Claude.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM exams WHERE id = 'f97877b1-0c61-4b9a-ac04-cf7347bb4e79'
                 AND guide_id = 'bcdb0a2a-6d7e-401f-ad5a-d6f498b33718') THEN
    RAISE EXCEPTION 'No encontré el examen de la guía de merienda: no toco nada.';
  END IF;
  -- Con el examen nuevo ya cargado, lo que rindan es del nuevo: no hay que frenar.
  IF NOT EXISTS (SELECT 1 FROM exam_questions WHERE exam_id = 'f97877b1-0c61-4b9a-ac04-cf7347bb4e79'
                 AND question = '¿Quiénes cenan a las 19:00?')
     AND EXISTS (SELECT 1 FROM exam_results WHERE exam_id = 'f97877b1-0c61-4b9a-ac04-cf7347bb4e79'
                 AND id <> '96943c69-fe12-412c-9abb-bfdf83da54c1') THEN
    RAISE EXCEPTION 'Alguien más rindió el examen viejo de merienda: no toco nada (borraría sus respuestas). Avisale a Claude.';
  END IF;
END $$;

-- 1a. Merienda y cena (si ya corriste fix_guia_merienda_cena.sql, no cambia nada).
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
WHERE id = 'bcdb0a2a-6d7e-401f-ad5a-d6f498b33718'
  AND position('Merienda y cena' IN content) = 0;

-- 1b. El horario de la merienda, que no es una pausa, y los turnos.
UPDATE guides
SET content = replace(
      replace(
        content,
        '- **Merienda:** café con algo para comer, se abona a precio personal.',
        '- **Merienda:** café con algo para comer, se abona a precio personal. '
          || 'Solo en el horario de merienda y **turnándote** (ver abajo).'
      ),
      '### 🚫 Merienda y cena',
      '### 🕓 Merienda: horario y turnos' || chr(13) || chr(10) || chr(13) || chr(10)
        || '- **Horario:** los días **con servicio de noche**, de **16:30 a 17:30**; '
        || 'los días **sin noche**, de **16:00 a 17:00**.' || chr(13) || chr(10)
        || '- **La merienda no es una pausa** como el almuerzo o la cena: es algo **al pasar**, '
        || 'rápido, sin descuidar tu puesto.' || chr(13) || chr(10)
        || '- **Hay que turnarse.** Nunca meriendan todos a la vez:' || chr(13) || chr(10)
        || '  - Si hay **2 en recepción**, se turnan: primero uno y después el otro.' || chr(13) || chr(10)
        || '  - Los **mozos** se turnan y **avisan** al compañero para que **les mire la plaza**.' || chr(13) || chr(10)
        || '  - El del **pasillo 3/60** se turna con el del **62/fin**, y viceversa: '
        || 'mientras uno merienda, el otro le mira la plaza.' || chr(13) || chr(10)
        || '- Así **ningún sector ni plaza queda descubierto**.' || chr(13) || chr(10) || chr(13) || chr(10)
        || '### 🚫 Merienda y cena'
    )
WHERE id = 'bcdb0a2a-6d7e-401f-ad5a-d6f498b33718'
  AND position('Merienda: horario y turnos' IN content) = 0;

-- 2. Arriba en Inicio hasta aprobarla.
ALTER TABLE guides ADD COLUMN IF NOT EXISTS en_inicio boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN guides.en_inicio IS
  'Guía que aparece arriba de todo en Inicio hasta que la persona aprueba su examen (Enzo, 06/12).';
UPDATE guides SET en_inicio = true
WHERE id = 'bcdb0a2a-6d7e-401f-ad5a-d6f498b33718' AND NOT en_inicio;

-- 3 y 4. El examen nuevo (solo si todavía no está).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM exam_questions WHERE exam_id = 'f97877b1-0c61-4b9a-ac04-cf7347bb4e79'
             AND question = '¿Quiénes cenan a las 19:00?') THEN
    RETURN;
  END IF;

  -- El intento viejo de Morena (sin nota: tenía escritas sin corregir).
  DELETE FROM exam_results
  WHERE id = '96943c69-fe12-412c-9abb-bfdf83da54c1'
    AND exam_id = 'f97877b1-0c61-4b9a-ac04-cf7347bb4e79'
    AND review_status = 'pending_review';

  -- Ya no queda ningún intento: borrar las preguntas viejas no borra respuestas de nadie.
  IF EXISTS (SELECT 1 FROM exam_results WHERE exam_id = 'f97877b1-0c61-4b9a-ac04-cf7347bb4e79') THEN
    RAISE EXCEPTION 'Quedan intentos del examen viejo: no toco las preguntas.';
  END IF;
  DELETE FROM exam_questions WHERE exam_id = 'f97877b1-0c61-4b9a-ac04-cf7347bb4e79';

  INSERT INTO exam_questions (exam_id, "order", question, options, correct_option, question_type)
  SELECT 'f97877b1-0c61-4b9a-ac04-cf7347bb4e79', v.orden, v.pregunta, v.opciones, v.correcta, 'multiple_choice'
  FROM (VALUES
      (0, 'Es un día con servicio de noche. ¿En qué horario se merienda?',
       '["De 16:30 a 17:30","De 16:00 a 17:00","De 17:00 a 18:00","Cuando haya un rato libre en la tarde"]'::jsonb, 0),
      (1, 'Es un día sin servicio de noche. ¿En qué horario se merienda?',
       '["De 16:30 a 17:30","De 17:00 a 18:00","De 16:00 a 17:00","Cuando haya un rato libre en la tarde"]'::jsonb, 2),
      (2, '¿Cómo es la merienda del personal?',
       '["Una pausa como la del almuerzo, sentado y con tiempo","Algo al pasar, rápido, sin descuidar el puesto","Un descanso de media hora fuera del salón","Lo mismo que la cena, pero más temprano"]'::jsonb, 1),
      (3, 'Hay 2 recepcionistas en el turno. ¿Cómo meriendan?',
       '["Las dos juntas, así vuelven más rápido al puesto","Ninguna: en recepción no se merienda","La que entró primero, la otra no","Se turnan: primero una y después la otra"]'::jsonb, 3),
      (4, 'Sos mozo y querés merendar. ¿Qué tenés que hacer antes?',
       '["Avisarle a un compañero para que te mire la plaza","Nada, la plaza puede quedar sola un rato","Esperar a que se vayan todas las mesas de tu plaza","Pedirle al encargado que cubra tu plaza mientras merendás"]'::jsonb, 0),
      (5, 'Estás en el pasillo 3/60. ¿Con quién te turnás para merendar?',
       '["Con el que esté libre en ese momento","Con el de la plaza que tenga menos mesas","Con el que está en 62/fin","Con el runner que esté en el salón"]'::jsonb, 2),
      (6, 'Entraste a las 9:00, tomaste café al entrar y almorzaste. Te vas a las 17:30. ¿Podés merendar?',
       '["Sí, en el horario de merienda y abonándola","No, en ese turno no hay merienda","Sí, pero solo un café sin nada para comer","Sí, si el encargado te da el descanso a esa hora"]'::jsonb, 1),
      (7, 'Entraste a las 9:00 y te quedás hasta las 19:30. ¿Qué te corresponde a la tarde?',
       '["Merienda y también la cena de las 19:00","Nada, porque ya tuviste café y almuerzo","Solo la cena de las 19:00, sin merienda","Podés merendar, pero no cenás"]'::jsonb, 3),
      (8, '¿Quiénes cenan a las 19:00?',
       '["Los que se quedan hasta el cierre o las 23:30","Todos los que estén trabajando a las 19:00","Los que se quedan hasta las 19:30 o 20:00","Todos los que hayan entrado después de las 16:00"]'::jsonb, 0),
      (9, '¿Por qué hay que turnarse para merendar?',
       '["Para que el encargado pueda controlar lo que se pide","Para que la cocina no se llene de pedidos juntos","Para que ningún sector ni plaza quede descubierto","Para que todos tengan el mismo tiempo de descanso"]'::jsonb, 2)
  ) AS v(orden, pregunta, opciones, correcta);

  UPDATE exams SET passing_score = 90 WHERE id = 'f97877b1-0c61-4b9a-ac04-cf7347bb4e79';
END $$;

-- Verificación: todas "listo".
SELECT 'texto: merienda, horario, turnos y cena' AS que,
       CASE WHEN position('Merienda y cena' IN content) > 0
             AND position('Merienda: horario y turnos' IN content) > 0
             AND position('en tu casa' IN lower(content)) = 0
            THEN 'listo' ELSE 'FALTA' END AS resultado
FROM guides WHERE id = 'bcdb0a2a-6d7e-401f-ad5a-d6f498b33718'
UNION ALL
SELECT 'arriba en Inicio hasta aprobarla',
       CASE WHEN en_inicio THEN 'listo' ELSE 'FALTA' END
FROM guides WHERE id = 'bcdb0a2a-6d7e-401f-ad5a-d6f498b33718'
UNION ALL
SELECT 'examen: ' || count(*) || ' preguntas de opción múltiple (correctas A/B/C/D: '
         || count(*) FILTER (WHERE correct_option = 0) || '/' || count(*) FILTER (WHERE correct_option = 1) || '/'
         || count(*) FILTER (WHERE correct_option = 2) || '/' || count(*) FILTER (WHERE correct_option = 3) || ')',
       CASE WHEN count(*) = 10 AND bool_and(question_type = 'multiple_choice')
             AND bool_or(question = '¿Quiénes cenan a las 19:00?') THEN 'listo' ELSE 'FALTA' END
FROM exam_questions WHERE exam_id = 'f97877b1-0c61-4b9a-ac04-cf7347bb4e79'
UNION ALL
SELECT 'puestos que la tienen en su recorrido: ' || count(*), CASE WHEN count(*) > 0 THEN 'listo' ELSE 'FALTA' END
FROM guide_paths WHERE guide_id = 'bcdb0a2a-6d7e-401f-ad5a-d6f498b33718';
