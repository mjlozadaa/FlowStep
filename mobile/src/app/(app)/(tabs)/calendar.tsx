import { Feather } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { Screen } from '@/components/ui/Screen';
import { BackButton } from '@/components/ui/BackButton';
import { useAuth } from '@/contexts/auth-context';
import {
  getCalendarData,
  type CalendarActivityItem,
  type CalendarDaySummary,
} from '@/services/api/calendar';

function formatDateKey(val: any): string {
  if (!val) return '';
  if (typeof val === 'string') return val.slice(0, 10);
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(val).slice(0, 10);
}

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const DAY_OF_WEEK_NAMES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];

export default function CalendarScreen() {
  const { token } = useAuth();

  const initialDate = useMemo(() => new Date(), []);
  const [currentYear, setCurrentYear] = useState(initialDate.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(initialDate.getMonth() + 1);
  const [selectedDay, setSelectedDay] = useState(initialDate.getDate());
  const [daySummaries, setDaySummaries] = useState<CalendarDaySummary[]>([]);
  const [allActivities, setAllActivities] = useState<CalendarActivityItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadCalendar = useCallback(() => {
    let active = true;
    if (!token) {
      setLoadError('Inicia sesión para consultar el calendario.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    getCalendarData(token, { month: currentMonth, year: currentYear })
      .then((res) => {
        if (!active) return;
        setDaySummaries(res.days || []);
        setAllActivities(res.activities || []);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : 'No se pudo cargar el calendario. Inténtalo de nuevo.',
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token, currentMonth, currentYear]);

  useFocusEffect(
    useCallback(() => {
      const cleanup = loadCalendar();
      return cleanup;
    }, [loadCalendar]),
  );

  const handlePrevMonth = () => {
    if (currentMonth === 1) {
      setCurrentMonth(12);
      setCurrentYear((prev) => prev - 1);
    } else {
      setCurrentMonth((prev) => prev - 1);
    }
    setSelectedDay(1);
  };

  const handleNextMonth = () => {
    if (currentMonth === 12) {
      setCurrentMonth(1);
      setCurrentYear((prev) => prev + 1);
    } else {
      setCurrentMonth((prev) => prev + 1);
    }
    setSelectedDay(1);
  };

  const handleToday = () => {
    const today = new Date();
    setCurrentYear(today.getFullYear());
    setCurrentMonth(today.getMonth() + 1);
    setSelectedDay(today.getDate());
  };

  const daysInMonth = useMemo(() => {
    return new Date(currentYear, currentMonth, 0).getDate();
  }, [currentYear, currentMonth]);

  const blankDaysCount = useMemo(() => {
    // 0 = Domingo, 1 = Lunes, ..., 6 = Sábado
    // Cuadrícula que inicia en Lunes: Lunes = 0, Domingo = 6
    const firstDay = new Date(currentYear, currentMonth - 1, 1).getDay();
    return (firstDay + 6) % 7;
  }, [currentYear, currentMonth]);

  // Mapear los días del mes con el resumen de la base de datos (v_calendar_day_summary)
  const daysMap = useMemo(() => {
    const map = new Map<string, 'completed' | 'pending' | 'mixed' | 'overdue' | 'none'>();
    for (const d of daySummaries) {
      const datePart = formatDateKey(d.scheduled_date);
      if (datePart) {
        map.set(datePart, d.day_status as any);
      }
    }
    return map;
  }, [daySummaries]);

  const pausedDays = useMemo(
    () =>
      new Set(
        allActivities
          .filter((activity) => activity.goal_status === 'paused')
          .map((activity) => formatDateKey(activity.scheduled_date)),
      ),
    [allActivities],
  );

  const calendarDays = useMemo(() => {
    return Array.from({ length: daysInMonth }, (_, index) => {
      const day = index + 1;
      const dateStr = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      // El resumen por día no incluye objetivos en pausa: esos días llevan un punto gris.
      const status = daysMap.get(dateStr) || (pausedDays.has(dateStr) ? 'paused' : 'none');
      return { day, dateStr, status };
    });
  }, [currentYear, currentMonth, daysInMonth, daysMap, pausedDays]);

  // Actividades para el día seleccionado
  const validSelectedDay = useMemo(() => {
    const selected = Math.min(selectedDay, daysInMonth);
    if (allActivities.length === 0) return selected;

    const monthPrefix = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;
    const selectedDate = `${monthPrefix}-${String(selected).padStart(2, '0')}`;
    if (allActivities.some((activity) => formatDateKey(activity.scheduled_date) === selectedDate)) {
      return selected;
    }

    const monthActivities = allActivities.filter((activity) =>
      formatDateKey(activity.scheduled_date).startsWith(monthPrefix),
    );
    const upcoming = monthActivities.find((activity) => {
      const dayNumber = parseInt(formatDateKey(activity.scheduled_date).slice(8, 10), 10);
      return dayNumber >= selected;
    });
    const target = upcoming || monthActivities[monthActivities.length - 1];
    const targetDay = target
      ? parseInt(formatDateKey(target.scheduled_date).slice(8, 10), 10)
      : selected;

    return targetDay >= 1 && targetDay <= daysInMonth ? targetDay : selected;
  }, [allActivities, currentMonth, currentYear, daysInMonth, selectedDay]);
  const selectedDateStr = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(validSelectedDay).padStart(2, '0')}`;

  const selectedDateActivities = useMemo(() => {
    const filtered = allActivities.filter((a) => {
      const datePart = formatDateKey(a.scheduled_date);
      return datePart === selectedDateStr;
    });
    return filtered.map((act) => ({
      id: act.activity_id,
      goalId: act.goal_id,
      stageId: act.stage_id,
      stageTitle: act.stage_title,
      time: act.start_time ? String(act.start_time).slice(0, 5) : '18:00',
      title: act.title || (act as any).activity_title || 'Actividad programada',
      subtitle: `${act.goal_title || 'Objetivo'} · ${act.estimated_minutes || 30} min${
        act.goal_status === 'paused' ? ' · En pausa' : ''
      }`,
      status: act.status || (act as any).activity_status || 'pending',
      isPaused: act.goal_status === 'paused',
      isOverdue: Boolean(act.is_overdue),
    }));
  }, [allActivities, selectedDateStr]);

  const selectedDateObj = new Date(currentYear, currentMonth - 1, validSelectedDay);
  const selectedDayName = DAY_OF_WEEK_NAMES[selectedDateObj.getDay()];
  const currentMonthName = MONTH_NAMES[currentMonth - 1];

  return (
    <Screen style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Cabecera superior */}
        <View style={styles.topHeader}>
          <BackButton />
          <Text style={styles.headerTag}>PLANIFICACIÓN</Text>
          <TouchableOpacity
            style={styles.todayButton}
            activeOpacity={0.8}
            onPress={handleToday}
          >
            <Text style={styles.todayButtonText}>Hoy</Text>
          </TouchableOpacity>
        </View>

        {/* Título de Mes con botones de navegación anterior / siguiente */}
        <View style={styles.monthHeaderRow}>
          <Text style={styles.monthTitle}>
            {currentMonthName} {currentYear}
          </Text>
          <View style={styles.monthNavButtons}>
            <TouchableOpacity
              style={styles.navIconButton}
              activeOpacity={0.7}
              onPress={handlePrevMonth}
              accessibilityLabel="Mes anterior"
            >
              <Feather name="chevron-left" size={20} color="#174A62" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.navIconButton}
              activeOpacity={0.7}
              onPress={handleNextMonth}
              accessibilityLabel="Mes siguiente"
            >
              <Feather name="chevron-right" size={20} color="#174A62" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Tarjeta del Calendario Mensual */}
        <View style={styles.calendarCard}>
          {/* Días de la semana */}
          <View style={styles.weekDaysRow}>
            {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d, index) => (
              <Text key={index} style={styles.weekDayLabel}>
                {d}
              </Text>
            ))}
          </View>

          {/* Cuadrícula de días calculada dinámicamente */}
          <View style={styles.daysGrid}>
            {Array.from({ length: blankDaysCount }).map((_, idx) => (
              <View key={`blank-${idx}`} style={styles.dayCell} />
            ))}

            {calendarDays.map((item) => {
              const isSelected = validSelectedDay === item.day;
              return (
                <TouchableOpacity
                  key={item.day}
                  style={[styles.dayCell, isSelected && styles.selectedDayCell]}
                  onPress={() => setSelectedDay(item.day)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.dayText, isSelected && styles.selectedDayText]}>
                    {item.day}
                  </Text>
                  {/* Indicador de punto según estado real de v_calendar_day_summary */}
                  {item.status === 'completed' ? (
                    <View
                      style={[
                        styles.dot,
                        styles.dotCompleted,
                        isSelected && styles.selectedDot,
                      ]}
                    />
                  ) : item.status === 'pending' ? (
                    <View
                      style={[
                        styles.dot,
                        styles.dotPending,
                        isSelected && styles.selectedDot,
                      ]}
                    />
                  ) : item.status === 'mixed' ? (
                    <View
                      style={[
                        styles.dot,
                        styles.dotMixed,
                        isSelected && styles.selectedDot,
                      ]}
                    />
                  ) : item.status === 'paused' ? (
                    <View
                      style={[
                        styles.dot,
                        styles.dotPaused,
                        isSelected && styles.selectedDot,
                      ]}
                    />
                  ) : item.status === 'overdue' ? (
                    <View
                      style={[
                        styles.dot,
                        styles.dotOverdue,
                        isSelected && styles.selectedDot,
                      ]}
                    />
                  ) : (
                    <View style={styles.dotHidden} />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Leyenda */}
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.dot, styles.dotPending]} />
              <Text style={styles.legendText}>Pendiente</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.dot, styles.dotCompleted]} />
              <Text style={styles.legendText}>Completada</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.dot, styles.dotOverdue]} />
              <Text style={styles.legendText}>Atrasada</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.dot, styles.dotPaused]} />
              <Text style={styles.legendText}>En pausa</Text>
            </View>
          </View>
        </View>

        {/* Sección de Detalle del Día */}
        <View style={styles.dayDetailSection}>
          <Text style={styles.selectedDateTitle}>
            {selectedDayName}, {validSelectedDay} de {currentMonthName.toLowerCase()}
          </Text>
          <Text style={styles.activitiesCountText}>
            {selectedDateActivities.length}{' '}
            {selectedDateActivities.length === 1 ? 'actividad' : 'actividades'}
          </Text>

          {isLoading ? (
            <ActivityIndicator size="small" color="#174A62" style={{ marginVertical: 16 }} />
          ) : loadError ? (
            <View style={styles.loadErrorBox}>
              <Text style={styles.loadErrorText}>{loadError}</Text>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={() => loadCalendar()}
                disabled={isLoading}
              >
                <Text style={styles.retryButtonText}>Reintentar</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.activitiesList}>
              {selectedDateActivities.map((act) => (
                <TouchableOpacity
                  key={act.id}
                  style={styles.activityCard}
                  activeOpacity={0.85}
                  onPress={() =>
                    router.push(
                      act.stageId
                        ? ({
                            pathname: '/stage-detail',
                            params: {
                              stageId: String(act.stageId),
                              goalId: String(act.goalId),
                              title: act.stageTitle ?? '',
                            },
                          } as any)
                        : {
                            pathname: '/goal-plan',
                            params: { goalId: String(act.goalId) },
                          },
                    )
                  }
                >
                  <View
                    style={[
                      styles.activityIndicatorBar,
                      act.status === 'completed'
                        ? styles.barCompleted
                        : act.isPaused
                        ? styles.barPaused
                        : act.status === 'overdue' || act.isOverdue
                        ? styles.barOverdue
                        : styles.barPending,
                    ]}
                  />
                  <View style={styles.activityContent}>
                    <Text style={styles.activityTime}>{act.time}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.activityTitle}>{act.title}</Text>
                      <Text style={styles.activitySubtitle}>{act.subtitle}</Text>
                    </View>
                  </View>
                  <Feather name="chevron-right" size={18} color="#627D98" />
                </TouchableOpacity>
              ))}

              {selectedDateActivities.length === 0 && (
                <View style={styles.noActivitiesBox}>
                  <Text style={styles.noActivitiesText}>
                    No hay actividades programadas para este día.
                  </Text>
                  {allActivities.length > 0 && (
                    <Text style={styles.noActivitiesHint}>
                      Toca un día con punto en el calendario para consultar sus actividades.
                    </Text>
                  )}
                </View>
              )}
            </View>
          )}
        </View>

        {/* Banner Sincronizado */}
        <View style={styles.syncBanner}>
          <View style={styles.syncIconBox}>
            <Feather name="calendar" size={18} color="#174A62" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.syncTitle}>
              {loadError ? 'No se pudo sincronizar el calendario' : 'Calendario sincronizado'}
            </Text>
            <Text style={styles.syncSubtitle}>
              {loadError
                ? 'Verifica tu conexión e inténtalo de nuevo.'
                : 'Los cambios de fecha y actividades se reflejan aquí en tiempo real.'}
            </Text>
          </View>
        </View>
      </ScrollView>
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
  todayButton: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D8ECF8',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 12,
  },
  todayButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#174A62',
  },
  monthHeaderRow: {
    marginTop: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  monthTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F2C40',
    letterSpacing: -0.5,
  },
  monthNavButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  navIconButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D8ECF8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  calendarCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#174A62',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    elevation: 2,
  },
  weekDaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 12,
  },
  weekDayLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#94A3B8',
    width: 32,
    textAlign: 'center',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
  },
  dayCell: {
    width: '14.28%',
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
    borderRadius: 12,
  },
  selectedDayCell: {
    backgroundColor: '#174A62',
  },
  dayText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F2C40',
  },
  selectedDayText: {
    color: '#FFFFFF',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 2,
  },
  dotPending: {
    backgroundColor: '#3182CE',
  },
  dotCompleted: {
    backgroundColor: '#319795',
  },
  dotMixed: {
    backgroundColor: '#DD6B20',
  },
  dotPaused: {
    backgroundColor: '#94A3B8',
  },
  dotOverdue: {
    backgroundColor: '#E53E3E',
  },
  selectedDot: {
    backgroundColor: '#90CDF4',
  },
  dotHidden: {
    height: 4,
    marginTop: 2,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 20,
    marginTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 14,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendText: {
    fontSize: 11,
    color: '#627D98',
    fontWeight: '600',
  },
  dayDetailSection: {
    marginTop: 8,
    gap: 8,
  },
  selectedDateTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F2C40',
  },
  activitiesCountText: {
    fontSize: 11,
    color: '#627D98',
    fontWeight: '600',
    marginBottom: 4,
  },
  activitiesList: {
    gap: 10,
  },
  loadErrorBox: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 16,
    paddingHorizontal: 12,
    backgroundColor: '#FFF5F5',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FED7D7',
  },
  loadErrorText: {
    color: '#C53030',
    fontSize: 13,
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: '#174A62',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  activityCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  activityIndicatorBar: {
    width: 4,
    height: 32,
    borderRadius: 2,
  },
  barPending: {
    backgroundColor: '#3182CE',
  },
  barCompleted: {
    backgroundColor: '#319795',
  },
  barPaused: {
    backgroundColor: '#94A3B8',
  },
  barOverdue: {
    backgroundColor: '#E53E3E',
  },
  activityContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 14,
  },
  activityTime: {
    fontSize: 13,
    fontWeight: '800',
    color: '#174A62',
  },
  activityTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F2C40',
  },
  activitySubtitle: {
    fontSize: 11,
    color: '#627D98',
    marginTop: 2,
  },
  noActivitiesBox: {
    paddingVertical: 14,
    alignItems: 'center',
    gap: 4,
  },
  noActivitiesText: {
    textAlign: 'center',
    color: '#627D98',
    fontSize: 13,
    fontWeight: '600',
  },
  noActivitiesHint: {
    textAlign: 'center',
    color: '#829ab1',
    fontSize: 11,
  },
  syncBanner: {
    backgroundColor: '#EBF5FB',
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#D8ECF8',
    marginTop: 8,
  },
  syncIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  syncTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F2C40',
  },
  syncSubtitle: {
    fontSize: 11,
    color: '#627D98',
    marginTop: 2,
  },
});
