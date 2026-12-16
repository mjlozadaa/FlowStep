import * as Notifications from 'expo-notifications';
import { router, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { onDataChange } from '@/services/api/client';
import { syncReminders } from '@/services/reminders';

/** Espera tras un cambio de pantalla antes de sincronizar, para no repetir consultas. */
const SYNC_DELAY_MS = 2000;
/** Tras guardar un cambio se sincroniza pronto, antes de que el usuario salga de la app. */
const CHANGE_DELAY_MS = 500;

/** Mantiene los avisos al día y abre la pantalla correspondiente al tocar uno. */
export function useReminders(token: string | null) {
  // Los avisos se revisan al navegar, al volver a la app y al guardar un cambio.
  const pathname = usePathname();

  useEffect(() => {
    if (!token) return;
    const sync = () => {
      syncReminders(token).catch((error: unknown) => {
        console.warn('No se pudieron programar los recordatorios:', error);
      });
    };
    let timer = setTimeout(sync, SYNC_DELAY_MS);
    // Cambios sin navegación, como reprogramar o eliminar una actividad.
    const unsubscribe = onDataChange(() => {
      clearTimeout(timer);
      timer = setTimeout(sync, CHANGE_DELAY_MS);
    });
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
      subscription.remove();
    };
  }, [token, pathname]);

  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    if (!token || !response) return;
    const data = response.notification.request.content.data;
    Notifications.clearLastNotificationResponse();

    if (data?.screen === 'weekly-summary') {
      router.push('/weekly-summary' as any);
    } else if (data?.screen === 'achievements') {
      router.push('/achievements' as any);
    } else if (data?.screen === 'activity') {
      router.push({
        pathname: '/activity-detail',
        params: {
          activityId: String(data.activityId),
          stageId: String(data.stageId ?? ''),
          goalId: String(data.goalId),
          title: String(data.title),
          duration: String(data.duration || '45'),
          stageTitle: String(data.goalTitle),
          description: `Actividad de tu objetivo "${String(data.goalTitle)}".`,
        },
      } as any);
    }
  }, [response, token]);
}
