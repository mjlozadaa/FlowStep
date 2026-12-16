-- FLOWSTEP - Rachas y logros: vistas de calculo y funcion de otorgamiento.
-- Aplicar despues de 15_streaks_schema.sql. Repetible. Solo lee las tablas existentes.
--
-- Zona horaria: un "dia" es siempre un dia calendario de Bolivia (America/La_Paz).
-- Las columnas TIMESTAMP que llena la base con CURRENT_TIMESTAMP quedan en la zona de
-- la sesion, asi que fn_streak_day las interpreta en esa zona y luego las pasa a
-- La Paz. El resultado es el mismo con la sesion en UTC o en America/La_Paz, y no
-- hace falta cambiar la configuracion del servidor ni del backend.
-- Los dias cumplidos se toman de ACTIVITY_STATUS_HISTORY.changed_at (lo pone la base)
-- y no de ACTIVITY.completed_at (lo pone Node, con la zona del proceso).
BEGIN;

CREATE OR REPLACE FUNCTION fn_streak_day(p_ts TIMESTAMP)
RETURNS DATE LANGUAGE sql STABLE AS $$
    SELECT ((p_ts AT TIME ZONE current_setting('TimeZone')) AT TIME ZONE 'America/La_Paz')::date
$$;

CREATE OR REPLACE FUNCTION fn_streak_today()
RETURNS DATE LANGUAGE sql STABLE AS $$
    SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')::date
$$;

-- Dia en que se completo cada actividad que HOY sigue completada.
-- from_history = FALSE: no hay transicion registrada (datos antiguos o semillas);
-- sirve para saber que ya estaba hecha, pero no suma a la racha.
CREATE OR REPLACE VIEW v_streak_activity_completion AS
SELECT a.activity_id,
       COALESCE(fn_streak_day(h.changed_at), a.completed_at::date) AS day,
       h.changed_at IS NOT NULL AS from_history
FROM "ACTIVITY" a
LEFT JOIN LATERAL (
    SELECT changed_at
    FROM "ACTIVITY_STATUS_HISTORY"
    WHERE activity_id = a.activity_id AND new_status = 'completed'
    ORDER BY changed_at DESC, activity_status_history_id DESC
    LIMIT 1
) h ON TRUE
WHERE a.status = 'completed';

-- Dias en que se hizo cada actividad: ese dia empezo sin completar y termino
-- completada. Asi, desmarcarla otro dia no borra un dia ya cumplido, desmarcarla
-- el mismo dia si lo quita, y desmarcar y volver a marcar algo que ya estaba
-- hecho no suma el dia de hoy.
CREATE OR REPLACE VIEW v_streak_activity_days AS
SELECT activity_id, day
FROM (
    SELECT activity_id,
           fn_streak_day(changed_at) AS day,
           (array_agg(previous_status ORDER BY changed_at, activity_status_history_id))[1] AS status_at_start,
           (array_agg(new_status ORDER BY changed_at DESC, activity_status_history_id DESC))[1] AS status_at_end
    FROM "ACTIVITY_STATUS_HISTORY"
    GROUP BY activity_id, fn_streak_day(changed_at)
) per_day
WHERE status_at_start <> 'completed' AND status_at_end = 'completed';

-- Dias cumplidos: se hizo una actividad ese dia o se registro una sesion de trabajo
-- ese mismo dia (una sesion antedatada no rellena el pasado).
CREATE OR REPLACE VIEW v_user_fulfilled_days AS
SELECT g.user_id, c.day
FROM v_streak_activity_days c
JOIN "ACTIVITY" a ON a.activity_id = c.activity_id
JOIN "STAGE" s ON s.stage_id = a.stage_id
JOIN "GOAL" g ON g.goal_id = s.goal_id
WHERE c.day <= fn_streak_today()
UNION
SELECT g.user_id, w.session_date
FROM "WORK_SESSION" w
JOIN "ACTIVITY" a ON a.activity_id = w.activity_id
JOIN "STAGE" s ON s.stage_id = a.stage_id
JOIN "GOAL" g ON g.goal_id = s.goal_id
WHERE w.session_date = fn_streak_day(w.created_at)
  AND w.session_date <= fn_streak_today();

