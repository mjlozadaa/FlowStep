import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useAuth } from '@/contexts/auth-context';
import {
  getStreak,
  type AchievementCategory,
  type AchievementContext,
  type StreakSummary,
} from '@/services/api/achievements';

export const CATEGORY_COLORS: Record<AchievementCategory, { main: string; soft: string }> = {
  streak: { main: '#D97706', soft: '#FEF3C7' },
  stage: { main: '#174A62', soft: '#D8ECF8' },
  evaluation: { main: '#2F855A', soft: '#E6FFFA' },
  goal: { main: '#6B46C1', soft: '#EDE9FE' },
};

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** "2026-12-07" -> "7 dic". Se arma a mano para no depender de la zona del celular. */
export function formatDay(value: string): string {
  const [, month, day] = value.split('-').map(Number);
  return MONTHS[month - 1] ? `${day} ${MONTHS[month - 1]}` : value;
}

export function daysLabel(count: number): string {
  return count === 1 ? '1 día' : `${count} días`;
}

export function contextLabel(context: AchievementContext): string | null {
  if (context.stage_name && context.goal_title) return `${context.stage_name} · ${context.goal_title}`;
  return context.goal_title ?? context.stage_name ?? null;
}

export function todayMessage(streak: StreakSummary): string {
  if (streak.today_status === 'done') return 'Hoy ya cumpliste. Tu racha está a salvo.';
  if (streak.current === 0) return 'Completa una actividad para empezar una racha.';
  if (streak.today_status === 'pending') {
    return `Hoy te falta completar una actividad para llegar a ${daysLabel(streak.current + 1)}.`;
  }
  return 'Hoy no tienes nada programado. Descansar no corta tu racha.';
}

export function milestoneMessage(streak: StreakSummary): string | null {
  const next = streak.next_milestone;
  if (!next) return null;
  return next.days_left === 1
    ? `Falta 1 día para tu insignia ${next.title}`
    : `Faltan ${next.days_left} días para tu insignia ${next.title}`;
}

/**
 * Racha del usuario, recargada cada vez que la pantalla toma el foco. Si la API
 * no responde devuelve null: la pantalla que la usa sigue funcionando igual.
 */
export function useStreak(): StreakSummary | null {
  const { token } = useAuth();
  const [streak, setStreak] = useState<StreakSummary | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!token) return undefined;
      let active = true;
      getStreak(token)
        .then((data) => {
          if (active && data && Array.isArray(data.week)) setStreak(data);
        })
        .catch(() => {
          if (active) setStreak(null);
        });
      return () => {
        active = false;
      };
    }, [token]),
  );

  return streak;
}
