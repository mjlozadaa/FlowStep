import { Feather } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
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
  applyReplanAlternative,
  getReplanAlternatives,
  rejectReplanAlternative,
  ReplanAlternativesResponse,
} from '@/services/api/recommendations';

type ProposalType = 'balanced' | 'learning' | 'time';

const BADGES = {
  balanced: { label: 'RECOMENDADA', box: 'badgeRecommended', text: 'badgeRecommendedText' },
  learning: { label: 'MÁS APOYO', box: 'badgeSupport', text: 'badgeSupportText' },
  time: { label: 'MÁS PLAZO', box: 'badgeLight', text: 'badgeLightText' },
} as const;

export default function AlternativesScreen() {
  const { token } = useAuth();
  const params = useLocalSearchParams<{ goalId?: string }>();
  const [selectedProposal, setSelectedProposal] = useState<ProposalType>('balanced');
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [alternativesData, setAlternativesData] = useState<ReplanAlternativesResponse | null>(null);
  const [requestVersion, setRequestVersion] = useState(0);

  const goalIdNum = params.goalId ? Number(params.goalId) : 1;

  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const res = await getReplanAlternatives(goalIdNum, token);
        if (isMounted && res) {
          setAlternativesData(res);
        }
      } catch (err) {
        console.warn('No se pudieron obtener alternativas del backend:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadData();
    return () => {
      isMounted = false;
    };
  }, [goalIdNum, token, requestVersion]);

  const handleApplyProposal = async () => {
    if (!token) {
      router.replace({
        pathname: '/goal-success',
        params: { goalId: String(goalIdNum), fromSuccess: '1', isReplan: '1' },
      } as any);
      return;
    }

    try {
      setSubmitting(true);
      await applyReplanAlternative(goalIdNum, selectedProposal, token);
      router.replace({
        pathname: '/goal-success',
        params: { goalId: String(goalIdNum), fromSuccess: '1', isReplan: '1' },
      } as any);
    } catch (err: any) {
      Alert.alert(
        'Aviso',
        err?.message || 'No se pudo aplicar la propuesta. Intenta nuevamente.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else if (params.goalId) {
      router.navigate({
        pathname: '/goal-plan',
        params: { goalId: String(goalIdNum) },
      } as any);
    } else {
      router.navigate('/(tabs)/home' as any);
    }
  }, [params.goalId, goalIdNum]);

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

  const handleRejectChanges = async () => {
    if (token) {
      try {
        await rejectReplanAlternative(goalIdNum, token);
      } catch {}
    }
    if (params.goalId) {
      router.navigate({
        pathname: '/goal-plan',
        params: { goalId: String(goalIdNum) },
      } as any);
    } else {
      router.navigate('/(tabs)/home' as any);
    }
  };

  const completedCount = alternativesData?.completed_count ?? 0;
  const completedHours = alternativesData?.completed_hours ?? 0;
  const progressPct = Math.round(Number(alternativesData?.current_progress_percentage ?? 0));
  const proposals = alternativesData?.proposals ?? [];
  const selected = proposals.find((item) => item.type === selectedProposal);

  return (
    <Screen style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Cabecera superior */}
        <View style={styles.topHeader}>
          <BackButton onPress={handleBack} />
          <Text style={styles.headerTag}>COMPARAR PROPUESTAS</Text>
          <View style={styles.brandContainer}>
            <Feather name="bar-chart-2" size={16} color="#174A62" />
            <Text style={styles.brandText}>FlowStep</Text>
          </View>
        </View>

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#174A62" />
            <Text style={styles.loadingText}>Calculando escenarios de ajuste adaptativo...</Text>
          </View>
        ) : !proposals.length ? (
          <View style={styles.loadingContainer}>
            <Text style={styles.loadingText}>No se pudieron cargar las propuestas.</Text>
            <TouchableOpacity
              style={styles.secondaryButton}
              activeOpacity={0.7}
              onPress={() => setRequestVersion((version) => version + 1)}
            >
              <Text style={styles.secondaryButtonText}>Reintentar</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* Título de la sección */}
            <View style={styles.titleSection}>
              <Text style={styles.sectionCategory}>ADAPTAR PLAN</Text>
              <Text style={styles.mainTitle}>Elige cómo continuar</Text>
              <Text style={styles.subtitle}>
                Todas las opciones conservan tus actividades realizadas y el {progressPct}% de progreso.
              </Text>
            </View>

            {/* Tarjeta de Protección de Progreso */}
            <View style={styles.protectedCard}>
              <Feather name="check-circle" size={16} color="#2F855A" />
              <View style={{ flex: 1 }}>
                <Text style={styles.protectedTitle}>Tu trabajo está protegido</Text>
                <Text style={styles.protectedDesc}>
                  {completedCount} completadas · {completedHours} h de trabajo completado
                </Text>
              </View>
            </View>

            {/* Opciones de Propuestas */}
            <View style={styles.proposalsList}>
              {proposals.map((proposal) => {
                const isSelected = proposal.type === selectedProposal;
                const badge = BADGES[proposal.type];
                return (
                  <TouchableOpacity
                    key={proposal.type}
                    style={[styles.proposalCard, isSelected && styles.proposalCardActive]}
                    activeOpacity={0.85}
                    onPress={() => setSelectedProposal(proposal.type)}
                  >
                    <View style={styles.proposalHeaderRow}>
                      <View style={styles.radioContainer}>
                        <View style={[styles.radioOuter, isSelected && styles.radioOuterActive]}>
                          {isSelected && <View style={styles.radioInner} />}
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.proposalTypeLabel}>{proposal.type_label}</Text>
                          <Text style={styles.proposalTitle}>{proposal.title}</Text>
                        </View>
                      </View>
                      <View style={styles[badge.box]}>
                        <Text style={styles[badge.text]}>{badge.label}</Text>
                      </View>
                    </View>

                    <Text style={styles.proposalDesc}>{proposal.description}</Text>

                    {proposal.stats_summary ? (
                      <View style={styles.proposalStatsRow}>
                        <View style={styles.miniTag}>
                          <Text style={styles.miniTagText}>{proposal.stats_summary}</Text>
                        </View>
                      </View>
                    ) : null}

                    <View style={styles.proposalPillsRow}>
                      {(proposal.pills ?? []).map((change, idx) => (
                        <View key={idx} style={styles.actionPill}>
                          <Text style={styles.actionPillText}>{change}</Text>
                        </View>
                      ))}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Caja de explicación de la opción seleccionada */}
            {selected?.explanation ? (
              <View style={styles.reasonBox}>
                <Text style={styles.reasonCategory}>¿POR QUÉ ESTA OPCIÓN?</Text>
                <Text style={styles.reasonText}>{selected.explanation}</Text>
              </View>
            ) : null}

            {/* Botón principal: Aplicar propuesta */}
            <TouchableOpacity
              style={styles.primaryButton}
              activeOpacity={0.85}
              disabled={submitting}
              onPress={handleApplyProposal}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryButtonText}>Aplicar propuesta seleccionada</Text>
              )}
            </TouchableOpacity>

            {/* Botón secundario: Rechazar cambios */}
            <TouchableOpacity
              style={styles.secondaryButton}
              activeOpacity={0.7}
              disabled={submitting}
              onPress={handleRejectChanges}
            >
              <Text style={styles.secondaryButtonText}>Rechazar cambios</Text>
            </TouchableOpacity>
          </>
        )}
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
  brandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  brandText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#174A62',
  },
  titleSection: {
    gap: 2,
    marginTop: 2,
  },
  sectionCategory: {
    fontSize: 10,
    fontWeight: '800',
    color: '#174A62',
    letterSpacing: 1.2,
  },
  mainTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0F2C40',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 12,
    color: '#627D98',
    lineHeight: 18,
  },
  protectedCard: {
    backgroundColor: '#E6FFFA',
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#B2F5EA',
  },
  protectedTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#234E52',
  },
  protectedDesc: {
    fontSize: 11,
    color: '#2C7A7B',
    marginTop: 1,
  },
  proposalsList: {
    gap: 12,
  },
  proposalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  proposalCardActive: {
    borderColor: '#174A62',
    backgroundColor: '#FFFFFF',
    shadowColor: '#174A62',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    elevation: 3,
  },
  proposalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  radioContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioOuterActive: {
    borderColor: '#174A62',
  },
  radioInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#174A62',
  },
  proposalTypeLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#627D98',
    letterSpacing: 0.8,
  },
  proposalTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F2C40',
  },
  badgeRecommended: {
    backgroundColor: '#EBF5FB',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D8ECF8',
  },
  badgeRecommendedText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#174A62',
  },
  badgeSupport: {
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  badgeSupportText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#276749',
  },
  badgeLight: {
    backgroundColor: '#EDF2F7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  badgeLightText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#4A5568',
  },
  proposalDesc: {
    fontSize: 12,
    color: '#627D98',
    marginLeft: 34,
  },
  proposalStatsRow: {
    marginLeft: 34,
    marginTop: 2,
  },
  miniTag: {
    backgroundColor: '#F8FAFC',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  miniTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#334E68',
  },
  proposalPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginLeft: 34,
    marginTop: 4,
  },
  actionPill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  actionPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#475569',
  },
  reasonBox: {
    backgroundColor: '#EBF5FB',
    borderRadius: 16,
    padding: 16,
    gap: 4,
    borderWidth: 1,
    borderColor: '#D8ECF8',
  },
  reasonCategory: {
    fontSize: 9,
    fontWeight: '800',
    color: '#174A62',
    letterSpacing: 1,
  },
  reasonText: {
    fontSize: 12,
    color: '#334E68',
    lineHeight: 18,
  },
  primaryButton: {
    backgroundColor: '#174A62',
    borderRadius: 18,
    paddingVertical: 16,
    alignItems: 'center',
    shadowColor: '#174A62',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    elevation: 3,
    marginTop: 4,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  secondaryButton: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  secondaryButtonText: {
    color: '#627D98',
    fontSize: 13,
    fontWeight: '700',
  },
  loadingContainer: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    color: '#627D98',
    fontWeight: '600',
  },
});