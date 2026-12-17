import {
  computeRealTimeStats,
  describeRealTime,
  extensionDays,
  scheduleByRemainingTime,
  weeklyMinutes,
  type LoggedActivityRow,
} from './real-time-replan';

const done = (id: number, estimated: number, minutes: number): LoggedActivityRow => ({
  activity_id: id,
  status: 'completed',
  estimated_minutes: estimated,
  minutes,
});
const open = (id: number, estimated: number, minutes: number): LoggedActivityRow => ({
  activity_id: id,
  status: 'in_progress',
  estimated_minutes: estimated,
  minutes,
});

describe('computeRealTimeStats', () => {
  const pending = [{ activity_id: 10, estimated_minutes: 60 }];

  it('devuelve null sin tiempo registrado', () => {
    expect(computeRealTimeStats([], pending)).toBeNull();
  });

  it('no saca una proporción de una sola actividad completada', () => {
    expect(computeRealTimeStats([done(1, 60, 180)], pending)).toBeNull();
  });

  it('aplica la proporción real / estimado a lo pendiente', () => {
    const stats = computeRealTimeStats([done(1, 60, 90), done(2, 40, 60)], pending);
    expect(stats?.factor).toBe(1.5);
    expect(stats?.remainingByActivity.get(10)).toBe(90);
  });

  it('pondera por minutos, no promedia proporciones', () => {
    const stats = computeRealTimeStats([done(1, 10, 20), done(2, 190, 190)], pending);
    expect(stats?.factor).toBeCloseTo(1.05);
  });

  it('acota proporciones extremas', () => {
    expect(computeRealTimeStats([done(1, 10, 500), done(2, 10, 500)], pending)?.factor).toBe(3);
    expect(computeRealTimeStats([done(1, 500, 5), done(2, 500, 5)], pending)?.factor).toBe(0.5);
  });

  it('resta lo ya trabajado en una actividad abierta', () => {
    const stats = computeRealTimeStats([open(10, 60, 40)], pending);
    expect(stats).toMatchObject({ factor: 1, measured: false, loggedOnPending: 40, remainingMinutes: 20 });
  });

  it('deja un mínimo aunque ya se haya pasado de la estimación', () => {
    const stats = computeRealTimeStats([open(10, 60, 200)], pending);
    expect(stats?.remainingByActivity.get(10)).toBe(15);
  });

  it('acepta los números como texto, como los devuelve pg', () => {
    const rows = [{ activity_id: '10', status: 'pending', estimated_minutes: '60', minutes: '25' }];
    expect(computeRealTimeStats(rows, pending)?.remainingMinutes).toBe(35);
  });

  it('no inventa tiempo para actividades sin estimación', () => {
    const withUnknown = [...pending, { activity_id: 11, estimated_minutes: null }];
    const stats = computeRealTimeStats([open(10, 60, 30)], withUnknown);
    expect(stats?.remainingByActivity.has(11)).toBe(false);
  });
});

describe('scheduleByRemainingTime', () => {
  const slot = (day: number) => ({
    scheduled_date: `2026-12-${day}`,
    start_time: '18:00:00',
    end_time: '19:00:00',
  });
  const slots = [slot(14), slot(15), slot(16), slot(17), slot(18)];
  const pending = [{ activity_id: 1 }, { activity_id: 2 }, { activity_id: 3 }];

  it('acorta la franja cuando a la actividad le falta menos', () => {
    const [item] = scheduleByRemainingTime(pending.slice(0, 1), slots, new Map([[1, 25]]));
    expect(item).toMatchObject({ new_scheduled_date: '2026-12-14', new_end_time: '18:25' });
  });

  it('una actividad larga ocupa varias franjas y empuja a la siguiente', () => {
    const items = scheduleByRemainingTime(pending, slots, new Map([[1, 150], [2, 60], [3, 30]]));
    expect(items.map((i) => i.new_scheduled_date)).toEqual(['2026-12-14', '2026-12-17', '2026-12-18']);
    expect(items[0].new_end_time).toBe('19:00:00');
  });

  it('una actividad sin estimación ocupa una franja', () => {
    const items = scheduleByRemainingTime(pending.slice(0, 2), slots, new Map());
    expect(items.map((i) => i.new_scheduled_date)).toEqual(['2026-12-14', '2026-12-15']);
  });

  it('sin disponibilidad usa franjas de 18:00 a 19:00', () => {
    const days = [{ scheduled_date: '2026-12-14' }, { scheduled_date: '2026-12-15' }, { scheduled_date: '2026-12-16' }];
    const items = scheduleByRemainingTime(pending.slice(0, 2), days, new Map([[1, 120], [2, 45]]));
    expect(items).toEqual([
      expect.objectContaining({ new_scheduled_date: '2026-12-14', new_start_time: '18:00', new_end_time: '19:00' }),
      expect.objectContaining({ new_scheduled_date: '2026-12-16', new_start_time: '18:00', new_end_time: '18:45' }),
    ]);
  });
});

describe('extensionDays', () => {
  it('calcula los días según la disponibilidad semanal', () => {
    expect(extensionDays(600, 120, 0)).toBe(35);
  });

  it('descuenta los días que todavía quedan hasta la fecha límite', () => {
    expect(extensionDays(600, 120, 10)).toBe(25);
  });

  it('propone al menos una semana y como máximo 180 días', () => {
    expect(extensionDays(30, 600, 0)).toBe(7);
    expect(extensionDays(100_000, 30, 0)).toBe(180);
  });

  it('no calcula nada sin disponibilidad', () => {
    expect(extensionDays(600, 0, 0)).toBeNull();
  });

  it('no calcula nada sin minutos pendientes estimados', () => {
    expect(extensionDays(0, 120, 0)).toBeNull();
  });

  it('suma la disponibilidad semanal', () => {
    expect(weeklyMinutes([
      { start_time: '18:00', end_time: '19:30' },
      { start_time: '08:00:00', end_time: '09:00:00' },
    ])).toBe(150);
  });
});

describe('describeRealTime', () => {
  const base = { remainingByActivity: new Map(), remainingMinutes: 380, loggedOnPending: 0 };

  it.each([
    [1.5, 'tardas 1,5 veces lo estimado'],
    [0.7, 'vas más rápido de lo estimado'],
    [1, 'vas en línea con lo estimado'],
  ])('con factor %s', (factor, expected) => {
    const text = describeRealTime({ ...base, factor, measured: true });
    expect(text).toContain(expected);
    expect(text).toContain('6 h 20 min');
  });

  it('sin actividades medidas habla del tiempo ya registrado', () => {
    const text = describeRealTime({ ...base, factor: 1, measured: false, loggedOnPending: 40 });
    expect(text).toContain('Ya registraste 40 min');
  });
});
