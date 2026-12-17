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
import { StreakPill } from '@/components/features/achievements/StreakPill';
import { BrandHeader } from '@/components/ui/BrandHeader';
import { FlowMascotAvatar } from '@/components/features/FlowMascotAvatar';
import { Colors } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import {
  getGoalsOverview,
  getDelayAlerts,
  getWeeklySummary,
  type GoalOverviewItem,
  type DelayAlert,
  type WeeklySummaryData,
} from '@/services/api/goals';
import {
  getPersonalizedRecommendations,
  type RecommendationDiagnostic,
} from '@/services/api/recommendations';

const PRIORITY_ORDER: Record<string, number> = { high: 3, medium: 2, low: 1 };

export default function HomeScreen() {
  const { user, token } = useAuth();
  
  const [goals, setGoals] = useState<GoalOverviewItem[]>([]);
  const [alerts, setAlerts] = useState<DelayAlert[]>([]);
  const [weeklySummary, setWeeklySummary] = useState<WeeklySummaryData | null>(null);
  const [personalizedRec, setPersonalizedRec] = useState<RecommendationDiagnostic | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [prioritySort, setPrioritySort] = useState<'default' | 'high_first' | 'low_first'>('default');

  const loadData = useCallback(async () => {
    if (!token) {
      setLoadError('Inicia sesión para cargar tus objetivos.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    // Los complementos se cargan aparte: si uno falla o tarda, los objetivos se muestran igual.
    getDelayAlerts(token).then(setAlerts).catch(() => setAlerts([]));
    getWeeklySummary(token)
      .then((data) => setWeeklySummary(data ?? null))
      .catch(() => setWeeklySummary(null));
    getPersonalizedRecommendations(token)
      .then(setPersonalizedRec)
      .catch(() => setPersonalizedRec(null));

    try {
      setGoals(await getGoalsOverview(token));
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : 'No se pudieron cargar tus datos. Inténtalo de nuevo.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const displayName = user?.name ? user.name.split(' ')[0] : 'Lucía';
  const initials = user?.name 
    ? user.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) 
    : 'LM';

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'BUENOS DÍAS' : hour < 19 ? 'BUENAS TARDES' : 'BUENAS NOCHES';

  // Solo con retraso: el backend prioriza el objetivo atrasado y marca como 'info' el que va al día.
  const showRecommendation = Boolean(
    personalizedRec && personalizedRec.goal_id > 0 && personalizedRec.alert_level !== 'info',
  );

  const handleTogglePriority = () => {
    setPrioritySort((prev) => {
      if (prev === 'default') return 'high_first';
      if (prev === 'high_first') return 'low_first';
      return 'default';
    });
  };

  // Filtrar objetivos activos (excluir archivados y completados de la lista principal)
  const activeGoals = useMemo(() => {
    return goals.filter(
      // Uno en pausa se muestra aunque esté al 100 %: no pasa a "Completados" hasta reanudarlo.
      (g) =>
        g.status !== 'archived' &&
        g.status !== 'completed' &&
        (g.status === 'paused' || Number(g.progress_percentage || 0) < 100),
    );
  }, [goals]);

  const displayedGoals = useMemo(() => {
    const list = [...activeGoals];
    if (prioritySort === 'high_first') {
      return list.sort((a, b) => {
        const pA = PRIORITY_ORDER[a.priority?.toLowerCase() || ''] || 0;
        const pB = PRIORITY_ORDER[b.priority?.toLowerCase() || ''] || 0;
        return pB - pA;
      });
    }
    if (prioritySort === 'low_first') {
      return list.sort((a, b) => {
        const pA = PRIORITY_ORDER[a.priority?.toLowerCase() || ''] || 0;
        const pB = PRIORITY_ORDER[b.priority?.toLowerCase() || ''] || 0;
        return pA - pB;
      });
    }
    return list;
  }, [activeGoals, prioritySort]);

  const getPriorityLabel = (priority?: string) => {
    const p = priority?.toLowerCase();
    if (p === 'high') return 'ALTA';
    if (p === 'medium') return 'MEDIA';
    if (p === 'low') return 'BAJA';
    return 'MEDIA';
  };

  const getStatusLabel = (status?: string) => {
    if (status === 'paused') return 'En pausa';
    if (status === 'completed') return 'Completado';
    if (status === 'archived') return 'Archivado';
    return 'En curso';
  };

  return (
    <Screen style={styles.screen}>
      {/* Blob superior orgánico tipo esquina */}
      <View style={styles.headerBlob} />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Cabecera superior con navegación al Perfil/Preferencias */}
        <View style={styles.topHeader}>
          <BrandHeader showTagline={false} />
          <StreakPill />
          <TouchableOpacity 
            style={styles.profileBadge}
            activeOpacity={0.8}
            onPress={() => router.navigate('/(tabs)/preferences' as any)}
          >
            <Text style={styles.profileInitials}>{initials}</Text>
          </TouchableOpacity>
        </View>

        {/* Saludo, Título y Mascota */}
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greetingText}>{greeting}, {displayName.toUpperCase()}</Text>
            <Text style={styles.mainTitle}>Tus objetivos</Text>
          </View>
          <View style={styles.mascotContainer}>
            <FlowMascotAvatar />
          </View>
        </View>

        {/* Alerta de Retraso (HU-25) */}
        {alerts.length > 0 && (
          <TouchableOpacity 
            style={styles.alertBanner} 
            activeOpacity={0.85}
            onPress={() =>
              router.push({
                pathname: '/progress-analytics',
                params: { goalId: String(alerts[0].goal_id) },
              } as any)
            }
          >
            <View style={styles.alertIconBox}>
              <Feather name="alert-circle" size={18} color="#FFFFFF" />
            </View>
            <View style={styles.alertTextContent}>
              <Text style={styles.alertTitle}>Una actividad necesita tu atención</Text>
              <Text style={styles.alertSubtitle}>{alerts[0].alert_message}</Text>
            </View>
            <Feather name="chevron-right" size={18} color="#7B341E" />
          </TouchableOpacity>
        )}

        {/* Sección Objetivos Activos con botones y Selector de Prioridad */}
        <View style={styles.sectionHeaderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionCounter}>
              {activeGoals.length} {activeGoals.length === 1 ? 'activo' : 'activos'}
            </Text>
          </View>

          <View style={styles.actionsRow}>
            <TouchableOpacity 
              style={[styles.filterBtn, prioritySort !== 'default' && styles.filterBtnActive]} 
              activeOpacity={0.8}
              onPress={handleTogglePriority}
            >
              <Feather 
                name={prioritySort === 'low_first' ? 'arrow-up' : 'sliders'} 
                size={12} 
                color={prioritySort !== 'default' ? '#FFFFFF' : '#174A62'} 
                style={{ marginRight: 4 }} 
              />
              <Text style={[styles.filterBtnText, prioritySort !== 'default' && styles.filterBtnTextActive]}>
                {prioritySort === 'high_first'
                  ? 'Alta primero'
                  : prioritySort === 'low_first'
                  ? 'Baja primero'
                  : 'Prioridad'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.addGoalBtn}
              onPress={() => router.push('/create-goal' as any)}
              activeOpacity={0.8}
            >
              <Feather name="plus" size={14} color="#FFFFFF" />
              <Text style={styles.addGoalText}>Nuevo</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Lista de Tarjetas de Objetivos */}
        <View style={styles.goalsList}>
          {loadError ? (
            <View style={styles.loadErrorBox}>
              <Text style={styles.loadErrorText}>{loadError}</Text>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={() => void loadData()}
                disabled={isLoading}
              >
                <Text style={styles.retryButtonText}>
                  {isLoading ? 'Reintentando...' : 'Reintentar'}
                </Text>
              </TouchableOpacity>
            </View>
          ) : isLoading && goals.length === 0 ? (
            <ActivityIndicator size="small" color="#174A62" style={{ marginVertical: 20 }} />
          ) : displayedGoals.length === 0 ? (
            <Text style={styles.emptyGoalsText}>No tienes objetivos activos en este momento.</Text>
          ) : (
            displayedGoals.map((item: GoalOverviewItem) => {
              const priorityLabel = getPriorityLabel(item.priority);
              const progressPct = Math.round(item.progress_percentage || 0);
              return (
                <TouchableOpacity
                  key={item.goal_id}
                  style={styles.goalCard}
                  activeOpacity={0.9}
                  onPress={() =>
                    router.push({
                      pathname: '/goal-plan',
                      params: { goalId: String(item.goal_id), title: item.title },
                    } as any)
                  }
                >
                  <View style={styles.goalCardTopRow}>
                    <View style={[
                      styles.priorityBadge,
                      priorityLabel === 'ALTA' && styles.priorityHigh,
                      priorityLabel === 'MEDIA' && styles.priorityMedium,
                      priorityLabel === 'BAJA' && styles.priorityLow,
                    ]}>
                      <Text style={[
                        styles.priorityText,
                        priorityLabel === 'ALTA' && styles.priorityHighText,
                      ]}>{priorityLabel}</Text>
                    </View>
                    <Text style={styles.statusText}>{getStatusLabel(item.status)}</Text>
                  </View>

                  <Text style={styles.goalTitle}>{item.title}</Text>

                  <View style={styles.progressBarBg}>
                    <View style={[styles.progressBarFill, { width: `${progressPct}%` }]} />
                  </View>

                  <View style={styles.goalCardFooter}>
                    <Text style={styles.goalFooterText}>
                      {item.completed_activities || 0} de {item.total_activities || 0} actividades
                    </Text>
                    <View style={styles.goalFooterRight}>
                      <Text style={styles.progressPercentText}>{progressPct}%</Text>
                      <Feather name="arrow-right" size={16} color="#174A62" style={{ marginLeft: 6 }} />
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </View>

        {/* Tarjeta de Recomendación Personalizada (Sprint 5) */}
        {showRecommendation && personalizedRec ? (
          <TouchableOpacity
            style={styles.recommendationCard}
            activeOpacity={0.9}
            onPress={() =>
              router.push({
                pathname: '/recommendation',
                params: {
                  goalId: String(personalizedRec.goal_id),
                  goalTitle: personalizedRec.goal_title,
                  activityTitle: personalizedRec.activity_title,
                },
              } as any)
            }
          >
            <View style={styles.recommendationContent}>
              <View style={styles.recommendationIconBox}>
                <Feather name="zap" size={20} color="#174A62" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.recommendationTag}>RECOMENDACIÓN PERSONALIZADA</Text>
                <Text style={styles.recommendationTitle}>
                  {personalizedRec.alert_message || 'Revisa las sugerencias para tu plan'}
                </Text>
                {personalizedRec.solution_focus ? (
                  <Text style={styles.recommendationSubtitle}>
                    Solución sugerida: {personalizedRec.solution_focus}
                  </Text>
                ) : null}
              </View>
              <Feather name="chevron-right" size={20} color="#174A62" />
            </View>
          </TouchableOpacity>
        ) : null}

        {/* Banner Resumen Semanal */}
        <TouchableOpacity
          style={styles.weeklySummaryCard}
          activeOpacity={0.9}
          onPress={() => router.push('/weekly-summary' as any)}
        >
          <View style={styles.weeklySummaryContent}>
            <View style={styles.weeklyIconBox}>
              <Feather name="bar-chart-2" size={20} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.weeklyTag}>RESUMEN SEMANAL</Text>
              <Text style={styles.weeklyTitle}>
                {weeklySummary
                  ? `Esta semana completaste ${weeklySummary.completedCount} actividades`
                  : 'Consulta tu resumen semanal'}
              </Text>
            </View>
            <Feather name="chevron-right" size={20} color="#FFFFFF" />
          </View>
        </TouchableOpacity>

      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: '#FAF6F0',
    flex: 1,
  },
  headerBlob: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: '85%',
    height: 180,
    backgroundColor: '#D8ECF8',
    borderBottomLeftRadius: 160,
    opacity: 0.55,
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
  profileBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#174A62',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileInitials: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 4,
  },
  greetingText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#174A62',
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  mainTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#0F2C40',
    letterSpacing: -0.5,
    marginBottom: 2,
  },
  mascotContainer: {
    marginLeft: 8,
    marginTop: 4,
  },
  alertBanner: {
    backgroundColor: '#FDEEE9',
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F8D7CD',
    gap: 12,
  },
  alertIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#D97706',
    justifyContent: 'center',
    alignItems: 'center',
  },
  alertTextContent: {
    flex: 1,
  },
  alertTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#7B341E',
  },
  alertSubtitle: {
    fontSize: 11,
    color: '#9C4221',
    marginTop: 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  sectionCounter: {
    fontSize: 11,
    color: '#627D98',
    fontWeight: '600',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EBF5FB',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D8ECF8',
  },
  filterBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#174A62',
  },
  addGoalBtn: {
    backgroundColor: Colors.light.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    shadowColor: '#174A62',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    elevation: 2,
  },
  addGoalText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  goalsList: {
    gap: 12,
  },
  loadErrorBox: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 20,
    paddingHorizontal: 16,
    backgroundColor: '#FFF5F5',
    borderRadius: 16,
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
  goalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#174A62',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    elevation: 2,
    gap: 10,
  },
  goalCardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  priorityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#EDF2F7',
  },
  priorityHigh: {
    backgroundColor: '#FEE2E2',
  },
  priorityMedium: {
    backgroundColor: '#FEF3C7',
  },
  priorityLow: {
    backgroundColor: '#E2E8F0',
  },
  priorityText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#4A5568',
    letterSpacing: 0.5,
  },
  priorityHighText: {
    color: '#991B1B',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#627D98',
  },
  goalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F2C40',
  },
  progressBarBg: {
    height: 6,
    backgroundColor: '#EDF2F7',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#174A62',
    borderRadius: 3,
  },
  goalCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  goalFooterText: {
    fontSize: 11,
    color: '#627D98',
  },
  goalFooterRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  progressPercentText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#174A62',
  },
  recommendationCard: {
    backgroundColor: '#EBF5FB',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1.5,
    borderColor: '#D8ECF8',
    shadowColor: '#174A62',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    elevation: 2,
  },
  recommendationContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  recommendationIconBox: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#D8ECF8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  recommendationTag: {
    fontSize: 9,
    fontWeight: '800',
    color: '#174A62',
    letterSpacing: 1,
    marginBottom: 2,
  },
  recommendationTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F2C40',
    marginBottom: 2,
  },
  recommendationSubtitle: {
    fontSize: 11,
    color: '#627D98',
  },
  weeklySummaryCard: {
    backgroundColor: '#174A62',
    borderRadius: 20,
    padding: 18,
    shadowColor: '#174A62',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    elevation: 4,
  },
  weeklySummaryContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  weeklyIconBox: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  weeklyTag: {
    fontSize: 9,
    fontWeight: '800',
    color: '#9FB3C8',
    letterSpacing: 1,
    marginBottom: 2,
  },
  weeklyTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  filterBtnActive: {
    backgroundColor: '#174A62',
    borderColor: '#174A62',
  },
  filterBtnTextActive: {
    color: '#FFFFFF',
  },
  emptyGoalsText: {
    fontSize: 13,
    color: '#627D98',
    textAlign: 'center',
    marginVertical: 24,
  },
});