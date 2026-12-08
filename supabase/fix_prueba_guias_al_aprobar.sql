-- ============================================================
-- Período de prueba: al aprobar la guía principal se abren las demás
--
-- Enzo, 06/12: Jazmín aprobó Conocimientos Fundamentales y no se le
-- habilitaron las otras guías ("¿no se puede hacer solo?"). Eligió que al
-- aprobar la guía principal se le abran las guías de su puesto, pero que siga
-- figurando "a prueba" (en Usuarios y con el cartel de faltas graves en
-- Inicio) hasta que un encargado lo pase al equipo.
--
-- Qué hace: puede_usar_guia (el freno de verdad, dentro de
-- get_exam_questions y submit_exam) deja pasar también a quien está a prueba
-- y ya aprobó el examen de la guía principal. No cambia a nadie de "a prueba"
-- a "equipo" ni toca ningún examen. Se puede correr dos veces.
-- ============================================================

-- Freno: tienen que estar el bloqueo de prueba y la charla (para_todos).
DO $$
BEGIN
  IF to_regprocedure('public.puede_usar_guia(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Falta el bloqueo de prueba: corré primero supabase/add_bloqueo_prueba.sql.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = 'guides' AND column_name = 'para_todos') THEN
    RAISE EXCEPTION 'Falta guides.para_todos: corré primero supabase/add_charla_art.sql.';
  END IF;
END $$;

-- ¿La persona logueada puede ver y rendir esta guía?
CREATE OR REPLACE FUNCTION puede_usar_guia(p_guide_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND (
      is_admin()
      -- Del equipo (o sin elegir todavía en la bienvenida): todo habilitado.
      OR COALESCE((SELECT experience FROM profiles WHERE id = auth.uid()), '') <> 'nuevo'
      -- En prueba: la guía principal y las que son para todo el personal.
      OR COALESCE((SELECT is_primary OR para_todos FROM guides WHERE id = p_guide_id), false)
      -- En prueba, pero ya aprobó la guía principal: se le abren las demás (Enzo, 06/12).
      OR EXISTS (
        SELECT 1
        FROM exam_results r
        JOIN exams e ON e.id = r.exam_id
        JOIN guides g ON g.id = e.guide_id
        WHERE r.user_id = auth.uid() AND r.passed AND g.is_primary
      )
    );
$$;
GRANT EXECUTE ON FUNCTION puede_usar_guia(uuid) TO authenticated;

-- Verificación: quiénes están a prueba y si ya se les abrieron las guías.
SELECT p.full_name AS a_prueba, p.puesto,
       CASE WHEN EXISTS (
              SELECT 1 FROM exam_results r JOIN exams e ON e.id = r.exam_id JOIN guides g ON g.id = e.guide_id
              WHERE r.user_id = p.id AND r.passed AND g.is_primary)
            THEN 'aprobó la principal: ya ve todas las guías'
            ELSE 'todavía solo la principal' END AS guias
FROM profiles p
WHERE p.experience = 'nuevo' AND p.status = 'approved' AND p.role <> 'admin'
ORDER BY 3, 1;
