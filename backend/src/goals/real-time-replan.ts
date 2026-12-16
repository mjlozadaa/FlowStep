/**
 * Replanificación con tiempo real: a partir de los minutos registrados en
 * WORK_SESSION se calcula cuánto falta de verdad para terminar un objetivo.
 */

/** Minutos registrados en una actividad del objetivo. */
export interface LoggedActivityRow {
  activity_id: number | string;
  status: string;
  estimated_minutes: number | string | null;
  minutes: number | string;
}

export interface RealTimeStats {
  /** Tiempo real / tiempo estimado. 1 mientras no haya suficientes actividades medidas. */
  factor: number;
  /** true si `factor` sale de actividades completadas con tiempo registrado. */
  measured: boolean;
  /** Minutos que faltan por actividad pendiente. Las que no tienen estimación no aparecen. */
  remainingByActivity: Map<number, number>;
  remainingMinutes: number;
  /** Minutos ya registrados en actividades que siguen pendientes. */
  loggedOnPending: number;
}

interface PendingActivity {
  activity_id: number;
  estimated_minutes?: number | null;
}

interface TimeSlot {
  scheduled_date: string;
  start_time?: string;
  end_time?: string;
}

/** Con una sola actividad medida, un caso atípico deformaría todo el plan. */
export const MIN_MEASURED_ACTIVITIES = 2;
const MIN_FACTOR = 0.5;
const MAX_FACTOR = 3;
/** Una actividad abierta siempre conserva algo de tiempo, aunque ya supere su estimación. */
const MIN_REMAINING_MINUTES = 15;
const MAX_SLOTS_PER_ACTIVITY = 14;
const DEFAULT_START = '18:00';
const DEFAULT_END = '19:00';

/** Devuelve null si no hay ningún dato real que aporte a la replanificación. */
export function computeRealTimeStats(
  rows: LoggedActivityRow[],
  pending: PendingActivity[],
): RealTimeStats | null {
  const logged = new Map<number, number>();
  let measuredCount = 0;
  let measuredReal = 0;
  let measuredEstimated = 0;

  for (const row of rows) {
    const minutes = Number(row.minutes) || 0;
    const estimated = Number(row.estimated_minutes) || 0;
    if (minutes <= 0) continue;
    logged.set(Number(row.activity_id), minutes);
    if (row.status === 'completed' && estimated > 0) {
      measuredCount += 1;
      measuredReal += minutes;
      measuredEstimated += estimated;
    }
  }

  const measured = measuredCount >= MIN_MEASURED_ACTIVITIES;
  const loggedOnPending = pending.reduce((sum, a) => sum + (logged.get(a.activity_id) ?? 0), 0);
  if (!measured && loggedOnPending === 0) return null;

  const factor = measured
    ? Math.min(MAX_FACTOR, Math.max(MIN_FACTOR, measuredReal / measuredEstimated))
    : 1;

  const remainingByActivity = new Map<number, number>();
  for (const activity of pending) {
    const estimated = Number(activity.estimated_minutes) || 0;
    if (estimated <= 0) continue;
    const remaining = Math.round(estimated * factor) - (logged.get(activity.activity_id) ?? 0);
    remainingByActivity.set(activity.activity_id, Math.max(MIN_REMAINING_MINUTES, remaining));
  }

  return {
    factor,
    measured,
    remainingByActivity,
    remainingMinutes: [...remainingByActivity.values()].reduce((sum, m) => sum + m, 0),
    loggedOnPending,
  };
}

function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function toTime(totalMinutes: number): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(Math.floor(totalMinutes / 60))}:${pad(totalMinutes % 60)}`;
}

/** Cuántas franjas hay que pedir para poder repartir todas las actividades. */
export function slotsNeeded(activityCount: number): number {
  return activityCount * MAX_SLOTS_PER_ACTIVITY;
}

/**
 * Reparte las actividades en las franjas libres según lo que les falta de verdad:
 * una actividad que no cabe en una franja ocupa también las siguientes, y la que
 * viene después empieza recién cuando esa termina.
 */
export function scheduleByRemainingTime(
  pending: PendingActivity[],
  slots: TimeSlot[],
  remainingByActivity: Map<number, number>,
) {
  let index = 0;
  return pending.map((activity) => {
    const first = slots[index];
    const need = remainingByActivity.get(activity.activity_id);
    let capacity = 0;
    let used = 0;
    do {
      const slot = slots[index];
      capacity += toMinutes(slot?.end_time ?? DEFAULT_END) - toMinutes(slot?.start_time ?? DEFAULT_START);
      index += 1;
      used += 1;
    } while (need !== undefined && capacity < need && used < MAX_SLOTS_PER_ACTIVITY && index < slots.length);

    const start = first?.start_time ?? DEFAULT_START;
    const slotEnd = first?.end_time ?? DEFAULT_END;
    const fitsInFirst = used === 1 && need !== undefined && need < capacity;
    return {
      action: 'reschedule' as const,
      activity_id: activity.activity_id,
      new_scheduled_date: first?.scheduled_date,
      new_start_time: start,
      new_end_time: fitsInFirst ? toTime(toMinutes(start) + need) : slotEnd,
    };
  });
}

export function weeklyMinutes(slots: { start_time: string; end_time: string }[]): number {
  return slots.reduce((sum, slot) => sum + Math.max(0, toMinutes(slot.end_time) - toMinutes(slot.start_time)), 0);
}

/**
 * Días que hay que mover la fecha límite para que lo pendiente quepa en la
 * disponibilidad semanal. `daysUntilDue` es 0 si la fecha ya venció o no existe.
 * Devuelve null si no se puede calcular (sin disponibilidad o sin minutos pendientes).
 */
export function extensionDays(
  remainingMinutes: number,
  weeklyAvailableMinutes: number,
  daysUntilDue: number,
): number | null {
  if (weeklyAvailableMinutes <= 0 || remainingMinutes <= 0) return null;
  const daysNeeded = Math.ceil((remainingMinutes / weeklyAvailableMinutes) * 7);
  return Math.min(180, Math.max(7, daysNeeded - daysUntilDue));
}

function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours > 0 && rest > 0) return `${hours} h ${rest} min`;
  if (hours > 0) return `${hours} h`;
  return `${rest} min`;
}

export function describeRealTime(stats: RealTimeStats): string {
  const left = stats.remainingMinutes > 0 ? ` Te quedan unas ${formatMinutes(stats.remainingMinutes)} de trabajo.` : '';
  if (!stats.measured) {
    return `Ya registraste ${formatMinutes(stats.loggedOnPending)} en actividades pendientes.${left}`;
  }
  const times = stats.factor.toFixed(1).replace('.', ',');
  if (stats.factor > 1.05) return `Según tu tiempo registrado, tardas ${times} veces lo estimado.${left}`;
  if (stats.factor < 0.95) return `Según tu tiempo registrado, vas más rápido de lo estimado (${times} veces).${left}`;
  return `Según tu tiempo registrado, vas en línea con lo estimado.${left}`;
}
