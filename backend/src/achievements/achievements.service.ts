import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

export type TodayStatus = 'done' | 'pending' | 'rest';
export type DayStatus = 'fulfilled' | 'missed' | 'pending' | 'rest';

export interface EarnedAchievement {
  id: number;
  code: string;
  title: string;
  description: string;
  category: string;
  icon: string;
  earned_on: string;
  context: Record<string, unknown>;
}

export interface StreakSummary {
  current: number;
  best: number;
  today_status: TodayStatus;
  next_milestone: { code: string; title: string; threshold: number; days_left: number } | null;
  week: { date: string; status: DayStatus; is_today: boolean }[];
  week_achievements: EarnedAchievement[];
}

export interface StreakReminder {
  current: number;
  /** Próximo día (YYYY-MM-DD) en que la racha se perdería si no se cumple, o null. */
  risk_day: string | null;
}

export interface StreakActivation {
  /** true si esta actividad es la que hizo que hoy cuente para la racha, y acaba de pasar. */
  activated: boolean;
  current: number;
}

export interface AchievementCatalogItem {
  code: string;
  title: string;
  description: string;
  category: string;
  icon: string;
  threshold: number | null;
  repeatable: boolean;
  count: number;
  earned: { id: number; earned_on: string; context: Record<string, unknown> }[];
  progress: { current: number; total: number; goal_title?: string } | null;
}

export interface AchievementList {
  summary: { earned: number; total: number };
  items: AchievementCatalogItem[];
}

/**
 * Contexto de una insignia ganada, con el nombre ACTUAL del objetivo y de la etapa
 * (pueden haberse renombrado) y `goal_deleted` si el objetivo fue eliminado. Lo
 * guardado al otorgarla queda solo como respaldo. Espera el alias `ua`.
 */
const EARNED_CONTEXT = `
  ua.context || COALESCE((
    SELECT jsonb_strip_nulls(jsonb_build_object(
             'goal_title', g.title,
             'stage_name', (SELECT name FROM "STAGE" WHERE stage_id = ua.stage_id),
             'goal_deleted', CASE WHEN g.deleted_at IS NOT NULL THEN TRUE END))
      FROM "GOAL" g
     WHERE g.goal_id = COALESCE(
             ua.goal_id,
             (SELECT goal_id FROM "STAGE" WHERE stage_id = ua.stage_id),
             CASE WHEN ua.code = 'first_perfect_eval' THEN (
               SELECT r.goal_id
                 FROM v_assessment_attempt_result r
                WHERE r.user_id = ua.user_id AND r.submitted_at IS NOT NULL
                  AND r.total_questions > 0 AND r.score = r.total_questions
                ORDER BY r.submitted_at, r.attempt_id
                LIMIT 1) END)
  ), '{}'::jsonb) AS context`;

const EARNED_COLUMNS = `
  ua.user_achievement_id AS id, ua.code, c.title, c.description, c.category, c.icon,
  to_char(ua.earned_on, 'YYYY-MM-DD') AS earned_on, ${EARNED_CONTEXT}`;

@Injectable()
export class AchievementsService {
  constructor(private readonly dataSource: DataSource) {}

  /** Otorga las insignias que falten. Es idempotente. */
  private async award(userId: number): Promise<void> {
    await this.dataSource.query('SELECT fn_award_achievements($1)', [userId]);
  }

  private async currentStreak(userId: number) {
    const [row] = await this.dataSource.query(
      'SELECT current_streak, best_streak, today_status FROM v_user_streak WHERE user_id = $1',
      [userId],
    );
    return {
      current: Number(row?.current_streak ?? 0),
      best: Number(row?.best_streak ?? 0),
      today: (row?.today_status ?? 'rest') as TodayStatus,
    };
  }

  async getStreak(userId: number): Promise<StreakSummary> {
    await this.award(userId);

    const [streak, week, milestones, weekAchievements] = await Promise.all([
      this.currentStreak(userId),
      this.dataSource.query(
        `WITH bounds AS (
           SELECT fn_streak_today() AS today,
                  date_trunc('week', fn_streak_today()::timestamp)::date AS monday
         )
         SELECT to_char(b.monday + i, 'YYYY-MM-DD') AS date,
                b.monday + i = b.today AS is_today,
                CASE
                  WHEN f.day IS NOT NULL THEN 'fulfilled'
                  WHEN p.day IS NULL THEN 'rest'
                  WHEN p.day < b.today THEN 'missed'
                  ELSE 'pending'
                END AS status
           FROM bounds b
           CROSS JOIN generate_series(0, 6) AS i
           LEFT JOIN v_user_fulfilled_days f ON f.user_id = $1 AND f.day = b.monday + i
           LEFT JOIN v_user_planned_days p ON p.user_id = $1 AND p.day = b.monday + i
          ORDER BY i`,
        [userId],
      ),
      this.dataSource.query(
        `SELECT c.code, c.title, c.threshold
           FROM "ACHIEVEMENT" c
          WHERE c.threshold IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM "USER_ACHIEVEMENT" ua
                             WHERE ua.user_id = $1 AND ua.code = c.code)
          ORDER BY c.threshold`,
        [userId],
      ),
      this.dataSource.query(
        `SELECT ${EARNED_COLUMNS}
           FROM "USER_ACHIEVEMENT" ua
           JOIN "ACHIEVEMENT" c ON c.code = ua.code
          WHERE ua.user_id = $1
            AND (ua.earned_on >= date_trunc('week', fn_streak_today()::timestamp)::date
                 -- "Semana completa" se gana al terminar la semana: se muestra en la siguiente.
                 OR (ua.code = 'perfect_week'
                     AND ua.period_start = date_trunc('week', fn_streak_today()::timestamp)::date - 7))
          ORDER BY c.sort_order, ua.user_achievement_id`,
        [userId],
      ),
    ]);

    const next = milestones.find((m: any) => Number(m.threshold) > streak.current);

    return {
      current: streak.current,
      best: streak.best,
      today_status: streak.today,
      next_milestone: next
        ? {
            code: next.code,
            title: next.title,
            threshold: Number(next.threshold),
            days_left: Number(next.threshold) - streak.current,
          }
        : null,
      week,
      week_achievements: weekAchievements,
    };
  }

