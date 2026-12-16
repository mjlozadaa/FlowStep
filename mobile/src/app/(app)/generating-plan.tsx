import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { BrandHeader } from '@/components/ui/BrandHeader';
import { Screen } from '@/components/ui/Screen';
import { useAuth } from '@/contexts/auth-context';
import {
  getAvailability,
  getAvailabilityPreferences,
  saveBulkAvailability,
  type AvailabilitySlot,
} from '@/services/api/availability';
import { createGoal, type CreatedGoal } from '@/services/api/goals';
import { FlowThinkingMascot } from '@/components/features/FlowThinkingMascot';

const STEPS = [
  'Analizando tu objetivo y prioridad...',
  'Evaluando tus días y horarios disponibles...',
  'Distribuyendo las sesiones de estudio...',
  '¡Tu plan personalizado está listo!',
];

export default function GeneratingPlanScreen() {
  const params = useLocalSearchParams<{
    title?: string;
    description?: string;
    priority?: string;
    targetDate?: string;
    availabilities?: string;
    sessionDurationMinutes?: string;
  }>();

  const { token } = useAuth();
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const hasTriggered = useRef(false);

  const startPlanGeneration = useCallback(async () => {
    setErrorMessage(null);

    const goalTitle = (params.title || '').trim();
    const goalDescription = (params.description || '').trim();
    const dueDate = params.targetDate?.trim() || undefined;
    if (!token) {
      setErrorMessage('Inicia sesión para guardar tu disponibilidad y crear el plan.');
      return;
    }
    if (!goalTitle || !goalDescription) {
      setErrorMessage('Falta el objetivo o su descripción. Vuelve al formulario e inténtalo de nuevo.');
      return;
    }

    const priorityMap: Record<string, 'high' | 'medium' | 'low'> = {
      alta: 'high',
      high: 'high',
      baja: 'low',
      low: 'low',
      media: 'medium',
      medium: 'medium',
    };
    const mappedPriority = priorityMap[params.priority || 'media'] || 'medium';

    try {
      setCurrentStepIndex(0);
      if (!params.availabilities) {
        throw new Error('No se recibieron los horarios seleccionados.');
      }
      let parsedAvailabilities: unknown;
      try {
        parsedAvailabilities = JSON.parse(params.availabilities);
      } catch {
        throw new Error('Los horarios seleccionados no tienen un formato válido.');
      }
      if (
        !Array.isArray(parsedAvailabilities) ||
        parsedAvailabilities.length === 0 ||
        !parsedAvailabilities.every(
          (slot): slot is AvailabilitySlot =>
            typeof slot === 'object' &&
            slot !== null &&
            typeof slot.day_of_week === 'string' &&
            [
              'monday',
              'tuesday',
              'wednesday',
              'thursday',
              'friday',
              'saturday',
              'sunday',
            ].includes(slot.day_of_week) &&
            typeof slot.start_time === 'string' &&
            typeof slot.end_time === 'string',
        )
      ) {
        throw new Error('Selecciona al menos un horario válido antes de continuar.');
      }
      const slots = parsedAvailabilities as AvailabilitySlot[];
      const sessionDurationMinutes = Number(params.sessionDurationMinutes);
      if (![30, 60, 120].includes(sessionDurationMinutes)) {
        throw new Error('Selecciona una duración de sesión válida.');
      }

      setCurrentStepIndex(1);
      await saveBulkAvailability(
        token,
        slots,
        sessionDurationMinutes as 30 | 60 | 120,
      );
      const persistedAvailability = await getAvailability(token);
      if (persistedAvailability.length === 0) {
        throw new Error('La API no devolvió la disponibilidad después de guardarla.');
      }
      const persistedPreferences = await getAvailabilityPreferences(token);
      if (persistedPreferences.session_duration_minutes !== sessionDurationMinutes) {
        throw new Error('La API no confirmó la duración de sesión guardada.');
      }

      setCurrentStepIndex(2);

      const createdGoal: CreatedGoal = await createGoal(token, {
        title: goalTitle,
        user_description: goalDescription,
        priority: mappedPriority,
        due_date: dueDate,
      });

      setCurrentStepIndex(3);
      router.replace({
        pathname: '/goal-plan',
        params: {
          goalId: String(createdGoal.goal_id),
          title: createdGoal.title,
          targetDate: createdGoal.due_date ?? '',
          priority: createdGoal.priority ?? mappedPriority,
          isNew: '1',
        },
      });
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'No se pudo guardar la disponibilidad o crear el plan.';
      setErrorMessage(msg);
    }
  }, [
    params.availabilities,
    params.description,
    params.priority,
    params.sessionDurationMinutes,
    params.targetDate,
    params.title,
    token,
  ]);

  useEffect(() => {
    if (!hasTriggered.current) {
      hasTriggered.current = true;
      startPlanGeneration();
    }
  }, [startPlanGeneration]);

  const handleRetry = () => {
    setIsRetrying(true);
    startPlanGeneration().finally(() => setIsRetrying(false));
  };

  return (
    <Screen style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.container}>
          <View style={styles.topRow}>
            <BrandHeader showTagline={false} />
          </View>

          {/* Mascota con Animación de Pensamiento */}
          <View style={styles.avatarContainer}>
            <FlowThinkingMascot />
          </View>

          <View style={styles.titleSection}>
            <Text style={styles.badge}>FLOW ESTÁ PENSANDO</Text>
            <Text style={styles.mainTitle}>Estamos creando tu plan personalizado</Text>
            <Text style={styles.subtitle}>
              Analizando tu objetivo y organizando los conocimientos y actividades que necesitas.
            </Text>
          </View>

          {/* Tarjeta de progreso */}
          <View style={styles.card}>
            <View style={styles.stepsList}>
              {STEPS.map((step, index) => {
                const isCompleted = index < currentStepIndex;
                const isCurrent = index === currentStepIndex && !errorMessage;

                return (
                  <View key={index} style={styles.stepRow}>
                    <View
                      style={[
                        styles.stepDot,
                        isCompleted && styles.stepDotCompleted,
                        isCurrent && styles.stepDotCurrent,
                      ]}
                    >
                      {isCompleted ? (
                        <Feather name="check" size={12} color="#FFFFFF" />
                      ) : isCurrent ? (
                        <ActivityIndicator size="small" color="#174A62" />
                      ) : null}
                    </View>
                    <Text
                      style={[
                        styles.stepText,
                        isCurrent && styles.stepTextCurrent,
                        isCompleted && styles.stepTextCompleted,
                      ]}
                    >
                      {step}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>

          {errorMessage ? (
            <View style={styles.errorBox}>
              <Feather name="alert-circle" size={18} color="#D97A7A" />
              <Text style={styles.errorText}>{errorMessage}</Text>
              <View style={styles.errorButtonsRow}>
                <TouchableOpacity
                  style={styles.retryBtn}
                  onPress={handleRetry}
                  disabled={isRetrying}
                >
                  <Text style={styles.retryBtnText}>
                    {isRetrying ? 'Reintentando...' : 'Reintentar'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.infoBanner}>
              <Feather name="star" size={18} color="#174A62" style={styles.bannerIcon} />
              <View style={styles.bannerTextContainer}>
                <Text style={styles.bannerTitle}>Guardando tu plan</Text>
                <Text style={styles.bannerSubtitle}>
                  Se guarda tu disponibilidad antes de crear el objetivo.
                </Text>
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingVertical: 24,
    justifyContent: 'center',
  },
  container: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    gap: 20,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 8,
  },
  avatarContainer: {
    alignItems: 'center',
    marginVertical: 4,
  },
  titleSection: {
    alignItems: 'center',
    marginBottom: 4,
  },
  badge: {
    fontSize: 11,
    fontWeight: '800',
    color: '#174A62',
    letterSpacing: 1.2,
    marginBottom: 6,
    textAlign: 'center',
  },
  mainTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F2C40',
    marginBottom: 6,
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    color: '#627D98',
    textAlign: 'center',
    lineHeight: 19,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    shadowColor: '#174A62',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    elevation: 4,
  },
  stepsList: {
    gap: 16,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepDotCompleted: {
    backgroundColor: '#174A62',
  },
  stepDotCurrent: {
    backgroundColor: '#D8ECF8',
    borderWidth: 2,
    borderColor: '#174A62',
  },
  stepText: {
    fontSize: 14,
    color: '#94A3B8',
    fontWeight: '600',
  },
  stepTextCurrent: {
    color: '#0F2C40',
    fontWeight: '800',
  },
  stepTextCompleted: {
    color: '#627D98',
    textDecorationLine: 'line-through',
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EBF5FB',
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  bannerIcon: {
    marginTop: 2,
  },
  bannerTextContainer: {
    flex: 1,
  },
  bannerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F2C40',
  },
  bannerSubtitle: {
    fontSize: 12,
    color: '#627D98',
    marginTop: 2,
  },
  errorBox: {
    backgroundColor: '#FFF5F5',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#FED7D7',
    padding: 16,
    alignItems: 'center',
    gap: 10,
  },
  errorText: {
    fontSize: 13,
    color: '#C53030',
    textAlign: 'center',
  },
  errorButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  retryBtn: {
    backgroundColor: '#174A62',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
});