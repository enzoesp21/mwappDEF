-- ============================================================
-- Planilla: vincular a Ignacio Gastón López con su fila
--
-- Revisado el 04/12 (Enzo: "¿están vinculados todos con su horario?"): su
-- usuario de la app (Barra, se registró el 02/12) no estaba enlazado. En la
-- planilla es LOPEZ IGNACIO GASTON (reloj 274), y en Horarios ya figura con
-- sus dos nombres ("Ignacio Gaston" en Barra e "Ignacio Lopez" en Caja). Con
-- esto ve su horario de los dos sectores.
--
-- Solo pone el usuario si la fila no tiene ninguno. Se puede correr dos veces.
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = 'ef5fec47-32ff-426d-b161-54e14991bc83') THEN
    RAISE EXCEPTION 'No encuentro el usuario de Ignacio Gastón López: no se cambió nada.';
  END IF;
  IF (SELECT count(*) FROM planilla_empleados WHERE nombre = 'LOPEZ IGNACIO GASTON') <> 1 THEN
    RAISE EXCEPTION 'No encuentro a LOPEZ IGNACIO GASTON en la planilla: no se cambió nada.';
  END IF;
  IF EXISTS (SELECT 1 FROM planilla_empleados WHERE nombre = 'LOPEZ IGNACIO GASTON'
             AND profile_id IS NOT NULL AND profile_id <> 'ef5fec47-32ff-426d-b161-54e14991bc83') THEN
    RAISE EXCEPTION 'Esa fila ya está enlazada a otro usuario: no se cambió nada.';
  END IF;
END $$;

UPDATE planilla_empleados
SET profile_id = 'ef5fec47-32ff-426d-b161-54e14991bc83'
WHERE nombre = 'LOPEZ IGNACIO GASTON' AND profile_id IS NULL;

-- Verificación: su fila, con el usuario y los dos nombres en Horarios.
SELECT e.nombre AS en_la_planilla, coalesce(p.full_name, 'FALTA') AS usuario_de_la_app,
       array_to_string(e.nombres_horario, ', ') AS en_horarios
FROM planilla_empleados e LEFT JOIN profiles p ON p.id = e.profile_id
WHERE e.nombre = 'LOPEZ IGNACIO GASTON';