  /**
   * HU-63: día para el que hay que programar el aviso de racha en riesgo. Es el
   * primer día programado desde hoy que sigue sin cumplir, siempre que haya una
   * racha de 2 o más y que siga viva al llegar ese día. Solo lee: no otorga nada.
   */
  async getReminder(userId: number): Promise<StreakReminder> {
    const [row] = await this.dataSource.query(
      `SELECT s.current_streak,
              CASE WHEN s.current_streak >= 2 AND next_day.day - s.last_fulfilled_day <= 8
                   THEN to_char(next_day.day, 'YYYY-MM-DD') END AS risk_day
         FROM v_user_streak s
         LEFT JOIN LATERAL (
           SELECT MIN(p.day) AS day
             FROM v_user_planned_days p
            WHERE p.user_id = s.user_id
              AND p.day >= fn_streak_today()
              AND NOT EXISTS (SELECT 1 FROM v_user_fulfilled_days f
                               WHERE f.user_id = p.user_id AND f.day = p.day)
         ) next_day ON TRUE
        WHERE s.user_id = $1`,
      [userId],
    );
    return {
      current: Number(row?.current_streak ?? 0),
      risk_day: row?.risk_day ?? null,
    };
  }

  /**
   * Indica si la actividad recién completada fue la que activó la racha de hoy, para
   * festejarlo en la pantalla de éxito. Es verdadero solo para lo primero que se hizo
   * hoy (una segunda actividad no cuenta) y solo durante unos minutos, para que no
   * vuelva a aparecer al abrir esa pantalla más tarde. Solo lee.
   */
  async getActivation(userId: number, activityId: number): Promise<StreakActivation> {
    const [row] = await this.dataSource.query(
      `WITH events AS (
         SELECT h.activity_id, h.changed_at AS at
           FROM "ACTIVITY_STATUS_HISTORY" h
           JOIN "ACTIVITY" a ON a.activity_id = h.activity_id AND a.status = 'completed'
           JOIN "STAGE" s ON s.stage_id = a.stage_id
           JOIN "GOAL" g ON g.goal_id = s.goal_id
          WHERE g.user_id = $1 AND h.new_status = 'completed'
            AND fn_streak_day(h.changed_at) = fn_streak_today()
            -- volver a marcar algo que ya estaba hecho antes de hoy no activa la racha
            AND (SELECT f.previous_status FROM "ACTIVITY_STATUS_HISTORY" f
                  WHERE f.activity_id = h.activity_id
                    AND fn_streak_day(f.changed_at) = fn_streak_today()
                  ORDER BY f.changed_at, f.activity_status_history_id LIMIT 1) <> 'completed'
         UNION ALL
         SELECT w.activity_id, w.created_at
           FROM "WORK_SESSION" w
           JOIN "ACTIVITY" a ON a.activity_id = w.activity_id
           JOIN "STAGE" s ON s.stage_id = a.stage_id
           JOIN "GOAL" g ON g.goal_id = s.goal_id
          WHERE g.user_id = $1
            AND w.session_date = fn_streak_today()
            AND fn_streak_day(w.created_at) = fn_streak_today()
       ), first_today AS (
         SELECT activity_id, at FROM events ORDER BY at LIMIT 1
       )
       SELECT s.current_streak,
              COALESCE(
                s.today_status = 'done'
                AND f.activity_id = $2
                AND f.at > LOCALTIMESTAMP - INTERVAL '10 minutes'
                AND EXISTS (SELECT 1 FROM "ACTIVITY" a
                             WHERE a.activity_id = $2 AND a.status = 'completed'),
                FALSE) AS activated
         FROM v_user_streak s
         LEFT JOIN first_today f ON TRUE
        WHERE s.user_id = $1`,
      [userId, activityId],
    );
    return {
      activated: Boolean(row?.activated),
      current: Number(row?.current_streak ?? 0),
    };
  }