-- Dias programados, segun la agenda tal como estaba al terminar cada dia.
CREATE OR REPLACE VIEW v_user_planned_days AS
SELECT DISTINCT g.user_id, sc.scheduled_date AS day
FROM "ACTIVITY_SCHEDULE" sc
JOIN "ACTIVITY" a ON a.activity_id = sc.activity_id
JOIN "STAGE" s ON s.stage_id = a.stage_id
JOIN "GOAL" g ON g.goal_id = s.goal_id
WHERE fn_streak_day(sc.created_at) <= sc.scheduled_date
  -- era la version vigente ese dia (reprogramar despues no borra el fallo)
  AND NOT EXISTS (
      SELECT 1 FROM "ACTIVITY_SCHEDULE" newer
      WHERE newer.activity_id = sc.activity_id
        AND newer.version_number > sc.version_number
        AND fn_streak_day(newer.created_at) <= sc.scheduled_date)
  AND (a.deleted_at IS NULL OR fn_streak_day(a.deleted_at) > sc.scheduled_date)
  AND (g.deleted_at IS NULL OR fn_streak_day(g.deleted_at) > sc.scheduled_date)
  -- no estaba ya completada al empezar ese dia (desmarcarla otro dia no lo cambia),
  -- o se desmarco ese mismo dia y termino el dia sin completar
  AND (COALESCE(
      (SELECT h.new_status FROM "ACTIVITY_STATUS_HISTORY" h
        WHERE h.activity_id = a.activity_id AND fn_streak_day(h.changed_at) < sc.scheduled_date
        ORDER BY h.changed_at DESC, h.activity_status_history_id DESC LIMIT 1),
      (SELECT h.previous_status FROM "ACTIVITY_STATUS_HISTORY" h
        WHERE h.activity_id = a.activity_id
        ORDER BY h.changed_at, h.activity_status_history_id LIMIT 1),
      CASE WHEN a.status = 'completed' AND a.completed_at::date < sc.scheduled_date
           THEN 'completed'::"ACTIVITY_status_enum" ELSE 'pending'::"ACTIVITY_status_enum" END
  ) <> 'completed'
  OR (SELECT h.new_status FROM "ACTIVITY_STATUS_HISTORY" h
        WHERE h.activity_id = a.activity_id AND fn_streak_day(h.changed_at) = sc.scheduled_date
        ORDER BY h.changed_at DESC, h.activity_status_history_id DESC LIMIT 1) <> 'completed')
  -- el objetivo no estaba pausado ni archivado al terminar ese dia
  AND COALESCE(
      (SELECT gh.new_status FROM "GOAL_STATUS_HISTORY" gh
        WHERE gh.goal_id = g.goal_id AND fn_streak_day(gh.changed_at) <= sc.scheduled_date
        ORDER BY gh.changed_at DESC, gh.goal_status_history_id DESC LIMIT 1),
      (SELECT gh.previous_status FROM "GOAL_STATUS_HISTORY" gh
        WHERE gh.goal_id = g.goal_id
        ORDER BY gh.changed_at, gh.goal_status_history_id LIMIT 1),
      g.status) IN ('active', 'completed');

-- Cada dia cumplido con su posicion dentro de su racha. Una racha se corta con un
-- dia programado que paso sin cumplirse o con mas de 7 dias seguidos sin cumplir.
CREATE OR REPLACE VIEW v_user_streak_days AS
WITH missed AS (
    SELECT p.user_id, p.day
    FROM v_user_planned_days p
    WHERE p.day < fn_streak_today()
      AND NOT EXISTS (
          SELECT 1 FROM v_user_fulfilled_days f WHERE f.user_id = p.user_id AND f.day = p.day)
), events AS (
    SELECT user_id, day, FALSE AS is_miss FROM v_user_fulfilled_days
    UNION ALL
    SELECT user_id, day, TRUE FROM missed
), counted AS (
    SELECT user_id, day, is_miss,
           COUNT(*) FILTER (WHERE is_miss) OVER (PARTITION BY user_id ORDER BY day) AS misses_so_far
    FROM events
), flagged AS (
    SELECT user_id, day,
           CASE
               WHEN LAG(day) OVER w IS NULL THEN 1
               WHEN misses_so_far <> LAG(misses_so_far) OVER w THEN 1
               WHEN day - LAG(day) OVER w > 8 THEN 1
               ELSE 0
           END AS starts_run
    FROM counted
    WHERE NOT is_miss
    WINDOW w AS (PARTITION BY user_id ORDER BY day)
), runs AS (
    SELECT user_id, day,
           SUM(starts_run) OVER (PARTITION BY user_id ORDER BY day) AS run_id
    FROM flagged
)
SELECT user_id, day, run_id,
       ROW_NUMBER() OVER (PARTITION BY user_id, run_id ORDER BY day)::integer AS run_length
