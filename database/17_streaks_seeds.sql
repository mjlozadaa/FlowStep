-- FLOWSTEP - Datos de demostracion de rachas y logros.
-- Usuario: rachas.demo@flowstep.test   Contrasena: Rachas2026!   (solo para la demo)
--
-- Deja al usuario con 6 dias de racha, una actividad pendiente para HOY y la etapa 1
-- a una actividad de terminarse. Al completar esa actividad desde la app llega a 7
-- dias y saltan dos insignias: "Constancia 7" y "Etapa superada".
--
-- Las fechas son relativas a hoy. Se puede volver a correr la manana de la
-- presentacion: no elimina nada. Si el usuario de demo ya existe, se le cambia el
-- correo a uno de archivo y se crea otro nuevo con los datos de hoy.
BEGIN;

DO $$
DECLARE
    v_email  CONSTANT TEXT := 'rachas.demo@flowstep.test';
    v_user   INTEGER;
    v_goal   INTEGER;
    v_stage  INTEGER;
    v_act    INTEGER;
    v_today  DATE := fn_streak_today();
    v_titles TEXT[] := ARRAY['Instalar Python y el editor', 'Variables y tipos de datos',
                             'Operadores', 'Condicionales', 'Bucles', 'Listas y diccionarios',
                             'Funciones y modularidad'];
    v_day    DATE;
    i        INTEGER;
BEGIN
    UPDATE "APP_USER"
    SET email = 'rachas.demo.anterior-' || user_id || '@flowstep.test'
    WHERE email = v_email;

    INSERT INTO "APP_USER" (name, email, password_hash)
    VALUES ('Juan Demo', v_email, '$2b$10$b3oFz2Zkteyd2E4act7TyuC5hEogawGmiFnhoJaU5FlHP0ZZDO7VK')
    RETURNING user_id INTO v_user;

    INSERT INTO "GOAL" (user_id, title, user_description, start_date, due_date, priority)
    VALUES (v_user, 'Aprender Python para análisis de datos',
            'Objetivo de demostración de rachas y logros.', v_today - 40, v_today + 60, 'high')
    RETURNING goal_id INTO v_goal;

    INSERT INTO "STAGE" (goal_id, name, sort_order)
    VALUES (v_goal, 'Introducción a Python y Fundamentos', 1)
    RETURNING stage_id INTO v_stage;

    FOR i IN 1..7 LOOP
        v_day := v_today - 7 + i;
        INSERT INTO "ACTIVITY" (stage_id, title, type, sort_order, estimated_minutes)
        VALUES (v_stage, v_titles[i], 'practice', i, 45)
        RETURNING activity_id INTO v_act;

        INSERT INTO "ACTIVITY_SCHEDULE" (activity_id, version_number, scheduled_date, start_time, end_time, created_at)
        VALUES (v_act, 1, v_day, '19:00', '19:45', (v_today - 40) + TIME '12:00');

        IF v_day < v_today THEN
            UPDATE "ACTIVITY" SET status = 'completed', completed_at = v_day + TIME '12:00'
            WHERE activity_id = v_act;
            INSERT INTO "ACTIVITY_STATUS_HISTORY" (activity_id, previous_status, new_status, changed_at)
            VALUES (v_act, 'pending', 'completed', v_day + TIME '12:00');
        END IF;
    END LOOP;

    INSERT INTO "STAGE" (goal_id, name, sort_order)
    VALUES (v_goal, 'Análisis de datos con pandas', 2)
    RETURNING stage_id INTO v_stage;

    FOR i IN 1..3 LOOP
        INSERT INTO "ACTIVITY" (stage_id, title, type, sort_order, estimated_minutes)
        VALUES (v_stage, (ARRAY['Series y DataFrames', 'Limpieza de datos', 'Gráficos básicos'])[i],
                'practice', i, 60)
        RETURNING activity_id INTO v_act;
        INSERT INTO "ACTIVITY_SCHEDULE" (activity_id, version_number, scheduled_date, start_time, end_time)
        VALUES (v_act, 1, v_today + i * 2, '19:00', '20:00');
    END LOOP;

    -- Lo ganado hasta ayer queda como ya celebrado: en la demo solo salta lo de hoy.
    PERFORM fn_award_achievements(v_user);
    UPDATE "USER_ACHIEVEMENT" SET seen_at = CURRENT_TIMESTAMP WHERE user_id = v_user AND seen_at IS NULL;
END $$;

COMMIT;