  async getAchievements(userId: number): Promise<AchievementList> {
    await this.award(userId);

    const [catalog, earned, streak, [progress]] = await Promise.all([
      this.dataSource.query(
        `SELECT code, title, description, category, icon, threshold, repeatable
           FROM "ACHIEVEMENT" ORDER BY sort_order, code`,
      ),
      this.dataSource.query(
        `SELECT ua.user_achievement_id AS id, ua.code,
                to_char(ua.earned_on, 'YYYY-MM-DD') AS earned_on, ${EARNED_CONTEXT}
           FROM "USER_ACHIEVEMENT" ua
          WHERE ua.user_id = $1
          ORDER BY ua.earned_on DESC, ua.user_achievement_id DESC`,
        [userId],
      ),
      this.currentStreak(userId),
      this.dataSource.query(
        `WITH stages AS (
           SELECT s.stage_id,
                  g.title,
                  COUNT(*) AS total,
                  COUNT(*) FILTER (WHERE a.status = 'completed') AS done
             FROM "STAGE" s
             JOIN "GOAL" g ON g.goal_id = s.goal_id
             JOIN "ACTIVITY" a ON a.stage_id = s.stage_id AND a.deleted_at IS NULL
            WHERE g.user_id = $1 AND g.deleted_at IS NULL AND g.status = 'active'
            GROUP BY s.stage_id, g.title
         ), week AS (
           SELECT COUNT(*) AS total, COUNT(f.day) AS done
             FROM v_user_planned_days p
             LEFT JOIN v_user_fulfilled_days f ON f.user_id = p.user_id AND f.day = p.day
            WHERE p.user_id = $1
              AND p.day BETWEEN date_trunc('week', fn_streak_today()::timestamp)::date
                            AND date_trunc('week', fn_streak_today()::timestamp)::date + 6
         )
         SELECT
           (SELECT json_build_object('current', done, 'total', total, 'goal_title', title) FROM stages
             WHERE done < total ORDER BY done::numeric / total DESC, total LIMIT 1) AS stage_complete,
           -- El mismo porcentaje que muestra la tarjeta del objetivo en el inicio.
           (SELECT json_build_object('current', ROUND(o.progress_percentage)::int,
                                     'total', 100, 'goal_title', o.title)
              FROM v_goal_overview o
             WHERE o.user_id = $1 AND o.status = 'active' AND o.progress_percentage < 100
             ORDER BY o.progress_percentage DESC, o.goal_id LIMIT 1) AS goal_complete,
           (SELECT json_build_object('current', r.score, 'total', r.total_questions, 'goal_title', g.title)
              FROM v_assessment_attempt_result r
              JOIN "GOAL" g ON g.goal_id = r.goal_id
             WHERE r.user_id = $1 AND r.submitted_at IS NOT NULL AND r.total_questions > 0
               AND g.deleted_at IS NULL
             ORDER BY r.percentage DESC, r.submitted_at DESC LIMIT 1) AS first_perfect_eval,
           (SELECT json_build_object('current', done, 'total', total) FROM week
             WHERE total >= 2) AS perfect_week`,
        [userId],
      ),
    ]);

    const items: AchievementCatalogItem[] = catalog.map((c: any) => {
      const mine = earned
        .filter((e: any) => e.code === c.code)
        .map((e: any) => ({ id: e.id, earned_on: e.earned_on, context: e.context }));
      const threshold = c.threshold === null ? null : Number(c.threshold);
      let itemProgress: AchievementCatalogItem['progress'] = null;
      if (mine.length === 0 || c.repeatable) {
        itemProgress = threshold
          ? { current: Math.min(streak.current, threshold), total: threshold }
          : (progress?.[c.code] ?? null);
      }
      return { ...c, threshold, count: mine.length, earned: mine, progress: itemProgress };
    });

    return {
      summary: { earned: items.filter((i) => i.count > 0).length, total: items.length },
      items,
    };
  }

  async getUnseen(userId: number): Promise<EarnedAchievement[]> {
    await this.award(userId);
    return this.dataSource.query(
      `SELECT ${EARNED_COLUMNS}
         FROM "USER_ACHIEVEMENT" ua
         JOIN "ACHIEVEMENT" c ON c.code = ua.code
        WHERE ua.user_id = $1 AND ua.seen_at IS NULL
        ORDER BY c.sort_order, ua.user_achievement_id`,
      [userId],
    );
  }

  async markSeen(userId: number, ids: number[]): Promise<{ updated: number }> {
    const rows = await this.dataSource.query(
      `WITH updated AS (
         UPDATE "USER_ACHIEVEMENT"
            SET seen_at = CURRENT_TIMESTAMP
          WHERE user_id = $1 AND user_achievement_id = ANY($2::int[]) AND seen_at IS NULL
          RETURNING 1)
       SELECT COUNT(*)::int AS updated FROM updated`,
      [userId, ids],
    );
    return { updated: Number(rows[0]?.updated ?? 0) };
  }
}