FROM runs;

CREATE OR REPLACE VIEW v_user_streak AS
SELECT u.user_id,
       COALESCE(CASE
           WHEN last_day.day IS NULL THEN 0
           WHEN fn_streak_today() - last_day.day > 8 THEN 0
           WHEN EXISTS (
               SELECT 1 FROM v_user_planned_days p
               WHERE p.user_id = u.user_id
                 AND p.day > last_day.day AND p.day < fn_streak_today()) THEN 0
           ELSE last_day.run_length
       END, 0) AS current_streak,
       COALESCE((SELECT MAX(d.run_length) FROM v_user_streak_days d
                 WHERE d.user_id = u.user_id), 0) AS best_streak,
       CASE
           WHEN last_day.day = fn_streak_today() THEN 'done'
           WHEN EXISTS (
               SELECT 1 FROM v_user_planned_days p
               WHERE p.user_id = u.user_id AND p.day = fn_streak_today()) THEN 'pending'
           ELSE 'rest'
       END AS today_status,
       last_day.day AS last_fulfilled_day
FROM "APP_USER" u
LEFT JOIN LATERAL (
    SELECT d.day, d.run_length
    FROM v_user_streak_days d
    WHERE d.user_id = u.user_id
    ORDER BY d.day DESC
    LIMIT 1
) last_day ON TRUE
WHERE u.deleted_at IS NULL;

-- Otorga lo que falte a un usuario. Se puede llamar cuantas veces se quiera.
-- Lo que se gano hace mas de un dia entra ya marcado como visto, para que al
-- instalar esta funcionalidad no salten de golpe celebraciones atrasadas.
CREATE OR REPLACE FUNCTION fn_award_achievements(p_user_id INTEGER)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE
    v_today DATE := fn_streak_today();
