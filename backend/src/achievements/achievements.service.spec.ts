import { jest } from '@jest/globals';
import { DataSource } from 'typeorm';
import { AchievementsService } from './achievements.service';

describe('AchievementsService', () => {
  const query = jest.fn<(sql: string, params?: unknown[]) => Promise<any>>();
  const service = new AchievementsService({ query } as unknown as DataSource);

  function respond(options: { current: number; milestones?: any[]; earned?: any[]; catalog?: any[]; progress?: any }) {
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('fn_award_achievements')) return [];
      if (sql.includes('FROM v_user_streak')) {
        return [{ current_streak: options.current, best_streak: 9, today_status: 'pending' }];
      }
      if (sql.includes('generate_series(0, 6)')) return [];
      if (sql.includes('c.threshold IS NOT NULL')) return options.milestones ?? [];
      if (sql.includes('WITH stages AS')) return [options.progress ?? {}];
      if (sql.includes('ORDER BY sort_order, code')) return options.catalog ?? [];
      return options.earned ?? [];
    });
  }

  beforeEach(() => query.mockReset());

  it('otorga las insignias pendientes antes de leer la racha', async () => {
    respond({ current: 6 });
    await service.getStreak(7);
    expect(query.mock.calls[0]).toEqual(['SELECT fn_award_achievements($1)', [7]]);
  });

  it('calcula los días que faltan para el siguiente hito no ganado', async () => {
    respond({
      current: 6,
      milestones: [
        { code: 'streak_14', title: 'Constancia 14', threshold: 14 },
        { code: 'streak_30', title: 'Constancia 30', threshold: 30 },
      ],
    });
    const result = await service.getStreak(7);
    expect(result.next_milestone).toEqual({
      code: 'streak_14',
      title: 'Constancia 14',
      threshold: 14,
      days_left: 8,
    });
  });

  it('no propone hito cuando ya se ganaron todos', async () => {
    respond({ current: 31, milestones: [] });
    expect((await service.getStreak(7)).next_milestone).toBeNull();
  });

  it('cuenta las insignias acumulables y oculta el avance de las de una sola vez ya ganadas', async () => {
    respond({
      current: 6,
      catalog: [
        { code: 'streak_3', threshold: 3, repeatable: false },
        { code: 'streak_14', threshold: 14, repeatable: false },
        { code: 'stage_complete', threshold: null, repeatable: true },
      ],
      earned: [
        { id: 1, code: 'streak_3', earned_on: '2026-12-01', context: {} },
        { id: 2, code: 'stage_complete', earned_on: '2026-12-02', context: {} },
        { id: 3, code: 'stage_complete', earned_on: '2026-12-09', context: {} },
      ],
      progress: { stage_complete: { current: 4, total: 6 } },
    });

    const result = await service.getAchievements(7);
    const byCode = Object.fromEntries(result.items.map((i) => [i.code, i]));

    expect(result.summary).toEqual({ earned: 2, total: 3 });
    expect(byCode.streak_3.progress).toBeNull();
    expect(byCode.streak_14.progress).toEqual({ current: 6, total: 14 });
    expect(byCode.stage_complete.count).toBe(2);
    expect(byCode.stage_complete.progress).toEqual({ current: 4, total: 6 });
  });

  it('marca como vistas solo las insignias del usuario autenticado', async () => {
    query.mockResolvedValue([{ updated: 2 }]);
    await expect(service.markSeen(7, [1, 2])).resolves.toEqual({ updated: 2 });
    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('WHERE user_id = $1');
    expect(params).toEqual([7, [1, 2]]);
  });
});
