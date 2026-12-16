import { apiRequest } from '@/services/api/client';

export type TodayStatus = 'done' | 'pending' | 'rest';
export type DayStatus = 'fulfilled' | 'missed' | 'pending' | 'rest';
export type AchievementCategory = 'streak' | 'stage' | 'evaluation' | 'goal';

export interface AchievementContext {
  stage_name?: string;
  goal_title?: string;
  total_questions?: number;
  goal_deleted?: boolean;
}

export interface EarnedAchievement {
  id: number;
  code: string;
  title: string;
  description: string;
  category: AchievementCategory;
  icon: string;
  earned_on: string;
  context: AchievementContext;
}

export interface StreakSummary {
  current: number;
  best: number;
  today_status: TodayStatus;
  next_milestone: { code: string; title: string; threshold: number; days_left: number } | null;
  week: { date: string; status: DayStatus; is_today: boolean }[];
  week_achievements: EarnedAchievement[];
}

export interface AchievementItem {
  code: string;
  title: string;
  description: string;
  category: AchievementCategory;
  icon: string;
  threshold: number | null;
  repeatable: boolean;
  count: number;
  earned: { id: number; earned_on: string; context: AchievementContext }[];
  progress: { current: number; total: number; goal_title?: string } | null;
}

export interface AchievementList {
  summary: { earned: number; total: number };
  items: AchievementItem[];
}

export interface StreakReminderInfo {
  current: number;
  risk_day: string | null;
}

export function getStreakReminder(token: string): Promise<StreakReminderInfo> {
  return apiRequest<StreakReminderInfo>('/achievements/reminder', { method: 'GET', token });
}

export interface StreakActivation {
  activated: boolean;
  current: number;
}

export function getStreakActivation(token: string, activityId: number): Promise<StreakActivation> {
  return apiRequest<StreakActivation>(`/achievements/activation/${activityId}`, { method: 'GET', token });
}

export function getStreak(token: string): Promise<StreakSummary> {
  return apiRequest<StreakSummary>('/achievements/streak', { method: 'GET', token });
}

export function getAchievements(token: string): Promise<AchievementList> {
  return apiRequest<AchievementList>('/achievements', { method: 'GET', token });
}

export function getUnseenAchievements(token: string): Promise<EarnedAchievement[]> {
  return apiRequest<EarnedAchievement[]>('/achievements/unseen', { method: 'GET', token });
}

export function markAchievementsSeen(token: string, ids: number[]): Promise<{ updated: number }> {
  return apiRequest<{ updated: number }>('/achievements/seen', {
    method: 'POST',
    token,
    body: JSON.stringify({ ids }),
  });
}
