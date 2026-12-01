// En el navegador no se programan avisos: solo funcionan en la app del celular.
export type ReminderStatus =
  | { state: 'scheduled'; activityReminders: number; weeklySummary: boolean }
  | { state: 'denied' }
  | { state: 'unsupported' };

export function syncReminders(_token: string): Promise<ReminderStatus> {
  return Promise.resolve({ state: 'unsupported' });
}

export function cancelReminders(): Promise<void> {
  return Promise.resolve();
}
