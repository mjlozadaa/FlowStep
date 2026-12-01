// Avisos programados en el propio celular (HU-49). La versión web está en reminders.web.ts.
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { getCalendarData } from '@/services/api/calendar';
import { getUserPreferences } from '@/services/api/users';
import { planActivityReminders, REMINDER_DAYS_AHEAD } from '@/services/reminder-plan';

const CHANNEL_ID = 'reminders';
const SUMMARY_ID = 'weekly-summary';
/** Android puede entregar un aviso con retraso: durante este margen no se cancela. */
const DELIVERY_GRACE_MS = 60 * 60 * 1000;

export type ReminderStatus =
  | { state: 'scheduled'; activityReminders: number; weeklySummary: boolean }
  | { state: 'denied' }
  | { state: 'unsupported' };

// Sin este manejador, un aviso no se muestra mientras la app está abierta.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Las operaciones van en fila para que dos sincronizaciones no se pisen.
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task, task);
  queue = result.catch(() => {});
  return result;
}

async function ensurePermission(): Promise<boolean> {
  // En Android el canal debe existir antes de pedir el permiso.
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Recordatorios',
      importance: AndroidImportance.HIGH,
    });
  }
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) {
    permission = await Notifications.requestPermissionsAsync();
  }
  return permission.granted;
}

const toDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Vuelve a programar todos los avisos según las preferencias y la agenda actual. */
export function syncReminders(token: string): Promise<ReminderStatus> {
  return enqueue(async () => {
    const preferences = await getUserPreferences(token);
    const wantsActivities = preferences.reminders_enabled !== false;
    const wantsSummary = preferences.periodic_summary_enabled !== false;

    if (!wantsActivities && !wantsSummary) {
      await Notifications.cancelAllScheduledNotificationsAsync();
      return { state: 'scheduled', activityReminders: 0, weeklySummary: false };
    }
    if (!(await ensurePermission())) return { state: 'denied' };

    // La agenda se consulta antes de cancelar: si falla la red, quedan los avisos anteriores.
    let reminders: ReturnType<typeof planActivityReminders> = [];
    if (wantsActivities) {
      const today = new Date();
      const lastDay = new Date(today);
      lastDay.setDate(today.getDate() + REMINDER_DAYS_AHEAD);
      const calendar = await getCalendarData(token, {
        startDate: toDay(today),
        endDate: toDay(lastDay),
      });
      const earliest = new Date(Date.now() - DELIVERY_GRACE_MS);
      reminders = planActivityReminders(preferences, calendar.activities, earliest);
    }

    const now = Date.now();
    const upcoming = reminders.filter((reminder) => reminder.date.getTime() > now);
    // Avisos cuya hora ya pasó: si siguen pendientes en el celular, aún no se entregaron.
    const delayed = new Map(
      reminders
        .filter((reminder) => reminder.date.getTime() <= now)
        .map((reminder) => [reminder.identifier, reminder.date.toISOString()]),
    );

    // Se cancela solo lo que sobra, para no perder un aviso atrasado.
    const pending = await Notifications.getAllScheduledNotificationsAsync();
    const upcomingIds = new Set(upcoming.map((reminder) => reminder.identifier));
    for (const { identifier, content } of pending) {
      const isUpcoming = upcomingIds.has(identifier);
      const isDelayed = delayed.has(identifier) && content.data?.fireAt === delayed.get(identifier);
      const isSummary = identifier === SUMMARY_ID && wantsSummary;
      if (!isUpcoming && !isDelayed && !isSummary) {
        await Notifications.cancelScheduledNotificationAsync(identifier);
      }
    }

    for (const { identifier, date, title, body, activity } of upcoming) {
      await Notifications.scheduleNotificationAsync({
        identifier,
        content: {
          title,
          body,
          data: {
            screen: 'activity',
            fireAt: date.toISOString(),
            activityId: String(activity.activity_id),
            stageId: activity.stage_id ? String(activity.stage_id) : '',
            goalId: String(activity.goal_id),
            goalTitle: activity.goal_title,
            title: activity.title,
            duration: activity.estimated_minutes ? String(activity.estimated_minutes) : '',
          },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date,
          channelId: CHANNEL_ID,
        },
      });
    }

    // Si ya está programado se deja como está: reprogramarlo podría saltar la entrega de hoy.
    if (wantsSummary && !pending.some((request) => request.identifier === SUMMARY_ID)) {
      await Notifications.scheduleNotificationAsync({
        identifier: SUMMARY_ID,
        content: {
          title: 'Tu resumen semanal está listo',
          body: 'Revisa lo que avanzaste esta semana y lo que viene.',
          data: { screen: 'weekly-summary' },
        },
        // Domingos a las 18:00 (1 = domingo).
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: 1,
          hour: 18,
          minute: 0,
          channelId: CHANNEL_ID,
        },
      });
    }

    return { state: 'scheduled', activityReminders: upcoming.length, weeklySummary: wantsSummary };
  });
}

/** Elimina los avisos pendientes (al cerrar sesión). */
export function cancelReminders(): Promise<void> {
  return enqueue(() => Notifications.cancelAllScheduledNotificationsAsync());
}
