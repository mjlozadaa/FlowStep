import { Feather } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { AchievementCategory } from '@/services/api/achievements';
import { CATEGORY_COLORS } from './shared';

type IconName = ComponentProps<typeof Feather>['name'];

interface AchievementBadgeProps {
  icon: string;
  category: AchievementCategory;
  earned: boolean;
  /** Días, en las insignias de constancia. */
  threshold?: number | null;
  size?: number;
}

export function AchievementBadge({ icon, category, earned, threshold, size = 56 }: AchievementBadgeProps) {
  const colors = CATEGORY_COLORS[category] ?? CATEGORY_COLORS.stage;
  const side = size * 0.72;
  const main = earned ? colors.main : '#94A3B8';
  const name = (icon in Feather.glyphMap ? icon : 'award') as IconName;
  const lockSize = Math.min(30, Math.max(20, size * 0.38));

  return (
    <View style={[styles.box, { width: size, height: size }]}>
      <View
        style={[
          styles.diamond,
          {
            width: side,
            height: side,
            borderRadius: size * 0.18,
            backgroundColor: earned ? colors.soft : '#F8FAFC',
            borderColor: main,
            borderStyle: earned ? 'solid' : 'dashed',
          },
        ]}
      />
      <Feather name={name} size={size * 0.38} color={main} />
      {threshold ? (
        <View style={[styles.threshold, { backgroundColor: main }]}>
          <Text style={styles.thresholdText}>{threshold}</Text>
        </View>
      ) : null}
      {!earned ? (
        <View
          style={[
            styles.lock,
            { width: lockSize, height: lockSize, borderRadius: lockSize / 2 },
          ]}
        >
          <Feather name="lock" size={lockSize * 0.5} color="#FFFFFF" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  diamond: {
    position: 'absolute',
    borderWidth: 1.5,
    transform: [{ rotate: '45deg' }],
  },
  threshold: {
    position: 'absolute',
    bottom: -3,
    minWidth: 20,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thresholdText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  lock: {
    position: 'absolute',
    top: -4,
    right: -6,
    backgroundColor: '#718096',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
