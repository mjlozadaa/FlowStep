-- FLOWSTEP - Rachas y logros (HU-56 a HU-62). Aplicar despues de 01 a 14.
-- Migracion aditiva, transaccional y repetible: solo crea dos tablas nuevas.
-- No modifica tablas, columnas, triggers ni vistas existentes.
-- Las rachas no se guardan: se calculan con las vistas de 16_streaks_views.sql.
BEGIN;

CREATE TABLE IF NOT EXISTS "ACHIEVEMENT" (
    code        VARCHAR(40) PRIMARY KEY,
    title       VARCHAR(80)  NOT NULL,
    description VARCHAR(200) NOT NULL,
    category    VARCHAR(20)  NOT NULL,
    icon        VARCHAR(40)  NOT NULL,          -- nombre de icono Feather
    threshold   INTEGER,                        -- dias, solo en insignias de constancia
    repeatable  BOOLEAN      NOT NULL DEFAULT FALSE,
    sort_order  INTEGER      NOT NULL DEFAULT 1,
    CONSTRAINT chk_achievement_category CHECK (category IN ('streak', 'stage', 'evaluation', 'goal')),
    CONSTRAINT chk_achievement_threshold CHECK (threshold IS NULL OR threshold > 0)
);

-- Una fila por insignia ganada. Es permanente; seen_at indica si ya se celebro.
--   goal_id      -> solo en goal_complete
--   stage_id     -> solo en stage_complete
--   period_start -> solo en perfect_week (lunes de esa semana)
CREATE TABLE IF NOT EXISTS "USER_ACHIEVEMENT" (
    user_achievement_id SERIAL PRIMARY KEY,
    user_id      INTEGER     NOT NULL REFERENCES "APP_USER"(user_id) ON DELETE CASCADE,
    code         VARCHAR(40) NOT NULL REFERENCES "ACHIEVEMENT"(code),
    goal_id      INTEGER REFERENCES "GOAL"(goal_id) ON DELETE CASCADE,
    stage_id     INTEGER REFERENCES "STAGE"(stage_id) ON DELETE CASCADE,
    period_start DATE,
    context      JSONB NOT NULL DEFAULT '{}'::jsonb,
    earned_on    DATE  NOT NULL,
    seen_at      TIMESTAMP,
    created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_achievement
    ON "USER_ACHIEVEMENT" (user_id, code, COALESCE(goal_id, 0), COALESCE(stage_id, 0),
                           COALESCE(period_start, DATE '1970-01-01'));

INSERT INTO "ACHIEVEMENT" (code, title, description, category, icon, threshold, repeatable, sort_order)
VALUES
    ('streak_3',           'Constancia 3',     'Llega a 3 días de racha.',                        'streak',     'zap',          3,    FALSE, 1),
    ('streak_7',           'Constancia 7',     'Llega a 7 días de racha.',                        'streak',     'zap',          7,    FALSE, 2),
    ('streak_14',          'Constancia 14',    'Llega a 14 días de racha.',                       'streak',     'zap',          14,   FALSE, 3),
    ('streak_30',          'Constancia 30',    'Llega a 30 días de racha.',                       'streak',     'zap',          30,   FALSE, 4),
    ('perfect_week',       'Semana completa',  'Cumple todos los días programados de una semana (mínimo 2).', 'streak', 'check-square', NULL, TRUE, 5),
    ('stage_complete',     'Etapa superada',   'Completa todas las actividades de una etapa.',    'stage',      'layers',       NULL, TRUE,  6),
    ('first_perfect_eval', 'Puntaje perfecto', 'Acierta todas las preguntas de una evaluación.',  'evaluation', 'star',         NULL, FALSE, 7),
    ('goal_complete',      'Meta alcanzada',   'Completa todas las actividades de un objetivo.',  'goal',       'flag',         NULL, TRUE,  8)
ON CONFLICT (code) DO UPDATE SET
    title = EXCLUDED.title, description = EXCLUDED.description, category = EXCLUDED.category,
    icon = EXCLUDED.icon, threshold = EXCLUDED.threshold, repeatable = EXCLUDED.repeatable,
    sort_order = EXCLUDED.sort_order;

COMMIT;
