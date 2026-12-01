// Cálculo de los avisos a programar (sin dependencias nativas).
import type { CalendarActivityItem } from '@/services/api/calendar';
import type { UserPreferences } from '@/services/api/users';

/** Días hacia adelante para los que se programan recordatorios. */
export const REMINDER_DAYS_AHEAD = 14;
/** iOS limita las notificaciones pendientes: se programan solo las más próximas. */
const MAX_ACTIVITY_REMINDERS = 50;

export interface ActivityReminder {
  identifier: string;
  date: Date;
  title: string;
  body: string;
  activity: CalendarActivityItem;
}

/** Fecha "YYYY-MM-DD" y hora "HH:MM[:SS]" en la hora local del celular. */
function toLocalDate(day: string, time: string): Date | null {
  const [year, month, date] = day.slice(0, 10).split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  const result = new Date(year, month - 1, date, hours, minutes);
  return Number.isNaN(result.getTime()) ? null : result;
}

export function planActivityReminders(
  preferences: UserPreferences,
  activities: CalendarActivityItem[],
  now: Date = new Date(),
): ActivityReminder[] {
  if (preferences.reminders_enabled === false) return [];
  const minutesBefore = preferences.reminder_minutes_before ?? 30;

  return activities
    .flatMap((activity) => {
      const isOpen = activity.status === 'pending' || activity.status === 'in_progress';
      if (!isOpen || activity.goal_status === 'paused' || !activity.start_time) return [];

      const start = toLocalDate(activity.scheduled_date, activity.start_time);
      if (!start) return [];
      const date = new Date(start.getTime() - minutesBefore * 60_000);
      // Un aviso cuya hora ya pasó no se programa.
      if (date.getTime() <= now.getTime()) return [];

      return [
        {
          identifier: `activity-${activity.activity_id}`,
          date,
          title: `Tu sesión empieza en ${minutesBefore} min`,
          body: `${activity.title} · ${activity.start_time.slice(0, 5)} · ${activity.goal_title}`,
          activity,
        },
      ];
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, MAX_ACTIVITY_REMINDERS);
}
