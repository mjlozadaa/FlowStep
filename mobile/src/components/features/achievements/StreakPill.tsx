import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { daysLabel, useStreak } from './shared';

const VARIANTS = {
  none: { icon: 'zap', color: '#627D98', background: '#FFFFFF', border: '#E2E8F0', dashed: false },
  pending: { icon: 'zap', color: '#92400E', background: '#FEF3C7', border: '#D97706', dashed: true },
  done: { icon: 'zap', color: '#FFFFFF', background: '#B45309', border: '#B45309', dashed: false },
  rest: { icon: 'moon', color: '#174A62', background: '#EBF5FB', border: '#D8ECF8', dashed: false },
} as const;

/** Días de racha para el encabezado del inicio. Al tocarla abre "Mis logros". */
export function StreakPill() {
  const streak = useStreak();
  if (!streak) return null;

  const key = streak.today_status === 'done' ? 'done' : streak.current === 0 ? 'none' : streak.today_status;
  const variant = VARIANTS[key];
  const label = daysLabel(streak.current);

  return (
    <TouchableOpacity
      style={styles.touchable}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={`Racha de ${label}. Ver mis logros`}
      onPress={() => router.push('/achievements' as any)}
    >
      <View
        style={[
          styles.pill,
          {
            backgroundColor: variant.background,
            borderColor: variant.border,
            borderStyle: variant.dashed ? 'dashed' : 'solid',
          },
        ]}
      >
        <Feather name={variant.icon} size={15} color={variant.color} />
        <Text style={[styles.label, { color: variant.color }]}>{label}</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  touchable: {
    minHeight: 44,
    justifyContent: 'center',
    marginLeft: 'auto',
    marginRight: 8,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 17,
    borderWidth: 1,
  },
  label: {
    fontSize: 13,
    fontWeight: '800',
  },
});
