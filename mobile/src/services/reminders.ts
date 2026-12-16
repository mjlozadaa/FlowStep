// Avisos programados en el propio celular (HU-49). La versión web está en reminders.web.ts.
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { getCalendarData } from '@/services/api/calendar';
import { getUserPreferences } from '@/services/api/users';
import { planActivityReminders, REMINDER_DAYS_AHEAD } from '@/services/reminder-plan';
import { STREAK_REMINDER_ID, syncStreakReminder } from '@/services/streak-reminder';

const CHANNEL_ID = 'reminders';
const SUMMARY_ID = 'weekly-summary';
/** Android puede entregar un aviso con retraso: durante este margen no se cancela. */
const DELIVERY_GRACE_MS = 60 * 60 * 1000;
/** Espera máxima por paso: sin límite, un paso colgado bloquearía todas las sincronizaciones. */
const STEP_TIMEOUT_MS = 60 * 1000;

/** Ejecuta un paso e indica en el error cuál falló o no respondió. */
function step<T>(name: string, task: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${name}: sin respuesta`)), STEP_TIMEOUT_MS);
    task.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(new Error(`${name}: ${error instanceof Error ? error.message : String(error)}`));
      },
    );
  });
}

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

/**
 * Canal propio de Android. Si el celular rechaza crearlo, se devuelve undefined y
 * los avisos usan el canal predeterminado de la librería.
 */
async function createChannel(): Promise<string | undefined> {
  if (Platform.OS !== 'android') return undefined;
  try {
    // El canal debe existir antes de pedir el permiso.
    await step(
      'Crear el canal',
      Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Recordatorios',
        importance: AndroidImportance.HIGH,
      }),
    );
    return CHANNEL_ID;
  } catch (error) {
    // console.log y no warn: el respaldo funciona y no debe mostrar un aviso sobre la app.
    console.log('Se usará el canal de notificaciones predeterminado:', error);
    return undefined;
  }
}

async function ensurePermission(): Promise<boolean> {
  let permission = await step('Consultar el permiso', Notifications.getPermissionsAsync());
  if (!permission.granted && permission.canAskAgain) {
    permission = await step('Pedir el permiso', Notifications.requestPermissionsAsync());
  }
  return permission.granted;
}

const toDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Vuelve a programar todos los avisos según las preferencias y la agenda actual. */
export function syncReminders(token: string): Promise<ReminderStatus> {
  return enqueue(async () => {
    const preferences = await step('Consultar preferencias', getUserPreferences(token));
    const wantsActivities = preferences.reminders_enabled !== false;
    const wantsSummary = preferences.periodic_summary_enabled !== false;

    if (!wantsActivities && !wantsSummary) {
      await step('Cancelar avisos', Notifications.cancelAllScheduledNotificationsAsync());
      return { state: 'scheduled', activityReminders: 0, weeklySummary: false };
    }
    const channelId = await createChannel();
    if (!(await ensurePermission())) return { state: 'denied' };

    // La agenda se consulta antes de cancelar: si falla la red, quedan los avisos anteriores.
    let reminders: ReturnType<typeof planActivityReminders> = [];
    if (wantsActivities) {
      const today = new Date();
      const lastDay = new Date(today);
      lastDay.setDate(today.getDate() + REMINDER_DAYS_AHEAD);
      const calendar = await step(
        'Consultar la agenda',
        getCalendarData(token, { startDate: toDay(today), endDate: toDay(lastDay) }),
      );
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
    const pending = await step(
      'Leer avisos programados',
      Notifications.getAllScheduledNotificationsAsync(),
    );
    const upcomingIds = new Set(upcoming.map((reminder) => reminder.identifier));
    for (const { identifier, content } of pending) {
      if (identifier === STREAK_REMINDER_ID) continue; // lo maneja syncStreakReminder
      const isUpcoming = upcomingIds.has(identifier);
      const isDelayed = delayed.has(identifier) && content.data?.fireAt === delayed.get(identifier);
      const isSummary = identifier === SUMMARY_ID && wantsSummary;
      if (!isUpcoming && !isDelayed && !isSummary) {
        await step(
          'Cancelar un aviso',
          Notifications.cancelScheduledNotificationAsync(identifier),
        );
      }
    }

    for (const { identifier, date, title, body, activity } of upcoming) {
      await step('Programar un recordatorio', Notifications.scheduleNotificationAsync({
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
          ...(channelId ? { channelId } : {}),
        },
      }));
    }

    // Si ya está programado se deja como está: reprogramarlo podría saltar la entrega de hoy.
    if (wantsSummary && !pending.some((request) => request.identifier === SUMMARY_ID)) {
      await step('Programar el resumen semanal', Notifications.scheduleNotificationAsync({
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
          ...(channelId ? { channelId } : {}),
        },
      }));
    }

    // HU-63. Si falla, no afecta a los recordatorios de arriba.
    await step(
      'Programar el aviso de racha',
      syncStreakReminder(token, wantsActivities, channelId, pending),
    ).catch((error: unknown) => console.log('Aviso de racha:', error));

    return { state: 'scheduled', activityReminders: upcoming.length, weeklySummary: wantsSummary };
  });
}

/** Elimina los avisos pendientes (al cerrar sesión). */
export function cancelReminders(): Promise<void> {
  return enqueue(() => Notifications.cancelAllScheduledNotificationsAsync());
}
