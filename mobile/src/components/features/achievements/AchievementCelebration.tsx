import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/contexts/auth-context';
import {
  getUnseenAchievements,
  markAchievementsSeen,
  type EarnedAchievement,
} from '@/services/api/achievements';
import { AchievementBadge } from './AchievementBadge';
import { CelebratingMascot } from './CelebratingMascot';
import { contextLabel } from './shared';

/** Da tiempo a ver la pantalla que está detrás antes de que suba la celebración. */
const SHOW_DELAY_MS = 900;

/**
 * Hoja inferior que celebra las insignias recién ganadas. No muestra nada si no
 * hay insignias nuevas o si la API no responde.
 */
export function AchievementCelebration({ enabled }: { enabled: boolean }) {
  const { token } = useAuth();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<EarnedAchievement[]>([]);

  useFocusEffect(
    useCallback(() => {
      if (!enabled || !token) return undefined;
      let active = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      getUnseenAchievements(token)
        .then((data) => {
          if (!active || !Array.isArray(data) || data.length === 0) return;
          timer = setTimeout(() => setItems(data), SHOW_DELAY_MS);
        })
        .catch(() => {});
      return () => {
        active = false;
        if (timer) clearTimeout(timer);
        setItems([]);
      };
    }, [enabled, token]),
  );

  if (items.length === 0) return null;

  const close = (goToAchievements: boolean) => {
    const ids = items.map((item) => item.id);
    setItems([]);
    if (token) markAchievementsSeen(token, ids).catch(() => {});
    if (goToAchievements) router.push('/achievements' as any);
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={() => close(false)}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
          <View style={styles.handle} />
          <CelebratingMascot />
          <Text style={styles.eyebrow}>
            {items.length === 1 ? 'NUEVA INSIGNIA' : `${items.length} INSIGNIAS NUEVAS`}
          </Text>
          <Text style={styles.title}>
            {items.length === 1 ? `¡Conseguiste ${items[0].title}!` : '¡Mira lo que conseguiste!'}
          </Text>

          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {items.map((item) => (
              <View key={item.id} style={styles.item}>
                <AchievementBadge icon={item.icon} category={item.category} earned size={56} />
                <View style={styles.itemText}>
                  <Text style={styles.itemTitle}>{item.title}</Text>
                  <Text style={styles.itemDetail}>{contextLabel(item.context) ?? item.description}</Text>
                </View>
              </View>
            ))}
          </ScrollView>

          <TouchableOpacity style={styles.primary} activeOpacity={0.85} onPress={() => close(false)}>
            <Text style={styles.primaryText}>Genial</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondary} activeOpacity={0.7} onPress={() => close(true)}>
            <Text style={styles.secondaryText}>Ver mis logros</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 44, 64, 0.5)',
  },
  sheet: {
    backgroundColor: '#FAF6F0',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 10,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 10,
    maxHeight: '85%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    marginBottom: 4,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: '#92400E',
    letterSpacing: 1.2,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F2C40',
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  list: {
    alignSelf: 'stretch',
    flexGrow: 0,
    flexShrink: 1,
  },
  listContent: {
    gap: 10,
    paddingVertical: 4,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  itemText: {
    flex: 1,
    gap: 2,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F2C40',
  },
  itemDetail: {
    fontSize: 12,
    color: '#627D98',
    lineHeight: 17,
  },
  primary: {
    alignSelf: 'stretch',
    height: 48,
    borderRadius: 16,
    backgroundColor: '#174A62',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  secondary: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  secondaryText: {
    color: '#174A62',
    fontSize: 13,
    fontWeight: '700',
  },
});
