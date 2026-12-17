import { Feather } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import type { DayStatus, StreakSummary } from '@/services/api/achievements';

const LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

// Cada estado se distingue por forma e icono, no solo por color.
const STATES = {
  fulfilled: { icon: 'check', color: '#FFFFFF', background: '#D97706', border: '#D97706', dashed: false, square: false, label: 'Cumplido' },
  missed: { icon: 'minus', color: '#94A3B8', background: '#FFFFFF', border: '#CBD5E1', dashed: false, square: false, label: 'Sin cumplir' },
  rest: { icon: 'moon', color: '#174A62', background: '#EBF5FB', border: '#D8ECF8', dashed: false, square: true, label: 'Descanso' },
  pending: { icon: null, color: '#94A3B8', background: 'transparent', border: '#94A3B8', dashed: true, square: false, label: 'Pendiente' },
} as const;

function Dot({ status, size }: { status: DayStatus; size: number }) {
  const state = STATES[status] ?? STATES.rest;
  return (
    <View
      style={[
        styles.dot,
        {
          width: size,
          height: size,
          borderRadius: state.square ? size * 0.32 : size / 2,
          backgroundColor: state.background,
          borderColor: state.border,
          borderStyle: state.dashed ? 'dashed' : 'solid',
        },
      ]}
    >
      {state.icon ? <Feather name={state.icon} size={size * 0.5} color={state.color} /> : null}
    </View>
  );
}

export function WeekDays({ week }: { week: StreakSummary['week'] }) {
  return (
    <View style={styles.wrapper}>
      <View style={styles.row}>
        {week.map((day, index) => (
          <View
            key={day.date}
            style={styles.day}
            accessible
            accessibilityLabel={`${LETTERS[index]}: ${STATES[day.status]?.label ?? ''}`}
          >
            <Text style={[styles.letter, day.is_today && styles.today]}>
              {day.is_today ? 'Hoy' : LETTERS[index]}
            </Text>
            <Dot status={day.status} size={32} />
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        {(Object.keys(STATES) as DayStatus[]).map((status) => (
          <View key={status} style={styles.legendItem}>
            <Dot status={status} size={24} />
            <Text style={styles.legendText}>{STATES[status].label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  day: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  letter: {
    fontSize: 10,
    fontWeight: '800',
    color: '#627D98',
  },
  today: {
    color: '#92400E',
  },
  dot: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  legendItem: {
    width: '50%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  legendText: {
    flexShrink: 1,
    fontSize: 12,
    color: '#334E68',
    fontWeight: '600',
  },
});