BEGIN
    -- Constancia: el primer dia en que alguna racha llego al umbral.
    INSERT INTO "USER_ACHIEVEMENT" (user_id, code, earned_on, seen_at)
    SELECT p_user_id, c.code, reached.day,
           CASE WHEN reached.day < v_today - 1 THEN CURRENT_TIMESTAMP END
    FROM "ACHIEVEMENT" c
    JOIN LATERAL (
        SELECT MIN(d.day) AS day
        FROM v_user_streak_days d
        WHERE d.user_id = p_user_id AND d.run_length = c.threshold
    ) reached ON reached.day IS NOT NULL
    WHERE c.threshold IS NOT NULL
    ON CONFLICT DO NOTHING;

    -- Etapa superada: una por etapa. Todo lo que queda debe estar completado, y lo
    -- completado debe ser al menos el 80% del plan: borrar lo pendiente no es hacerlo.
    -- Lo que la persona agrego a mano y luego borro no cuenta en contra.
    INSERT INTO "USER_ACHIEVEMENT" (user_id, code, stage_id, context, earned_on, seen_at)
    SELECT p_user_id, 'stage_complete', done.stage_id,
           jsonb_build_object('stage_name', done.name, 'goal_title', done.title),
           done.day,
           CASE WHEN done.day < v_today - 1 THEN CURRENT_TIMESTAMP END
    FROM (
        SELECT s.stage_id, s.name, g.title,
               COALESCE(MAX(c.day) FILTER (WHERE a.deleted_at IS NULL), v_today) AS day
        FROM "STAGE" s
        JOIN "GOAL" g ON g.goal_id = s.goal_id
        JOIN "ACTIVITY" a ON a.stage_id = s.stage_id
        LEFT JOIN v_streak_activity_completion c ON c.activity_id = a.activity_id
        WHERE g.user_id = p_user_id AND g.deleted_at IS NULL
        GROUP BY s.stage_id, s.name, g.title
        HAVING COUNT(*) FILTER (WHERE a.deleted_at IS NULL) > 0
           AND BOOL_AND(a.status = 'completed') FILTER (WHERE a.deleted_at IS NULL)
           AND COUNT(*) FILTER (WHERE a.status = 'completed')
               >= 0.8 * COUNT(*) FILTER (WHERE a.status = 'completed' OR a.deleted_at IS NULL OR a.origin <> 'manual')
    ) done
    ON CONFLICT DO NOTHING;

    -- Meta alcanzada: una por objetivo, con la misma regla que las etapas.
    INSERT INTO "USER_ACHIEVEMENT" (user_id, code, goal_id, context, earned_on, seen_at)
    SELECT p_user_id, 'goal_complete', done.goal_id,
           jsonb_build_object('goal_title', done.title),
           done.day,
           CASE WHEN done.day < v_today - 1 THEN CURRENT_TIMESTAMP END
    FROM (
        SELECT g.goal_id, g.title,
               COALESCE(MAX(c.day) FILTER (WHERE a.deleted_at IS NULL), v_today) AS day
        FROM "GOAL" g
        JOIN "STAGE" s ON s.goal_id = g.goal_id
        JOIN "ACTIVITY" a ON a.stage_id = s.stage_id
        LEFT JOIN v_streak_activity_completion c ON c.activity_id = a.activity_id
        WHERE g.user_id = p_user_id AND g.deleted_at IS NULL
        GROUP BY g.goal_id, g.title
        HAVING COUNT(*) FILTER (WHERE a.deleted_at IS NULL) > 0
           AND BOOL_AND(a.status = 'completed') FILTER (WHERE a.deleted_at IS NULL)
           AND COUNT(*) FILTER (WHERE a.status = 'completed')
               >= 0.8 * COUNT(*) FILTER (WHERE a.status = 'completed' OR a.deleted_at IS NULL OR a.origin <> 'manual')
    ) done
    ON CONFLICT DO NOTHING;

    -- Puntaje perfecto: solo la primera evaluacion enviada con todo correcto.
    INSERT INTO "USER_ACHIEVEMENT" (user_id, code, context, earned_on, seen_at)
    SELECT p_user_id, 'first_perfect_eval',
           jsonb_build_object('goal_title', g.title, 'total_questions', r.total_questions),
           fn_streak_day(r.submitted_at),
           CASE WHEN fn_streak_day(r.submitted_at) < v_today - 1 THEN CURRENT_TIMESTAMP END
    FROM v_assessment_attempt_result r
    JOIN "GOAL" g ON g.goal_id = r.goal_id
    WHERE r.user_id = p_user_id
      AND r.submitted_at IS NOT NULL
      AND r.total_questions > 0
      AND r.score = r.total_questions
    ORDER BY r.submitted_at, r.attempt_id
    LIMIT 1
    ON CONFLICT DO NOTHING;

    -- Semana completa: semanas ya terminadas, con 2 o mas dias programados y todos cumplidos.
    INSERT INTO "USER_ACHIEVEMENT" (user_id, code, period_start, earned_on, seen_at)
    SELECT p_user_id, 'perfect_week', w.week_start, w.week_start + 6,
           CASE WHEN w.week_start + 6 < v_today - 7 THEN CURRENT_TIMESTAMP END
    FROM (
        SELECT date_trunc('week', p.day::timestamp)::date AS week_start,
               COUNT(*) AS planned,
               COUNT(f.day) AS fulfilled
        FROM v_user_planned_days p
        LEFT JOIN v_user_fulfilled_days f ON f.user_id = p.user_id AND f.day = p.day
        WHERE p.user_id = p_user_id
        GROUP BY 1
    ) w
    WHERE w.planned >= 2 AND w.fulfilled = w.planned AND w.week_start + 6 < v_today
    ON CONFLICT DO NOTHING;
END $$;

COMMIT;
