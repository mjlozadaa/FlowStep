-- Pruebas de rachas y logros. Todo ocurre en una transaccion que se revierte.
-- Ejecutar con psql -v ON_ERROR_STOP=1 o con: npm run db:setup -- --tests
BEGIN;

CREATE FUNCTION pg_temp.at_noon(p_offset INTEGER) RETURNS TIMESTAMP LANGUAGE sql AS $$
    SELECT (((fn_streak_today() + p_offset) + TIME '12:00') AT TIME ZONE 'America/La_Paz')
           AT TIME ZONE current_setting('TimeZone')
$$;

-- Crea una actividad programada para hoy + p_offset (con la agenda hecha 40 dias antes).
CREATE FUNCTION pg_temp.planned(p_stage INTEGER, p_offset INTEGER) RETURNS INTEGER LANGUAGE plpgsql AS $$
DECLARE v_id INTEGER;
BEGIN
    INSERT INTO "ACTIVITY" (stage_id, title, type) VALUES (p_stage, 'Actividad ' || p_offset, 'practice')
    RETURNING activity_id INTO v_id;
    INSERT INTO "ACTIVITY_SCHEDULE" (activity_id, version_number, scheduled_date, created_at)
    VALUES (v_id, 1, fn_streak_today() + p_offset, pg_temp.at_noon(-40));
    RETURN v_id;
END $$;

CREATE FUNCTION pg_temp.complete(p_activity INTEGER, p_offset INTEGER) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
    UPDATE "ACTIVITY" SET status = 'completed' WHERE activity_id = p_activity;
    INSERT INTO "ACTIVITY_STATUS_HISTORY" (activity_id, previous_status, new_status, changed_at)
    VALUES (p_activity, 'pending', 'completed', pg_temp.at_noon(p_offset));
END $$;

CREATE FUNCTION pg_temp.uncheck(p_activity INTEGER, p_offset INTEGER) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
    UPDATE "ACTIVITY" SET status = 'pending' WHERE activity_id = p_activity;
    INSERT INTO "ACTIVITY_STATUS_HISTORY" (activity_id, previous_status, new_status, changed_at)
    VALUES (p_activity, 'completed', 'pending', pg_temp.at_noon(p_offset) + INTERVAL '1 minute');
END $$;

CREATE FUNCTION pg_temp.fresh_stage(p_name TEXT, OUT o_user INTEGER, OUT o_goal INTEGER, OUT o_stage INTEGER)
LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO "APP_USER" (name, email, password_hash)
    VALUES (p_name, p_name || '-' || txid_current() || '@rachas.test', 'test')
    RETURNING user_id INTO o_user;
    INSERT INTO "GOAL" (user_id, title, user_description, start_date)
    VALUES (o_user, 'Meta ' || p_name, 'prueba', fn_streak_today() - 90) RETURNING goal_id INTO o_goal;
    INSERT INTO "STAGE" (goal_id, name) VALUES (o_goal, 'Etapa ' || p_name) RETURNING stage_id INTO o_stage;
END $$;

