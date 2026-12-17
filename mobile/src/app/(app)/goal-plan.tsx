import { Feather } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { Screen } from '@/components/ui/Screen';
import { BackButton } from '@/components/ui/BackButton';
import { AppModal } from '@/components/ui/Modal';
import { useAuth } from '@/contexts/auth-context';
import {
  getGoalById,
  getGoalProgress,
  updateGoalPriority,
  pauseGoal,
  resumeGoal,
  archiveGoal,
  deleteGoal,
  updateGoalDueDate,
  type CreatedGoal,
  type GoalProgress,
} from '@/services/api/goals';
import { getGoalKnowledge, GoalKnowledgeResponse } from '@/services/api/learning';
import { getAvailability, getWeeklyAvailabilityMinutes } from '@/services/api/availability';
import { GoalOverviewCard } from '@/components/features/GoalOverviewCard';
import { GoalStageTimelineCard } from '@/components/features/GoalStageTimelineCard';
import { FlowMascotAvatar } from '@/components/features/FlowMascotAvatar';

export default function GoalPlanScreen() {
  const params = useLocalSearchParams<{
    goalId?: string;
    isNew?: string;
    fromSuccess?: string;
  }>();

  const { token } = useAuth();

  const parsedGoalId = /^\d+$/.test(params.goalId ?? '')
    ? Number(params.goalId)
    : null;
  const goalId = parsedGoalId !== null && parsedGoalId > 0 ? parsedGoalId : null;

  const [goal, setGoal] = useState<CreatedGoal | null>(null);
  const [progress, setProgress] = useState<GoalProgress | null>(null);
  const [knowledge, setKnowledge] = useState<GoalKnowledgeResponse | null>(null);
  const [priority, setPriority] = useState<string>('');
  const [isUpdatingPriority, setIsUpdatingPriority] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [progressError, setProgressError] = useState<string | null>(null);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const [weeklyHours, setWeeklyHours] = useState<number | null>(null);

  // Estado para el menú flotante del Sprint 4 (Pausar, Cambiar fecha, Archivar)
  const [menuVisible, setMenuVisible] = useState(false);
  const [dateModalVisible, setDateModalVisible] = useState(false);
  const [newDueDate, setNewDueDate] = useState('');
  const [isSavingDueDate, setIsSavingDueDate] = useState(false);

  const handleTogglePause = async () => {
    if (!goalId || !token) return;
    setMenuVisible(false);
    try {
      if (progress?.goal_status === 'paused') {
        await resumeGoal(goalId, token);
      } else {
        await pauseGoal(goalId, token);
      }
      const updatedProgress = await getGoalProgress(goalId, token);
      if (updatedProgress) setProgress(updatedProgress);
    } catch (error) {
      Alert.alert(
        'Error',
        error instanceof Error ? error.message : 'No se pudo cambiar el estado del objetivo.',
      );
    }
  };

  const handleArchive = async () => {
    if (!goalId || !token) return;
    setMenuVisible(false);
    try {
      if (progress?.goal_status === 'archived') {
        await resumeGoal(goalId, token);
        const updatedProgress = await getGoalProgress(goalId, token);
        if (updatedProgress) setProgress(updatedProgress);
        Alert.alert('Éxito', 'Objetivo reactivado correctamente.');
      } else {
        await archiveGoal(goalId, token);
        router.replace('/archived-goals' as any);
      }
    } catch (error) {
      Alert.alert(
        'Error',
        error instanceof Error ? error.message : 'No se pudo cambiar el estado del objetivo.',
      );
    }
  };

  const handleConfirmDelete = () => {
    setMenuVisible(false);
    const executeDelete = async () => {
      if (!goalId || !token) return;
      try {
        await deleteGoal(goalId, token);
        router.replace('/(tabs)/home' as any);
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'No se pudo eliminar el objetivo.';
        if (Platform.OS === 'web') {
          window.alert(msg);
        } else {
          Alert.alert('Error', msg);
        }
      }
    };

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('¿Estás seguro de que deseas eliminar este objetivo? Esta acción lo borrará de tu lista y agenda.')) {
        executeDelete();
      }
    } else {
      Alert.alert(
        'Eliminar objetivo',
        '¿Estás seguro de que deseas eliminar este objetivo? Esta acción lo borrará de tu lista y agenda.',
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Eliminar',
            style: 'destructive',
            onPress: executeDelete,
          },
        ],
      );
    }
  };

  const handleSaveDueDate = async () => {
    if (!goalId || !token || !newDueDate.trim() || isSavingDueDate) return;
    setIsSavingDueDate(true);
    try {
      await updateGoalDueDate(goalId, token, newDueDate.trim());
      setDateModalVisible(false);
      const serverGoal = await getGoalById(goalId, token);
      setGoal(serverGoal);
    } catch (error) {
      Alert.alert(
        'Error',
        error instanceof Error ? error.message : 'No se pudo actualizar la fecha límite.',
      );
    } finally {
      setIsSavingDueDate(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!goalId || !token) return undefined;

      getGoalById(goalId, token)
        .then((serverGoal) => {
          if (!active) return;
          setLoadError(null);
          setGoal(serverGoal);
          setPriority(serverGoal.priority ?? '');
        })
        .catch((error: unknown) => {
          if (!active) return;
          setLoadError(
            error instanceof Error ? error.message : 'No se pudo cargar el objetivo.',
          );
        })
        .finally(() => {
          if (active) setIsLoading(false);
        });

      getAvailability(token)
        .then((slots) => {
          if (active) {
            setAvailabilityError(null);
            setWeeklyHours(getWeeklyAvailabilityMinutes(slots) / 60);
          }
        })
        .catch((error: unknown) => {
          if (!active) return;
          setWeeklyHours(null);
          setAvailabilityError(
            error instanceof Error ? error.message : 'No se pudo cargar tu disponibilidad.',
          );
        });

      getGoalProgress(goalId, token)
        .then((value) => {
          if (active) {
            setProgressError(null);
            setProgress(value);
          }
        })
        .catch((error: unknown) => {
          if (!active) return;
          setProgressError(
            error instanceof Error
              ? `No se pudo consultar el progreso: ${error.message}`
              : 'No se pudo consultar el progreso del objetivo.',
          );
        });

      getGoalKnowledge(goalId, token)
        .then((k) => {
          if (active && k) setKnowledge(k);
        })
        .catch(() => {});

      return () => {
        active = false;
      };
    }, [goalId, token]),
  );

  const handleBack = useCallback(() => {
    // Volver atrás desde el plan del objetivo siempre regresa de forma segura a Home
    // evitando bucles con pantallas hijas como seguimiento, métricas o éxito
    router.replace('/(tabs)/home' as any);
  }, []);

  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        handleBack();
        return true;
      };
      const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
      return () => sub.remove();
    }, [handleBack]),
  );

  const handleCyclePriority = async () => {
    if (!goalId || !token || isUpdatingPriority || !priority) return;

    const cycle: Record<string, 'high' | 'medium' | 'low'> = {
      low: 'medium',
      medium: 'high',
      high: 'low',
    };

    const nextPriority = cycle[priority.toLowerCase()];
    if (!nextPriority) return;
    setLoadError(null);
    setIsUpdatingPriority(true);

    try {
      const updatedGoal = await updateGoalPriority(goalId, token, nextPriority);
      setGoal(updatedGoal);
      setPriority(updatedGoal.priority ?? nextPriority);
      const refreshedGoal = await getGoalById(goalId, token);
      setGoal(refreshedGoal);
      setPriority(refreshedGoal.priority ?? '');
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : 'No se pudo actualizar la prioridad.',
      );
    } finally {
      setIsUpdatingPriority(false);
    }
  };

  const isGoalLoading = isLoading && Boolean(goalId && token);
  const displayLoadError =
    loadError ??
    (!goalId || !token
      ? 'No se pudo identificar el objetivo. Abre un objetivo guardado desde el inicio.'
      : null);
  const stages = goal?.stages ?? [];
  const activityCount =
    progress?.total_activities ??
    stages.reduce((count, stage) => count + (stage.activities?.length ?? 0), 0);

  const displayPriority =
    priority.toLowerCase() === 'high'
      ? 'ALTA'
      : priority.toLowerCase() === 'low'
        ? 'BAJA'
        : priority.toLowerCase() === 'medium'
          ? 'MEDIA'
          : '—';
  const weeklyHoursLabel =
    weeklyHours === null
      ? '—'
      : `${Number(weeklyHours.toFixed(2))} H`;

  const knowledgeTopicsTitle =
    knowledge?.topics && knowledge.topics.length > 0
      ? knowledge.topics.map((t) => t.name).slice(0, 3).join(', ')
      : stages && stages.length > 0
      ? stages.map((s) => s.name).slice(0, 3).join(', ')
      : `Fundamentos y habilidades de ${goal?.title || 'tu objetivo'}`;

  const dominantCount = knowledge?.dominant_count ?? 0;
  const totalConcepts = knowledge?.total_concepts ?? (stages.length || 3);
  const knowledgeSubText = `${dominantCount} de ${totalConcepts} temas dominados`;

  return (
    <Screen style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.container}>
          {/* Header Superior con BackButton y Menú de Opciones (Sprint 4) */}
          <View style={styles.topRow}>
            <View style={styles.headerLeftContainer}>
              <BackButton onPress={handleBack} />
              <View style={{ flex: 1 }}>
                <Text style={styles.mainTitle} numberOfLines={1}>Tu Plan Personalizado</Text>
              </View>
            </View>

            <View style={styles.headerRightActions}>
              <TouchableOpacity
                style={styles.optionsButton}
                onPress={() => setMenuVisible(true)}
                activeOpacity={0.8}
                accessibilityLabel="Opciones del objetivo"
              >
                <Feather name="more-horizontal" size={20} color="#174A62" />
              </TouchableOpacity>
              <View style={styles.avatarWrapper}>
                <FlowMascotAvatar />
              </View>
            </View>
          </View>

          {/* Menú Modal de Opciones del Sprint 4 (Pausar, Cambiar fecha, Archivar) */}
          <Modal
            visible={menuVisible}
            transparent={true}
            animationType="fade"
            onRequestClose={() => setMenuVisible(false)}
          >
            <TouchableOpacity 
              style={styles.modalOverlay} 
              activeOpacity={1} 
              onPress={() => setMenuVisible(false)}
            >
              <View style={styles.menuDropdown}>
                <TouchableOpacity 
                  style={styles.menuItem} 
                  onPress={handleTogglePause}
                >
                  <Feather 
                    name={progress?.goal_status === 'paused' ? 'play-circle' : 'pause-circle'} 
                    size={16} 
                    color="#174A62" 
                  />
                  <Text style={styles.menuItemText}>
                    {progress?.goal_status === 'paused' ? 'Reanudar objetivo' : 'Pausar objetivo'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity 
                  style={styles.menuItem} 
                  onPress={() => {
                    setMenuVisible(false);
                    setNewDueDate(goal?.due_date ? goal.due_date.slice(0, 10) : '');
                    setDateModalVisible(true);
                  }}
                >
                  <Feather name="calendar" size={16} color="#174A62" />
                  <Text style={styles.menuItemText}>Cambiar fecha límite</Text>
                </TouchableOpacity>

                <TouchableOpacity 
                  style={[styles.menuItem, progress?.goal_status === 'archived' ? null : styles.menuItemDanger]} 
                  onPress={handleArchive}
                >
                  <Feather 
                    name={progress?.goal_status === 'archived' ? 'rotate-ccw' : 'archive'} 
                    size={16} 
                    color={progress?.goal_status === 'archived' ? '#174A62' : '#C53030'} 
                  />
                  <Text style={[styles.menuItemText, progress?.goal_status === 'archived' ? null : styles.menuItemTextDanger]}>
                    {progress?.goal_status === 'archived' ? 'Reactivar objetivo' : 'Archivar objetivo'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity 
                  style={[styles.menuItem, styles.menuItemDanger]} 
                  onPress={handleConfirmDelete}
                >
                  <Feather name="trash-2" size={16} color="#DC2626" />
                  <Text style={[styles.menuItemText, styles.menuItemTextDanger]}>Eliminar objetivo</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          </Modal>

          {/* Modal Cambiar Fecha Límite (HU-34) */}
          <AppModal
            visible={dateModalVisible}
            onClose={() => setDateModalVisible(false)}
            title="Cambiar fecha límite"
            category="OBJETIVO"
            primaryButtonText={isSavingDueDate ? 'Guardando...' : 'Guardar'}
            onPrimaryAction={handleSaveDueDate}
          >
            <View style={{ gap: 10, paddingVertical: 8 }}>
              <Text style={{ fontSize: 13, color: '#627D98' }}>
                Ingresa la nueva fecha límite en formato AAAA-MM-DD:
              </Text>
              <TextInput
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: '#CBD5E1',
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  fontSize: 14,
                  color: '#0F2C40',
                }}
                placeholder="2026-12-31"
                placeholderTextColor="#94A3B8"
                value={newDueDate}
                onChangeText={setNewDueDate}
                autoCapitalize="none"
              />
            </View>
          </AppModal>

          {/* Tarjeta Principal del Objetivo */}
          <GoalOverviewCard
            title={goal?.title}
            dueDate={goal?.due_date}
            isLoading={isGoalLoading}
          />

          <TouchableOpacity
            style={styles.scheduleAccessCard}
            activeOpacity={0.85}
            disabled={!goalId}
            accessibilityRole="button"
            accessibilityLabel={`Preguntar a Flow sobre ${goal?.title ?? 'tu meta'}`}
            onPress={() =>
              goalId &&
              router.push({
                pathname: '/goal-chat',
                params: { goalId: String(goalId) },
              } as any)
            }
          >
            <View style={styles.scheduleCardLeft}>
              <View style={styles.calendarIconBox}>
                <Feather name="message-circle" size={18} color="#174A62" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.scheduleCardTag}>ACOMPAÑAMIENTO PERSONALIZADO</Text>
                <Text style={styles.scheduleCardTitle}>Preguntar a Flow</Text>
                <Text style={styles.scheduleCardSub}>Resuelve dudas sobre tu meta</Text>
              </View>
            </View>
            <Feather name="arrow-right" size={18} color="#174A62" />
          </TouchableOpacity>

          {progress?.goal_status === 'paused' ? (
            <View style={styles.pausedBanner}>
              <Feather name="pause-circle" size={18} color="#92400E" />
              <Text style={styles.pausedText}>
                Objetivo en pausa: no envía recordatorios. Puedes reanudarlo en el menú de opciones.
              </Text>
            </View>
          ) : null}

          {/* 3 Mini Tarjetas de Métricas (Interactivas) */}
          <View style={styles.metricsRow}>
            <TouchableOpacity
              style={styles.miniMetricCard}
              onPress={handleCyclePriority}
              disabled={!goal || !priority || isUpdatingPriority}
              activeOpacity={0.8}
            >
              {isUpdatingPriority ? (
                <ActivityIndicator size="small" color="#174A62" />
              ) : (
                <Text style={styles.miniMetricValue}>{displayPriority}</Text>
              )}
              <Text style={styles.miniMetricLabel}>Prioridad (toca)</Text>
            </TouchableOpacity>

            <View style={styles.miniMetricCard}>
              <Text style={styles.miniMetricValue}>
                {weeklyHoursLabel}
              </Text>
              <Text style={styles.miniMetricLabel}>Por semana</Text>
            </View>

            <View style={styles.miniMetricCard}>
              <Text style={styles.miniMetricValue}>
                {progress ? `${progress.progress_percentage}%` : '—'}
              </Text>
              <Text style={styles.miniMetricLabel}>Progreso</Text>
            </View>
          </View>

          {/* Tarjeta de Acceso a Conocimientos para tu Objetivo (Sprint 5) */}
          <TouchableOpacity
            style={styles.scheduleAccessCard}
            activeOpacity={0.85}
            onPress={() =>
              router.navigate({
                pathname: '/(tabs)/learning',
                params: { goalId: goalId ? String(goalId) : '' },
              } as any)
            }
          >
            <View style={styles.scheduleCardLeft}>
              <View style={styles.calendarIconBox}>
                <Feather name="book-open" size={18} color="#174A62" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.scheduleCardTag}>CONOCIMIENTOS PARA TU OBJETIVO</Text>
                <Text style={styles.scheduleCardTitle} numberOfLines={1}>{knowledgeTopicsTitle}</Text>
                <Text style={styles.scheduleCardSub}>{knowledgeSubText}</Text>
              </View>
            </View>
            <Feather name="arrow-right" size={18} color="#174A62" />
          </TouchableOpacity>

          {/* Resumen de conteo */}
          <View style={styles.summaryRow}>
            <Text style={styles.summaryText}>
              <Text style={styles.summaryBold}>{stages.length}</Text> etapas
            </Text>
            <Text style={styles.summaryDot}>•</Text>
            <Text style={styles.summaryText}>
              <Text style={styles.summaryBold}>{activityCount}</Text> actividades
            </Text>
            <Text style={styles.summaryDot}>•</Text>
            <Text style={styles.summaryText}>
              <Text style={styles.summaryBold}>
                {progress ? `${progress.completed_activities} listas` : '— listas'}
              </Text>
            </Text>
          </View>

          {/* Tarjeta de Acceso a la Agenda Adaptada */}
          <TouchableOpacity
            style={styles.scheduleAccessCard}
            activeOpacity={0.85}
            onPress={() =>
              router.navigate({
                pathname: '/schedule',
                params: {
                  goalId: goalId ? String(goalId) : '',
                },
              } as any)
            }
          >
            <View style={styles.scheduleCardLeft}>
              <View style={styles.calendarIconBox}>
                <Feather name="calendar" size={18} color="#174A62" />
              </View>
              <View>
                <Text style={styles.scheduleCardTag}>PLAN ADAPTADO A TU DISPONIBILIDAD</Text>
                <Text style={styles.scheduleCardTitle}>Ver agenda de esta semana</Text>
              </View>
            </View>
            <Feather name="arrow-right" size={18} color="#174A62" />
          </TouchableOpacity>

          {/* Tarjeta de Acceso al Calendario General (Sprint 4 - HU-50) */}
          <TouchableOpacity
            style={styles.scheduleAccessCard}
            activeOpacity={0.85}
            onPress={() => router.navigate('/(tabs)/calendar' as any)}
          >
            <View style={styles.scheduleCardLeft}>
              <View style={[styles.calendarIconBox, { backgroundColor: '#E2EEF1' }]}>
                <Feather name="calendar" size={18} color="#174A62" />
              </View>
              <View>
                <Text style={styles.scheduleCardTag}>PLANIFICACIÓN ACTUALIZADA</Text>
                <Text style={styles.scheduleCardTitle}>Consultar en calendario</Text>
              </View>
            </View>
            <Feather name="arrow-right" size={18} color="#174A62" />
          </TouchableOpacity>

          {/* Tarjeta de Acceso a Seguimiento y Métricas */}
          <TouchableOpacity
            style={styles.scheduleAccessCard}
            activeOpacity={0.85}
            onPress={() =>
              router.push({
                pathname: '/progress-analytics',
                params: {
                  goalId: goalId ? String(goalId) : '',
                },
              } as any)
            }
          >
            <View style={styles.scheduleCardLeft}>
              <View style={[styles.calendarIconBox, { backgroundColor: '#E2EEF1' }]}>
                <Feather name="trending-up" size={18} color="#174A62" />
              </View>
              <View>
                <Text style={styles.scheduleCardTag}>SEGUIMIENTO Y RITMO</Text>
                <Text style={styles.scheduleCardTitle}>Ver progreso y estadísticas</Text>
              </View>
            </View>
            <Feather name="arrow-right" size={18} color="#174A62" />
          </TouchableOpacity>

          {/* Timeline de Etapas */}
          {isGoalLoading ? (
            <ActivityIndicator size="small" color="#174A62" />
          ) : null}
          {displayLoadError ? <Text style={styles.errorText}>{displayLoadError}</Text> : null}
          {availabilityError ? (
            <Text style={styles.errorText}>
              No se pudo consultar la disponibilidad semanal: {availabilityError}
            </Text>
          ) : null}
          {progressError ? <Text style={styles.errorText}>{progressError}</Text> : null}
          {!isGoalLoading && goal && stages.length === 0 ? (
            <Text style={styles.emptyText}>Este objetivo todavía no tiene etapas disponibles.</Text>
          ) : null}
          <View style={styles.timelineContainer}>
            <View style={styles.timelineLine} />
            {stages.map((stage, index) => (
              <GoalStageTimelineCard
                key={stage.stage_id}
                stage={stage}
                index={index}
                onPress={() =>
                  router.push({
                    pathname: '/stage-detail',
                    params: {
                      stageId: String(stage.stage_id),
                      goalId: goalId ? String(goalId) : '',
                      title: stage.name,
                      description: stage.description ?? '',
                    },
                  } as any)
                }
              />
            ))}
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
    paddingVertical: 24,
    paddingBottom: 40,
  },
  container: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    gap: 14,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  headerLeftContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  optionsButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#174A62',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    elevation: 1,
  },
  pausedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFBEB',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  pausedText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#92400E',
  },
  mainTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F2C40',
    letterSpacing: -0.5,
  },
  avatarWrapper: {
    alignItems: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.2)',
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    paddingTop: 80,
    paddingRight: 20,
  },
  menuDropdown: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 8,
    width: 200,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    elevation: 5,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  menuItemDanger: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  menuItemText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F2C40',
  },
  menuItemTextDanger: {
    color: '#C53030',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  miniMetricCard: {
    flex: 1,
    backgroundColor: '#EBF5FB',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D8ECF8',
  },
  miniMetricValue: {
    fontSize: 13,
    fontWeight: '800',
    color: '#174A62',
    marginBottom: 2,
  },
  miniMetricLabel: {
    fontSize: 10,
    color: '#627D98',
    fontWeight: '600',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginVertical: 2,
  },
  summaryText: {
    fontSize: 12,
    color: '#627D98',
  },
  summaryBold: {
    fontWeight: '800',
    color: '#0F2C40',
  },
  summaryDot: {
    color: '#94A3B8',
  },
  scheduleAccessCard: {
    backgroundColor: '#EBF5FB',
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#D8ECF8',
  },
  scheduleCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  calendarIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scheduleCardTag: {
    fontSize: 9,
    fontWeight: '800',
    color: '#174A62',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  scheduleCardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F2C40',
  },
  scheduleCardSub: {
    fontSize: 11,
    color: '#627D98',
    marginTop: 1,
  },
  timelineContainer: {
    position: 'relative',
    gap: 12,
    paddingLeft: 8,
  },
  timelineLine: {
    position: 'absolute',
    left: 28,
    top: 20,
    bottom: 20,
    width: 2,
    backgroundColor: '#CBD5E1',
  },
  errorText: {
    color: '#C53030',
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
  },
  emptyText: {
    color: '#627D98',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    paddingVertical: 16,
  },
});