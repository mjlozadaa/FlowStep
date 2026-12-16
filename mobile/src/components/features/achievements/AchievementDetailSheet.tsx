import { Feather } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { AchievementCategory, AchievementItem } from '@/services/api/achievements';
import { AchievementBadge } from './AchievementBadge';
import { CATEGORY_COLORS, contextLabel, formatDay } from './shared';

const CATEGORY_CHIPS: Record<AchievementCategory, { label: string; color: string }> = {
  streak: { label: 'CONSTANCIA', color: '#B45309' },
  stage: { label: 'ETAPA', color: '#174A62' },
  evaluation: { label: 'EVALUACIÓN', color: '#2F855A' },
  goal: { label: 'META', color: '#6B46C1' },
};

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

// Las fechas llegan como "YYYY-MM-DD"; se operan en UTC para que la zona del celular no las mueva.
function parseDay(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function longDate(value: string): string {
  const date = parseDay(value);
  return `${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()} de ${MONTHS[date.getUTCMonth()]}`;
}

/** "Semana del 9 al 15 de noviembre", a partir del domingo en que se cerró. */
function weekRange(sunday: string): string {
  const end = parseDay(sunday);
  const start = new Date(end.getTime() - 6 * 24 * 60 * 60 * 1000);
  const from =
    start.getUTCMonth() === end.getUTCMonth()
      ? `${start.getUTCDate()}`
      : `${start.getUTCDate()} de ${MONTHS[start.getUTCMonth()]}`;
  return `Semana del ${from} al ${end.getUTCDate()} de ${MONTHS[end.getUTCMonth()]}`;
}

function condition(item: AchievementItem): string {
  if (item.threshold) return `Cumple ${item.threshold} días programados seguidos.`;
  switch (item.code) {
    case 'perfect_week':
      return 'Cumple todos los días programados de una semana.';
    case 'stage_complete':
      return 'Completa todas las actividades de una etapa.';
    case 'first_perfect_eval':
      return 'Responde bien todas las preguntas de una evaluación.';
    case 'goal_complete':
      return 'Completa un objetivo de principio a fin.';
    default:
      return item.description;
  }
}

function progressCopy(item: AchievementItem): { title: string; hint: string } | null {
  const progress = item.progress;
  if (!progress) return null;
  const { current, total } = progress;
  if (item.threshold) {
    return { title: `${current} de ${total} días`, hint: 'Los días de descanso no cuentan ni restan.' };
  }
  switch (item.code) {
    case 'perfect_week':
      return {
        title: `${current} de ${total} días programados`,
        hint: current === total
          ? 'Se otorga cuando termine la semana.'
          : 'Cumple los días programados que faltan de esta semana.',
      };
    case 'stage_complete': {
      const left = total - current;
      return {
        title: `${current} de ${total} actividades de la etapa`,
        hint: left === 1
          ? 'Te falta una actividad para superar la etapa.'
          : `Te faltan ${left} actividades para superar la etapa.`,
      };
    }
    case 'first_perfect_eval':
      return {
        title: `Tu mejor resultado: ${current} de ${total}`,
        hint: 'Repasa los temas marcados y vuelve a intentarlo cuando quieras.',
      };
    case 'goal_complete':
      return {
        title: `Tu objetivo más avanzado va al ${current} %`,
        hint: 'Se consigue al completar un objetivo de principio a fin.',
      };
    default:
      return null;
  }
}

function InfoRow({
  icon,
  label,
  first,
  children,
}: {
  icon: ComponentProps<typeof Feather>['name'];
  label: string;
  first?: boolean;
  children: ReactNode;
}) {
  return (
    <View style={[styles.infoRow, !first && styles.infoRowDivider]}>
      <View style={styles.infoLabel}>
        <Feather name={icon} size={17} color="#627D98" />
        <Text style={styles.infoLabelText}>{label}</Text>
      </View>
      <View style={styles.infoValue}>{children}</View>
    </View>
  );
}

export function AchievementDetailSheet({ item, onClose }: { item: AchievementItem; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const earned = item.count > 0;
  const latest = item.earned[0];
  const colors = CATEGORY_COLORS[item.category];
  const chip = CATEGORY_CHIPS[item.category];
  const copy = earned ? null : progressCopy(item);
  const progress = item.progress;
  const percent = progress && progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0;

  const goalTitle =
    item.category === 'streak'
      ? 'Todos tus objetivos'
      : (earned ? latest?.context.goal_title : progress?.goal_title) ?? 'Cualquiera de tus objetivos';

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Cerrar" />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
          <View style={styles.handle} />
          <TouchableOpacity
            style={styles.close}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Cerrar detalle"
            onPress={onClose}
          >
            <Feather name="x" size={20} color="#334E68" />
          </TouchableOpacity>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <View style={styles.header}>
              <AchievementBadge
                icon={item.icon}
                category={item.category}
                threshold={item.threshold}
                earned={earned}
                size={96}
              />
              <View style={[styles.chip, { backgroundColor: colors.soft }]}>
                <Text style={[styles.chipText, { color: chip.color }]}>{chip.label}</Text>
              </View>
              <Text style={styles.title}>{item.title}</Text>
              <View style={styles.status}>
                <Feather name={earned ? 'check' : 'lock'} size={16} color={earned ? '#2F855A' : '#627D98'} />
                <Text style={[styles.statusText, earned && styles.statusTextEarned]}>
                  {!earned ? 'Aún por conseguir' : item.count > 1 ? `Conseguida ${item.count} veces` : 'Conseguida'}
                </Text>
              </View>
            </View>

            {copy && progress ? (
              <View style={styles.card}>
                <View style={styles.progressHeader}>
                  <Text style={styles.progressTitle}>{copy.title}</Text>
                  <Text style={styles.progressPercent}>{percent} %</Text>
                </View>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${percent}%`, backgroundColor: colors.main }]} />
                </View>
                <Text style={styles.hint}>{copy.hint}</Text>
              </View>
            ) : null}

            <View style={styles.infoCard}>
              <InfoRow icon="award" label="Condición" first>
                <Text style={styles.value}>{condition(item)}</Text>
              </InfoRow>
              <InfoRow icon="calendar" label="Fecha">
                <Text style={styles.value}>
                  {earned && latest ? longDate(latest.earned_on) : 'Todavía no la has conseguido'}
                </Text>
                {earned && latest && item.code === 'perfect_week' ? (
                  <Text style={styles.subValue}>{weekRange(latest.earned_on)}</Text>
                ) : null}
              </InfoRow>
              <InfoRow icon="flag" label="Objetivo">
                <Text style={styles.value}>{goalTitle}</Text>
                {earned && latest?.context.stage_name ? (
                  <Text style={styles.subValue}>{latest.context.stage_name}</Text>
                ) : null}
                {earned && latest?.context.goal_deleted && item.category !== 'streak' ? (
                  <Text style={styles.subValue}>Objetivo eliminado</Text>
                ) : null}
              </InfoRow>
              {item.count > 1 ? (
                <InfoRow icon="clock" label="Antes">
                  {item.earned.slice(1).map((entry) => (
                    <Text key={entry.id} style={styles.subValue}>
                      {[formatDay(entry.earned_on), contextLabel(entry.context)].filter(Boolean).join(' · ')}
                    </Text>
                  ))}
                </InfoRow>
              ) : null}
            </View>

            <TouchableOpacity style={styles.button} activeOpacity={0.85} onPress={onClose}>
              <Text style={styles.buttonText}>Entendido</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 44, 64, 0.45)',
  },
  sheet: {
    backgroundColor: '#FAF6F0',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 10,
    maxHeight: '92%',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#CBD5E1',
  },
  close: {
    position: 'absolute',
    top: 14,
    right: 14,
    zIndex: 1,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EDF2F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flexGrow: 0,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 8,
    gap: 16,
  },
  header: {
    alignItems: 'center',
    gap: 10,
  },
  chip: {
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginTop: 4,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F2C40',
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  statusText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#627D98',
  },
  statusTextEarned: {
    color: '#2F855A',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 10,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  progressTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
    color: '#0F2C40',
  },
  progressPercent: {
    fontSize: 14,
    color: '#334E68',
  },
  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EDF2F7',
    overflow: 'hidden',
  },
  fill: {
    height: 8,
    borderRadius: 4,
  },
  hint: {
    fontSize: 12,
    color: '#627D98',
    lineHeight: 17,
  },
  infoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 14,
  },
  infoRowDivider: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  infoLabel: {
    width: 110,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  infoLabelText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#627D98',
  },
  infoValue: {
    flex: 1,
    gap: 3,
  },
  value: {
    fontSize: 14,
    fontWeight: '500',
    color: '#0F2C40',
    lineHeight: 20,
  },
  subValue: {
    fontSize: 12,
    color: '#627D98',
    lineHeight: 17,
  },
  button: {
    height: 52,
    borderRadius: 18,
    backgroundColor: '#174A62',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});
