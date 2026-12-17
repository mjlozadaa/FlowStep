-- Chat contextual por meta. Se puede reaplicar sin duplicar la tabla ni el indice.
BEGIN;

CREATE TABLE IF NOT EXISTS "CHAT_MESSAGE" (
    id SERIAL PRIMARY KEY,
    goal_id INTEGER NOT NULL REFERENCES "GOAL"(goal_id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES "APP_USER"(user_id),
    role VARCHAR(9) NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_chat_message_role
        CHECK (role IN ('user', 'assistant')),
    CONSTRAINT chk_chat_message_content_nonempty
        CHECK (length(btrim(content)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_chat_message_goal_created_at
    ON "CHAT_MESSAGE" (goal_id, created_at);

COMMIT;
