import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/contexts/auth-context';
import { getStreakActivation } from '@/services/api/achievements';
import { daysLabel } from './shared';

const useNativeDriver = Platform.OS !== 'web';

function AnimatedCard({ days }: { days: number }) {
  const [entry] = useState(() => new Animated.Value(0));
  const [icon] = useState(() => new Animated.Value(0));
  const [count] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let cancelled = false;
    let running: Animated.CompositeAnimation[] = [];

    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduceMotion) => {
        if (cancelled) return;
        if (reduceMotion) {
          [entry, icon, count].forEach((value) => value.setValue(1));
          return;
        }
        const intro = Animated.sequence([
          Animated.delay(450),
          Animated.timing(entry, { toValue: 1, duration: 350, easing: Easing.out(Easing.cubic), useNativeDriver }),
          Animated.spring(icon, { toValue: 1, friction: 4, tension: 70, useNativeDriver }),
        ]);
        // El número sube del día anterior al de hoy.
        const counter = Animated.sequence([
          Animated.delay(1300),
          Animated.timing(count, { toValue: 1, duration: 500, easing: Easing.out(Easing.back(1.6)), useNativeDriver }),
        ]);
        const waves = Animated.loop(
          Animated.timing(pulse, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver }),
        );
        running = [intro, counter, waves];
        running.forEach((animation) => animation.start());
      });

    return () => {
      cancelled = true;
      running.forEach((animation) => animation.stop());
    };
  }, [entry, icon, count, pulse]);

  const slide = (from: number, to: number) => count.interpolate({ inputRange: [0, 1], outputRange: [from, to] });

  return (
    <Animated.View
      style={[
        styles.card,
        {
          opacity: entry,
          transform: [{ translateY: entry.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
        },
      ]}
      accessible
      accessibilityLabel={`Racha activada. ${daysLabel(days)} de racha.`}
    >
      <View style={styles.iconArea}>
        <Animated.View
          style={[
            styles.wave,
            {
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
              transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }],
            },
          ]}
        />
        <Animated.View style={[styles.icon, { transform: [{ scale: icon }] }]}>
          <Feather name="zap" size={26} color="#FFFFFF" />
        </Animated.View>
      </View>

      <View style={styles.text}>
        <Text style={styles.eyebrow}>{days === 1 ? '¡EMPEZASTE UNA RACHA!' : '¡RACHA ACTIVADA!'}</Text>
        <View style={styles.counter}>
          <Animated.Text
            style={[
              styles.days,
              styles.previousDays,
              {
                opacity: count.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 0, 0], extrapolate: 'clamp' }),
                transform: [{ translateY: slide(0, -26) }],
              },
            ]}
          >
            {daysLabel(days - 1)} de racha
          </Animated.Text>
          <Animated.Text
            style={[
              styles.days,
              {
                opacity: count.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
                transform: [{ translateY: slide(26, 0) }],
              },
            ]}
          >
            {daysLabel(days)} de racha
          </Animated.Text>
        </View>
        <Text style={styles.detail}>
          {days === 1 ? 'Sigue en tu próximo día programado.' : 'Hoy ya cumpliste. Tu racha está a salvo.'}
        </Text>
      </View>
    </Animated.View>
  );
}

/**
 * Festeja la racha en la pantalla de actividad completada. Solo se muestra cuando
 * esa actividad es la que activó la racha de hoy; en cualquier otro caso (o si la
 * API no responde) no dibuja nada.
 */
export function StreakActivatedCard({ activityId }: { activityId: number | null }) {
  const { token } = useAuth();
  const [days, setDays] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!token || !activityId) return undefined;
      let active = true;
      getStreakActivation(token, activityId)
        .then((data) => {
          if (active) setDays(data?.activated && data.current > 0 ? data.current : null);
        })
        .catch(() => {
          if (active) setDays(null);
        });
      return () => {
        active = false;
      };
    }, [token, activityId]),
  );

  return days === null ? null : <AnimatedCard days={days} />;
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 20,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  iconArea: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wave: {
    position: 'absolute',
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#F59E0B',
  },
  icon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#D97706',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B45309',
    letterSpacing: 1.2,
  },
  counter: {
    height: 27,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  days: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F2C40',
    letterSpacing: -0.3,
    lineHeight: 26,
  },
  previousDays: {
    position: 'absolute',
  },
  detail: {
    fontSize: 12,
    color: '#92400E',
    lineHeight: 17,
  },
});
