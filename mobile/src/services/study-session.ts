import AsyncStorage from '@react-native-async-storage/async-storage';

export type StudyMode = 'free' | 'pomodoro';

/**
 * Sesión de estudio en curso. No se guardan ticks: el tiempo se calcula con marcas
 * de tiempo, así sigue siendo correcto si la app pasa a segundo plano o se cierra.
 */
export interface StudySession {
  activityId: number;
  activityTitle: string;
  mode: StudyMode;
  startedAt: number;
  /** Milisegundos acumulados en los tramos ya pausados. */
  accumulatedMs: number;
  /** Inicio del tramo actual, o null si está en pausa. */
  runningSince: number | null;
}

export const POMODORO_FOCUS_MS = 25 * 60_000;
export const POMODORO_BREAK_MS = 5 * 60_000;
const POMODORO_CYCLE_MS = POMODORO_FOCUS_MS + POMODORO_BREAK_MS;

/** A partir de aquí se pide confirmación: lo más probable es un cronómetro olvidado. */
export const LONG_SESSION_MINUTES = 240;

export function startSession(
  activityId: number,
  activityTitle: string,
  mode: StudyMode,
  now: number,
): StudySession {
  return { activityId, activityTitle, mode, startedAt: now, accumulatedMs: 0, runningSince: now };
}

export function elapsedMs(session: StudySession, now: number): number {
  const current = session.runningSince === null ? 0 : Math.max(0, now - session.runningSince);
  return session.accumulatedMs + current;
}

export function pauseSession(session: StudySession, now: number): StudySession {
  if (session.runningSince === null) return session;
  return { ...session, accumulatedMs: elapsedMs(session, now), runningSince: null };
}

export function resumeSession(session: StudySession, now: number): StudySession {
  if (session.runningSince !== null) return session;
  return { ...session, runningSince: now };
}

/** Tiempo que cuenta como estudio. En Pomodoro los descansos no suman. */
export function focusMs(session: StudySession, now: number): number {
  const elapsed = elapsedMs(session, now);
  if (session.mode === 'free') return elapsed;
  const fullCycles = Math.floor(elapsed / POMODORO_CYCLE_MS);
  return fullCycles * POMODORO_FOCUS_MS + Math.min(elapsed % POMODORO_CYCLE_MS, POMODORO_FOCUS_MS);
}

export function pomodoroPhase(session: StudySession, now: number) {
  const elapsed = elapsedMs(session, now);
  const inCycle = elapsed % POMODORO_CYCLE_MS;
  const isBreak = inCycle >= POMODORO_FOCUS_MS;
  return {
    isBreak,
    cycle: Math.floor(elapsed / POMODORO_CYCLE_MS) + 1,
    remainingMs: (isBreak ? POMODORO_CYCLE_MS : POMODORO_FOCUS_MS) - inCycle,
  };
}

/** Minutos a registrar. 0 significa que todavía no se llegó al minuto. */
export function minutesToLog(session: StudySession, now: number): number {
  const ms = focusMs(session, now);
  return ms < 60_000 ? 0 : Math.round(ms / 60_000);
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${minutes}:${seconds}` : `${minutes}:${seconds}`;
}

/** Fecha local (YYYY-MM-DD) del día en que empezó la sesión. */
export function sessionDate(session: StudySession): string {
  const date = new Date(session.startedAt);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Una clave por usuario, para que otra cuenta en el mismo celular no vea la sesión.
const storageKey = (userId: number) => `flowstep_study_session:${userId}`;

function isStudySession(value: unknown): value is StudySession {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.activityId === 'number' &&
    typeof v.activityTitle === 'string' &&
    (v.mode === 'free' || v.mode === 'pomodoro') &&
    typeof v.startedAt === 'number' &&
    typeof v.accumulatedMs === 'number' &&
    (v.runningSince === null || typeof v.runningSince === 'number')
  );
}

export async function loadStudySession(userId: number): Promise<StudySession | null> {
  const saved = await AsyncStorage.getItem(storageKey(userId));
  if (!saved) return null;
  try {
    const parsed: unknown = JSON.parse(saved);
    return isStudySession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveStudySession(userId: number, session: StudySession): Promise<void> {
  return AsyncStorage.setItem(storageKey(userId), JSON.stringify(session));
}

export function clearStudySession(userId: number): Promise<void> {
  return AsyncStorage.removeItem(storageKey(userId));
}
