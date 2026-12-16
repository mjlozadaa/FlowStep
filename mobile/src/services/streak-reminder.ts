// Aviso de "racha en riesgo" (HU-63). Lo llama syncReminders, que ya se encarga del
// permiso, del canal de Android y de cuándo sincronizar.
import * as Notifications from 'expo-notifications';

import { getStreakReminder, type StreakReminderInfo } from '@/services/api/achievements';

export const STREAK_REMINDER_ID = 'streak-at-risk';

/** Hora local a la que se avisa. */
const REMINDER_HOUR = 20;
/** Android puede entregar un aviso con retraso: durante este margen no se cancela. */
const DELIVERY_GRACE_MS = 60 * 60 * 1000;

interface StreakReminder {
  date: Date;
  title: string;
  body: string;
}

export function planStreakReminder(info: StreakReminderInfo): StreakReminder | null {
  if (!info.risk_day || info.current < 2) return null;
  const [year, month, day] = info.risk_day.split('-').map(Number);
  const date = new Date(year, month - 1, day, REMINDER_HOUR, 0);
  if (Number.isNaN(date.getTime())) return null;
  return {
    date,
    title: `Tu racha de ${info.current} días está en riesgo`,
    body: 'Completa una actividad antes de medianoche para no perderla.',
  };
}

/**
 * Deja programado, como máximo, un aviso: a las 20:00 del próximo día en que la
 * racha se perdería. Si ese día ya se cumplió, el aviso pasa al siguiente.
 */
export async function syncStreakReminder(
  token: string,
  enabled: boolean,
  channelId: string | undefined,
  pending: Notifications.NotificationRequest[],
): Promise<void> {
  const existing = pending.find((request) => request.identifier === STREAK_REMINDER_ID);
  const cancel = () => Notifications.cancelScheduledNotificationAsync(STREAK_REMINDER_ID);

  if (!enabled) {
    if (existing) await cancel();
    return;
  }

  // Si la consulta falla (sin red o backend antiguo), lo ya programado queda como está.
  const plan = planStreakReminder(await getStreakReminder(token));
  if (!plan) {
    if (existing) await cancel();
    return;
  }

  const fireAt = plan.date.toISOString();
  const isSame = existing?.content.data?.fireAt === fireAt;
  const late = Date.now() - plan.date.getTime();

  if (late >= 0) {
    // Ya pasaron las 20:00. Solo se conserva el mismo aviso si aún podría entregarse.
    if (existing && !(isSame && late < DELIVERY_GRACE_MS)) await cancel();
    return;
  }

  if (isSame && existing?.content.title === plan.title) return;
  if (existing) await cancel();
  await Notifications.scheduleNotificationAsync({
    identifier: STREAK_REMINDER_ID,
    content: {
      title: plan.title,
      body: plan.body,
      data: { screen: 'achievements', fireAt },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: plan.date,
      ...(channelId ? { channelId } : {}),
    },
  });
}
