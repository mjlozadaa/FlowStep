import { StyleSheet, Text, View } from 'react-native';

import type { StreakSummary } from '@/services/api/achievements';
import { AchievementBadge } from './AchievementBadge';
import { WeekDays } from './WeekDays';
import { daysLabel, useStreak } from './shared';

function weekMessage(streak: StreakSummary): string {
  const earned = streak.week_achievements.length;
  if (earned > 0) {
    return earned === 1
      ? `Esta semana conseguiste ${streak.week_achievements[0].title}. ¡A celebrarlo!`
      : `Esta semana conseguiste ${earned} insignias. ¡A celebrarlo!`;
  }
  const fulfilled = streak.week.filter((d) => d.status === 'fulfilled').length;
  const open = streak.week.filter((d) => d.status === 'missed' || (d.status === 'pending' && d.is_today));
  if (fulfilled > 0 && open.length === 0) return 'Vas cumpliendo todo lo que te propusiste.';
  if (streak.current > 0) return `Llevas ${daysLabel(streak.current)} de racha. Sigue a tu ritmo.`;
  return 'Una actividad basta para empezar una racha nueva.';
}

/** Bloque de racha e insignias de la semana para la pantalla de resumen semanal. */
export function WeeklyStreakSection() {
  const streak = useStreak();
  if (!streak) return null;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Tu racha</Text>

      <View style={styles.stats}>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{daysLabel(streak.current)}</Text>
          <Text style={styles.statLabel}>racha actual</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.stat}>
          <Text style={styles.statValue}>{daysLabel(streak.best)}</Text>
          <Text style={styles.statLabel}>mejor racha</Text>
        </View>
      </View>

      <WeekDays week={streak.week} />

      {streak.week_achievements.length > 0 ? (
        <View style={styles.badges}>
          {streak.week_achievements.map((item) => (
            <View key={item.id} style={styles.badge}>
              <AchievementBadge icon={item.icon} category={item.category} earned size={48} />
              <Text style={styles.badgeTitle} numberOfLines={2}>{item.title}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <Text style={styles.message}>
        Flow dice: <Text style={styles.quote}>&quot;{weekMessage(streak)}&quot;</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 14,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F2C40',
  },
  stats: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F2C40',
  },
  statLabel: {
    fontSize: 11,
    color: '#627D98',
    fontWeight: '600',
  },
  divider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: '#E2E8F0',
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  badge: {
    width: 84,
    alignItems: 'center',
    gap: 6,
  },
  badgeTitle: {
    fontSize: 10,
    fontWeight: '700',
    color: '#0F2C40',
    textAlign: 'center',
  },
  message: {
    fontSize: 12,
    color: '#174A62',
    fontWeight: '800',
    backgroundColor: '#EBF5FB',
    borderRadius: 14,
    padding: 12,
    lineHeight: 18,
  },
  quote: {
    fontWeight: '400',
    fontStyle: 'italic',
    color: '#4A5568',
  },
});