CREATE FUNCTION pg_temp.expect(p_label TEXT, p_user INTEGER, p_current INTEGER, p_best INTEGER, p_today TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE r RECORD;
BEGIN
    SELECT * INTO STRICT r FROM v_user_streak WHERE user_id = p_user;
    IF (r.current_streak, r.best_streak, r.today_status) IS DISTINCT FROM (p_current, p_best, p_today) THEN
        RAISE EXCEPTION '%: se esperaba (%, %, %) y se obtuvo (%, %, %)',
            p_label, p_current, p_best, p_today, r.current_streak, r.best_streak, r.today_status;
    END IF;
END $$;

DO $$
DECLARE
    t RECORD;
    a INTEGER;
    b INTEGER;
    n INTEGER;
    zone TEXT;
BEGIN
    -- 1. Usuario sin nada: racha 0.
    t := pg_temp.fresh_stage('vacio');
    PERFORM pg_temp.expect('sin datos', t.o_user, 0, 0, 'rest');

    -- 2. Los dias sin plan no cortan (cumple -4 y -2; -3 y -1 son de descanso).
    t := pg_temp.fresh_stage('descanso');
    PERFORM pg_temp.complete(pg_temp.planned(t.o_stage, -4), -4);
    PERFORM pg_temp.complete(pg_temp.planned(t.o_stage, -2), -2);
    PERFORM pg_temp.expect('descanso', t.o_user, 2, 2, 'rest');

    -- 3. Hoy programado y aun sin hacer: pendiente, no corta. Al hacerlo, suma 1.
    a := pg_temp.planned(t.o_stage, 0);
    PERFORM pg_temp.expect('hoy pendiente', t.o_user, 2, 2, 'pending');
    PERFORM pg_temp.complete(a, 0);
    PERFORM pg_temp.expect('hoy cumplido', t.o_user, 3, 3, 'done');

    -- 4. Una segunda actividad el mismo dia no vuelve a sumar.
    PERFORM pg_temp.complete(pg_temp.planned(t.o_stage, 0), 0);
    PERFORM pg_temp.expect('dos en un dia', t.o_user, 3, 3, 'done');

    -- 5. Desmarcar lo unico de hoy devuelve el dia a pendiente.
    PERFORM pg_temp.uncheck(sc.activity_id, 0)
    FROM "ACTIVITY_SCHEDULE" sc
    JOIN "ACTIVITY" a2 ON a2.activity_id = sc.activity_id
    WHERE a2.stage_id = t.o_stage AND sc.scheduled_date = fn_streak_today();
    PERFORM pg_temp.expect('desmarcar', t.o_user, 2, 2, 'pending');

    -- 6. Un dia programado que paso sin cumplirse corta; la mejor racha se conserva.
    t := pg_temp.fresh_stage('fallo');
    PERFORM pg_temp.complete(pg_temp.planned(t.o_stage, -5), -5);
    PERFORM pg_temp.complete(pg_temp.planned(t.o_stage, -4), -4);
    PERFORM pg_temp.complete(pg_temp.planned(t.o_stage, -3), -3);
    a := pg_temp.planned(t.o_stage, -1);
    PERFORM pg_temp.expect('fallo', t.o_user, 0, 3, 'rest');

    -- 7. Reprogramar DESPUES de que el dia paso no borra el fallo.
    INSERT INTO "ACTIVITY_SCHEDULE" (activity_id, version_number, scheduled_date, created_at)
    VALUES (a, 2, fn_streak_today() + 3, pg_temp.at_noon(0));
    PERFORM pg_temp.expect('reprogramar tarde', t.o_user, 0, 3, 'rest');

    -- 8. Reprogramar ANTES de que termine el dia si evita el corte.
    UPDATE "ACTIVITY_SCHEDULE" SET created_at = pg_temp.at_noon(-1) WHERE activity_id = a AND version_number = 2;
    PERFORM pg_temp.expect('reprogramar a tiempo', t.o_user, 3, 3, 'rest');

    -- 9. Objetivo pausado ese dia: no corta. Sin la pausa, si.
    t := pg_temp.fresh_stage('pausa');
    PERFORM pg_temp.complete(pg_temp.planned(t.o_stage, -3), -3);
    PERFORM pg_temp.planned(t.o_stage, -1);
    PERFORM pg_temp.expect('antes de pausar', t.o_user, 0, 1, 'rest');
    INSERT INTO "GOAL_STATUS_HISTORY" (goal_id, previous_status, new_status, changed_at)
    VALUES (t.o_goal, 'active', 'paused', pg_temp.at_noon(-2));
    PERFORM pg_temp.expect('pausado', t.o_user, 1, 1, 'rest');

    -- 10. Actividad eliminada antes de su dia: no corta.
    t := pg_temp.fresh_stage('borrada');
    PERFORM pg_temp.complete(pg_temp.planned(t.o_stage, -3), -3);
    a := pg_temp.planned(t.o_stage, -1);
    UPDATE "ACTIVITY" SET deleted_at = pg_temp.at_noon(-2) WHERE activity_id = a;
    PERFORM pg_temp.expect('borrada', t.o_user, 1, 1, 'rest');

    -- 11. Actividad adelantada: su dia programado ya no exige nada.
    t := pg_temp.fresh_stage('adelantada');
    PERFORM pg_temp.complete(pg_temp.planned(t.o_stage, -1), -3);
    PERFORM pg_temp.expect('adelantada', t.o_user, 1, 1, 'rest');

    -- 12. Limite sin actividad: 7 dias en blanco aguantan, 8 cortan.
    t := pg_temp.fresh_stage('siete');
    PERFORM pg_temp.complete(pg_temp.planned(t.o_stage, -16), -16);
    PERFORM pg_temp.complete(pg_temp.planned(t.o_stage, -8), -8);
    PERFORM pg_temp.expect('siete en blanco', t.o_user, 2, 2, 'rest');
    t := pg_temp.fresh_stage('ocho');
    PERFORM pg_temp.complete(pg_temp.planned(t.o_stage, -9), -9);
    PERFORM pg_temp.expect('ocho en blanco', t.o_user, 0, 1, 'rest');

    -- 13. Sesion de trabajo del mismo dia cuenta; una antedatada no.
    t := pg_temp.fresh_stage('sesion');
    a := pg_temp.planned(t.o_stage, 0);
    INSERT INTO "WORK_SESSION" (activity_id, session_date, minutes_spent, created_at)
    VALUES (a, fn_streak_today() - 5, 30, pg_temp.at_noon(0));
    PERFORM pg_temp.expect('sesion antedatada', t.o_user, 0, 0, 'pending');
    INSERT INTO "WORK_SESSION" (activity_id, session_date, minutes_spent, created_at)
    VALUES (a, fn_streak_today(), 30, pg_temp.at_noon(0));
    PERFORM pg_temp.expect('sesion de hoy', t.o_user, 1, 1, 'done');

    -- 14. Zona horaria: algo hecho a las 23:30 de Bolivia cuenta ese dia,
    --     tanto con la sesion en America/La_Paz como en UTC.
    FOREACH zone IN ARRAY ARRAY['America/La_Paz', 'UTC', 'Asia/Tokyo'] LOOP
        PERFORM set_config('TimeZone', zone, true);
        IF fn_streak_day(((TIMESTAMP '2026-03-10 23:30') AT TIME ZONE 'America/La_Paz')
                         AT TIME ZONE zone) <> DATE '2026-03-10' THEN
            RAISE EXCEPTION 'zona %: las 23:30 de Bolivia cambiaron de dia', zone;
        END IF;
        IF fn_streak_day(((TIMESTAMP '2026-03-11 00:15') AT TIME ZONE 'America/La_Paz')
                         AT TIME ZONE zone) <> DATE '2026-03-11' THEN
            RAISE EXCEPTION 'zona %: las 00:15 de Bolivia cambiaron de dia', zone;
        END IF;
    END LOOP;
    PERFORM set_config('TimeZone', 'America/La_Paz', true);

    -- 15. Insignias: etapa, meta y constancia 3; llamar dos veces no duplica.
    t := pg_temp.fresh_stage('insignias');
    PERFORM pg_temp.complete(pg_temp.planned(t.o_stage, -2), -2);
    PERFORM pg_temp.complete(pg_temp.planned(t.o_stage, -1), -1);
    a := pg_temp.planned(t.o_stage, 0);
    PERFORM fn_award_achievements(t.o_user);
    SELECT COUNT(*) INTO n FROM "USER_ACHIEVEMENT" WHERE user_id = t.o_user;
    IF n <> 0 THEN RAISE EXCEPTION 'insignias: se otorgo algo antes de tiempo (%)', n; END IF;
    PERFORM pg_temp.complete(a, 0);
    PERFORM fn_award_achievements(t.o_user);
    PERFORM fn_award_achievements(t.o_user);
    IF (SELECT array_agg(code::text ORDER BY code) FROM "USER_ACHIEVEMENT"
         WHERE user_id = t.o_user AND seen_at IS NULL)
       IS DISTINCT FROM ARRAY['goal_complete', 'stage_complete', 'streak_3'] THEN
        RAISE EXCEPTION 'insignias: no se otorgaron exactamente etapa, meta y constancia 3';
    END IF;

    -- 16. Son permanentes: desmarcar no las quita ni volver a completar las duplica.
    UPDATE "ACTIVITY" SET status = 'pending' WHERE activity_id = a;
    PERFORM fn_award_achievements(t.o_user);
    PERFORM pg_temp.complete(a, 0);
    PERFORM fn_award_achievements(t.o_user);
    SELECT COUNT(*) INTO n FROM "USER_ACHIEVEMENT" WHERE user_id = t.o_user;
    IF n <> 3 THEN RAISE EXCEPTION 'insignias: deberian seguir siendo 3 y hay %', n; END IF;

    -- 17. Etapa superada es acumulable: una por cada etapa.
    INSERT INTO "STAGE" (goal_id, name, sort_order) VALUES (t.o_goal, 'Segunda', 2) RETURNING stage_id INTO b;
    PERFORM pg_temp.complete(pg_temp.planned(b, 0), 0);
    PERFORM fn_award_achievements(t.o_user);
    SELECT COUNT(*) INTO n FROM "USER_ACHIEVEMENT" WHERE user_id = t.o_user AND code = 'stage_complete';
    IF n <> 2 THEN RAISE EXCEPTION 'insignias: se esperaban 2 etapas superadas y hay %', n; END IF;

    -- 18. Lo ganado hace dias entra como ya visto (sin celebracion atrasada).
    t := pg_temp.fresh_stage('antiguo');
    PERFORM pg_temp.complete(pg_temp.planned(t.o_stage, -20), -20);
    PERFORM fn_award_achievements(t.o_user);
    IF EXISTS (SELECT 1 FROM "USER_ACHIEVEMENT" WHERE user_id = t.o_user AND seen_at IS NULL) THEN
        RAISE EXCEPTION 'insignias: una insignia antigua quedo pendiente de celebrar';
    END IF;

    -- 19. Semana completa: semana terminada con 2 dias programados y ambos cumplidos.
    t := pg_temp.fresh_stage('semana');
    n := (date_trunc('week', fn_streak_today()::timestamp)::date - 7) - fn_streak_today();
    PERFORM pg_temp.complete(pg_temp.planned(t.o_stage, n), n);
    PERFORM pg_temp.complete(pg_temp.planned(t.o_stage, n + 2), n + 2);
    PERFORM fn_award_achievements(t.o_user);
    IF (SELECT COUNT(*) FROM "USER_ACHIEVEMENT" WHERE user_id = t.o_user AND code = 'perfect_week') <> 1 THEN
        RAISE EXCEPTION 'insignias: falta la semana completa';
    END IF;

    -- 20. Puntaje perfecto: solo con todo correcto, y solo la primera vez.
    t := pg_temp.fresh_stage('evaluacion');
    FOR a IN 1..3 LOOP
        INSERT INTO "ASSESSMENT" (goal_id) VALUES (t.o_goal) RETURNING assessment_id INTO b;
        WITH q AS (
            INSERT INTO "ASSESSMENT_QUESTION" (assessment_id, question_text)
            VALUES (b, 'Pregunta') RETURNING question_id
        ), o AS (
            INSERT INTO "QUESTION_OPTION" (question_id, option_key, option_text, is_correct)
            SELECT question_id, k, k, k = 'A' FROM q, unnest(ARRAY['A', 'B']) k
            RETURNING option_id, question_id, option_key
        ), att AS (
            INSERT INTO "ASSESSMENT_ATTEMPT" (assessment_id, user_id) VALUES (b, t.o_user)
            RETURNING attempt_id
        )
        INSERT INTO "ATTEMPT_ANSWER" (attempt_id, question_id, option_id)
        SELECT att.attempt_id, o.question_id, o.option_id
        FROM att, o WHERE o.option_key = CASE WHEN a = 1 THEN 'B' ELSE 'A' END;
        UPDATE "ASSESSMENT_ATTEMPT" SET submitted_at = CURRENT_TIMESTAMP WHERE assessment_id = b;
        PERFORM fn_award_achievements(t.o_user);
        SELECT COUNT(*) INTO n FROM "USER_ACHIEVEMENT" WHERE user_id = t.o_user AND code = 'first_perfect_eval';
        IF n <> (CASE WHEN a = 1 THEN 0 ELSE 1 END) THEN
            RAISE EXCEPTION 'insignias: puntaje perfecto incorrecto tras el intento % (hay %)', a, n;
        END IF;
    END LOOP;

    -- 21. Desmarcar hoy una actividad hecha hace dias no borra ese dia.
    t := pg_temp.fresh_stage('desmarcar-viejo');
    PERFORM pg_temp.complete(pg_temp.planned(t.o_stage, -3), -3);
    a := pg_temp.planned(t.o_stage, -2);
    PERFORM pg_temp.complete(a, -2);
    PERFORM pg_temp.complete(pg_temp.planned(t.o_stage, -1), -1);
    PERFORM pg_temp.uncheck(a, 0);
    PERFORM pg_temp.expect('desmarcar algo viejo', t.o_user, 3, 3, 'rest');

    -- 22. Volver a marcarla hoy lo deja igual: no suma el dia de hoy.
    UPDATE "ACTIVITY" SET status = 'completed' WHERE activity_id = a;
    INSERT INTO "ACTIVITY_STATUS_HISTORY" (activity_id, previous_status, new_status, changed_at)
    VALUES (a, 'pending', 'completed', pg_temp.at_noon(0) + INTERVAL '2 minutes');
    PERFORM pg_temp.expect('volver a marcar algo viejo', t.o_user, 3, 3, 'rest');

    -- 23. Algo adelantado y desmarcado despues no convierte su dia programado en fallo.
    t := pg_temp.fresh_stage('adelantada-desmarcada');
    a := pg_temp.planned(t.o_stage, -1);
    PERFORM pg_temp.complete(a, -3);
    PERFORM pg_temp.uncheck(a, 0);
    PERFORM pg_temp.expect('adelantada y desmarcada', t.o_user, 1, 1, 'rest');

    -- 24. Borrar lo pendiente no da etapa ni meta.
    t := pg_temp.fresh_stage('borrar-pendientes');
    FOR n IN 1..10 LOOP
        a := pg_temp.planned(t.o_stage, n);
        IF n = 1 THEN
            PERFORM pg_temp.complete(a, 0);
        ELSE
            UPDATE "ACTIVITY" SET deleted_at = CURRENT_TIMESTAMP WHERE activity_id = a;
        END IF;
    END LOOP;
    PERFORM fn_award_achievements(t.o_user);
    IF EXISTS (SELECT 1 FROM "USER_ACHIEVEMENT"
                WHERE user_id = t.o_user AND code IN ('stage_complete', 'goal_complete')) THEN
        RAISE EXCEPTION 'insignias: borrar 9 de 10 actividades dio etapa o meta';
    END IF;

    -- 25. Con 8 de 10 hechas y 2 borradas si se ganan, y lo agregado a mano no cuenta en contra.
    t := pg_temp.fresh_stage('borrar-pocas');
    FOR n IN 1..10 LOOP
        a := pg_temp.planned(t.o_stage, n);
        IF n <= 8 THEN
            PERFORM pg_temp.complete(a, 0);
        ELSE
            UPDATE "ACTIVITY" SET deleted_at = CURRENT_TIMESTAMP WHERE activity_id = a;
        END IF;
    END LOOP;
    FOR n IN 1..5 LOOP
        INSERT INTO "ACTIVITY" (stage_id, title, type, origin, deleted_at)
        VALUES (t.o_stage, 'por error', 'practice', 'manual', CURRENT_TIMESTAMP);
    END LOOP;
    PERFORM fn_award_achievements(t.o_user);
    SELECT COUNT(*) INTO n FROM "USER_ACHIEVEMENT"
     WHERE user_id = t.o_user AND code IN ('stage_complete', 'goal_complete');
    IF n <> 2 THEN RAISE EXCEPTION 'insignias: con 8 de 10 hechas se esperaban etapa y meta, hay %', n; END IF;

    RAISE NOTICE 'Rachas y logros: todas las pruebas pasaron';
END $$;

ROLLBACK;
