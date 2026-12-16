import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { AchievementBadge } from '@/components/features/achievements/AchievementBadge';
import { AchievementDetailSheet } from '@/components/features/achievements/AchievementDetailSheet';
import { WeekDays } from '@/components/features/achievements/WeekDays';
import {
  CATEGORY_COLORS,
  daysLabel,
  formatDay,
  milestoneMessage,
  todayMessage,
} from '@/components/features/achievements/shared';
import { BackButton } from '@/components/ui/BackButton';
import { Screen } from '@/components/ui/Screen';
import { useAuth } from '@/contexts/auth-context';
import {
  getAchievements,
  getStreak,
  type AchievementItem,
  type AchievementList,
  type StreakSummary,
} from '@/services/api/achievements';

function BadgeCard({ item, onPress }: { item: AchievementItem; onPress: () => void }) {
  const earned = item.count > 0;
  const colors = CATEGORY_COLORS[item.category];
  const progress = !earned ? item.progress : null;

  return (
    <TouchableOpacity
      style={styles.badgeCard}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}. ${earned ? 'Conseguida' : 'Por conseguir'}`}
      onPress={onPress}
    >
      <AchievementBadge icon={item.icon} category={item.category} threshold={item.threshold} earned={earned} />
      {item.count > 1 ? (
        <View style={[styles.countChip, { backgroundColor: colors.main }]}>
          <Text style={styles.countChipText}>×{item.count}</Text>
        </View>
      ) : null}
      <Text style={styles.badgeTitle} numberOfLines={2}>{item.title}</Text>
      {earned ? (
        <Text style={styles.badgeMeta}>{formatDay(item.earned[0].earned_on)}</Text>
      ) : progress ? (
        <View style={styles.progressBlock}>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { backgroundColor: colors.main, width: `${Math.round((progress.current / progress.total) * 100)}%` },
              ]}
            />
          </View>
          <Text style={styles.badgeMeta}>
            {item.category === 'goal' ? `${progress.current} %` : `${progress.current}/${progress.total}`}
          </Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

export default function AchievementsScreen() {
  const { token } = useAuth();
  const [streak, setStreak] = useState<StreakSummary | null>(null);
  const [list, setList] = useState<AchievementList | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<AchievementItem | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!token) return undefined;
      let active = true;
      setError(false);
      Promise.all([getStreak(token), getAchievements(token)])
        .then(([streakData, listData]) => {
          if (!active) return;
          setStreak(streakData);
          setList(listData);
        })
        .catch(() => {
          if (active) setError(true);
        });
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, attempt]),
  );

  const earned = list?.items.filter((item) => item.count > 0) ?? [];
  const locked = list?.items.filter((item) => item.count === 0) ?? [];
  const milestone = streak ? milestoneMessage(streak) : null;

  return (
    <Screen style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.topHeader}>
          <BackButton />
          <Text style={styles.headerTag}>LOGROS</Text>
          <View style={{ width: 38 }} />
        </View>

        <View style={styles.titleSection}>
          <Text style={styles.eyebrow}>TU CONSTANCIA</Text>
          <Text style={styles.mainTitle}>Mis logros</Text>
        </View>

        {error ? (
          <View style={styles.centered}>
            <Feather name="alert-circle" size={36} color="#C53030" />
            <Text style={styles.errorText}>No se pudieron cargar tus logros.</Text>
            <TouchableOpacity style={styles.retryButton} onPress={() => setAttempt((n) => n + 1)}>
              <Text style={styles.retryText}>Reintentar</Text>
            </TouchableOpacity>
          </View>
        ) : !streak || !list ? (
          <View style={styles.centered}>
            <ActivityIndicator size="large" color="#174A62" />
          </View>
        ) : (
          <>
            <View style={styles.card}>
              <View style={styles.stats}>
                <View style={styles.statMain}>
                  <View style={styles.statIcon}>
                    <Feather name="zap" size={20} color="#D97706" />
                  </View>
                  <View>
                    <Text style={styles.statLabelAccent}>RACHA ACTUAL</Text>
                    <Text style={styles.statValue}>{daysLabel(streak.current)}</Text>
                  </View>
                </View>
                <View style={styles.divider} />
                <View>
                  <Text style={styles.statLabel}>MEJOR RACHA</Text>
                  <Text style={styles.statValueSmall}>{daysLabel(streak.best)}</Text>
                </View>
              </View>

              <View style={styles.separator} />
              <WeekDays week={streak.week} />
              <Text style={styles.todayText}>{todayMessage(streak)}</Text>
              {milestone ? (
                <View style={styles.milestone}>
                  <Feather name="award" size={15} color="#D97706" />
                  <Text style={styles.milestoneText}>{milestone}</Text>
                </View>
              ) : null}
            </View>

            <Text style={styles.summaryText}>
              <Text style={styles.summaryNumber}>{list.summary.earned}</Text> de {list.summary.total} insignias
              conseguidas
            </Text>

            {earned.length > 0 ? (
              <>
                <Text style={styles.sectionTitle}>Conseguidas</Text>
                <View style={styles.grid}>
                  {earned.map((item) => (
                    <BadgeCard key={item.code} item={item} onPress={() => setSelected(item)} />
                  ))}
                </View>
              </>
            ) : null}

            {locked.length > 0 ? (
              <>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Por conseguir</Text>
                  <Text style={styles.sectionCount}>{locked.length}</Text>
                </View>
                <View style={styles.grid}>
                  {locked.map((item) => (
                    <BadgeCard key={item.code} item={item} onPress={() => setSelected(item)} />
                  ))}
                </View>
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      {selected ? <AchievementDetailSheet item={selected} onClose={() => setSelected(null)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: '#FAF6F0',
    flex: 1,
  },
  scrollContent: {
    paddingTop: 16,
    paddingBottom: 40,
    gap: 16,
  },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTag: {
    fontSize: 10,
    fontWeight: '800',
    color: '#627D98',
    letterSpacing: 1.2,
  },
  titleSection: {
    gap: 2,
    marginTop: 4,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: '#174A62',
    letterSpacing: 1.2,
  },
  mainTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0F2C40',
    letterSpacing: -0.5,
  },
  centered: {
    paddingVertical: 60,
    alignItems: 'center',
    gap: 12,
  },
  errorText: {
    fontSize: 13,
    color: '#C53030',
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: '#174A62',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
  },
  retryText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 14,
  },
  stats: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  statMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statLabelAccent: {
    fontSize: 10,
    fontWeight: '800',
    color: '#92400E',
    letterSpacing: 1,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#627D98',
    letterSpacing: 1,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F2C40',
  },
  statValueSmall: {
    fontSize: 18,
    fontWeight: '800',
    color: '#334E68',
  },
  divider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: '#E2E8F0',
  },
  separator: {
    height: 1,
    backgroundColor: '#F1F5F9',
  },
  todayText: {
    fontSize: 13,
    color: '#0F2C40',
    lineHeight: 19,
    textAlign: 'center',
  },
  milestone: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderRadius: 14,
    padding: 10,
  },
  milestoneText: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#92400E',
  },
  summaryText: {
    fontSize: 12,
    color: '#627D98',
  },
  summaryNumber: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F2C40',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F2C40',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionCount: {
    fontSize: 12,
    color: '#627D98',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  badgeCard: {
    width: '31%',
    flexGrow: 1,
    maxWidth: '32%',
    minHeight: 138,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 14,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 8,
  },
  countChip: {
    position: 'absolute',
    top: 8,
    right: 8,
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  countChipText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  badgeTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F2C40',
    textAlign: 'center',
  },
  badgeMeta: {
    fontSize: 10,
    color: '#627D98',
    textAlign: 'center',
  },
  progressBlock: {
    alignSelf: 'stretch',
    paddingHorizontal: 8,
    gap: 4,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: '#EDF2F7',
    overflow: 'hidden',
  },
  progressFill: {
    height: 4,
    borderRadius: 2,
  },
});
