import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { ActivityDifficultyCard } from '@/components/features/ActivityDifficultyCard';
import { BackButton } from '@/components/ui/BackButton';
import { BrandHeader } from '@/components/ui/BrandHeader';
import { Screen } from '@/components/ui/Screen';
import { useAuth } from '@/contexts/auth-context';
import { trackingApi } from '@/services/api/tracking';
import {
  LONG_SESSION_MINUTES,
  clearStudySession,
  elapsedMs,
  focusMs,
  formatClock,
  loadStudySession,
  minutesToLog,
  pauseSession,
  pomodoroPhase,
  resumeSession,
  saveStudySession,
  sessionDate,
  startSession,
  type StudyMode,
  type StudySession,
} from '@/services/study-session';
import { formatDuration } from '@/services/tracking-helpers';

const MODES: { value: StudyMode; label: string; description: string }[] = [
  { value: 'free', label: 'Cronómetro', description: 'Cuenta el tiempo hasta que termines.' },
  { value: 'pomodoro', label: 'Pomodoro', description: '25 min de enfoque y 5 de descanso. Los descansos no suman.' },
];

export default function StudySessionScreen() {
  const params = useLocalSearchParams<{ activityId?: string; title?: string }>();
  const { token, user } = useAuth();
  const userId = user?.id ?? 0;

  const activityId = params.activityId && /^\d+$/.test(params.activityId) ? Number(params.activityId) : null;
  const activityTitle = params.title || 'Actividad';

  // undefined: leyendo el almacenamiento; null: no hay sesión en curso.
  const [session, setSession] = useState<StudySession | null | undefined>(undefined);
  const [mode, setMode] = useState<StudyMode>('free');
  const [now, setNow] = useState(() => Date.now());
  const [difficultyTag, setDifficultyTag] = useState('');
  const [difficultyNotes, setDifficultyNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmLong, setConfirmLong] = useState(false);

  useEffect(() => {
    let active = true;
    loadStudySession(userId)
      .catch(() => null)
      .then((saved) => {
        if (!active) return;
        setNow(Date.now());
        setSession(saved);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const isRunning = session?.runningSince != null;
  useEffect(() => {
    if (!isRunning) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [isRunning]);

  const goBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/home' as any);
  }, []);

  const update = async (next: StudySession) => {
    setMessage(null);
    setConfirmDiscard(false);
    setConfirmLong(false);
    setNow(Date.now());
    try {
      await saveStudySession(userId, next);
      setSession(next);
    } catch {
      setMessage('No se pudo guardar la sesión en el dispositivo. Inténtalo nuevamente.');
    }
  };

  const handleStart = () => {
    if (!activityId) return;
    void update(startSession(activityId, activityTitle, mode, Date.now()));
  };

  const handleDiscard = async () => {
    if (!confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    try {
      await clearStudySession(userId);
      setSession(null);
      setConfirmDiscard(false);
      setConfirmLong(false);
      setMessage(null);
    } catch {
      setMessage('No se pudo descartar la sesión. Inténtalo nuevamente.');
    }
  };

  const handleFinish = async () => {
    if (!session || !token || isSaving) return;

    const finishedAt = Date.now();
    const minutes = minutesToLog(session, finishedAt);
    if (minutes < 1) {
      setMessage('La sesión todavía no llega a 1 minuto. Sigue un poco más o descártala.');
      return;
    }

    // Se detiene antes de enviar: si falla la red, el tiempo no sigue corriendo.
    const stopped = pauseSession(session, finishedAt);
    setSession(stopped);
    setNow(finishedAt);
    setMessage(null);
    setConfirmDiscard(false);
    setIsSaving(true);
    try {
      await saveStudySession(userId, stopped);
      if (minutes > LONG_SESSION_MINUTES && !confirmLong) {
        setConfirmLong(true);
        setMessage(
          `Esta sesión marca ${formatDuration(minutes)}. Si se te quedó corriendo, descártala; si es correcta, toca "Guardar de todos modos".`,
        );
        return;
      }

      const difficulty = [difficultyTag ? `[${difficultyTag}]` : '', difficultyNotes.trim()]
        .filter(Boolean)
        .join(' ');
      await trackingApi.logWorkSession(
        stopped.activityId,
        {
          minutes_spent: minutes,
          session_date: sessionDate(stopped),
          difficulty_notes: difficulty || undefined,
        },
        token,
      );
      await clearStudySession(userId).catch(() => {});
      goBack();
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Error desconocido.';
      setMessage(`No se pudo registrar la sesión: ${detail} Tu tiempo quedó guardado, puedes reintentar.`);
    } finally {
      setIsSaving(false);
    }
  };

  const belongsToOtherActivity = session != null && session.activityId !== activityId;

  return (
    <Screen style={styles.screenBg}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topBar}>
          <BackButton onPress={goBack} />
          <Text style={styles.topBarTitle} numberOfLines={1}>SESIÓN DE ESTUDIO</Text>
          <BrandHeader />
        </View>

        {session === undefined ? (
          <ActivityIndicator color="#174A62" style={{ marginTop: 40 }} />
        ) : belongsToOtherActivity ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Ya tienes una sesión en curso</Text>
            <Text style={styles.cardText}>
              Pertenece a «{session.activityTitle}». Termínala o descártala antes de empezar otra.
            </Text>
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={() =>
                router.setParams({
                  activityId: String(session.activityId),
                  title: session.activityTitle,
                })
              }
              activeOpacity={0.85}
            >
              <Text style={styles.primaryText}>Ir a esa sesión</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.outlineButton} onPress={handleDiscard} activeOpacity={0.8}>
              <Text style={[styles.outlineText, confirmDiscard && styles.dangerText]}>
                {confirmDiscard ? 'Toca otra vez para descartarla' : 'Descartarla'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : session === null ? (
          <>
            <View style={styles.heroCard}>
              <Text style={styles.heroTag}>VAS A TRABAJAR EN</Text>
              <Text style={styles.heroTitle}>{activityTitle}</Text>
            </View>

            {MODES.map((option) => {
              const selected = option.value === mode;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[styles.modeCard, selected && styles.modeCardSelected]}
                  onPress={() => setMode(option.value)}
                  activeOpacity={0.85}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                >
                  <Feather
                    name={option.value === 'free' ? 'clock' : 'target'}
                    size={20}
                    color="#174A62"
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modeLabel}>{option.label}</Text>
                    <Text style={styles.modeDescription}>{option.description}</Text>
                  </View>
                  <Feather
                    name={selected ? 'check-circle' : 'circle'}
                    size={20}
                    color={selected ? '#174A62' : '#CBD5E1'}
                  />
                </TouchableOpacity>
              );
            })}

            <TouchableOpacity
              style={[styles.primaryButton, !activityId && styles.btnDisabled]}
              onPress={handleStart}
              disabled={!activityId}
              activeOpacity={0.85}
            >
              <Feather name="play" size={20} color="#FFFFFF" />
              <Text style={styles.primaryText}>Empezar</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <TimerCard session={session} now={now} />

            <ActivityDifficultyCard
              selectedTag={difficultyTag}
              onSelectTag={(tag) => setDifficultyTag((prev) => (prev === tag ? '' : tag))}
              notes={difficultyNotes}
              onChangeNotes={setDifficultyNotes}
            />

            <TouchableOpacity
              style={[styles.outlineButton, isSaving && styles.btnDisabled]}
              onPress={() =>
                void update(
                  isRunning ? pauseSession(session, Date.now()) : resumeSession(session, Date.now()),
                )
              }
              disabled={isSaving}
              activeOpacity={0.8}
            >
              <Feather name={isRunning ? 'pause' : 'play'} size={18} color="#174A62" />
              <Text style={styles.secondaryText}>{isRunning ? 'Pausar' : 'Continuar'}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.primaryButton, isSaving && styles.btnDisabled]}
              onPress={handleFinish}
              disabled={isSaving}
              activeOpacity={0.85}
            >
              {isSaving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Feather name="check" size={20} color="#FFFFFF" />
                  <Text style={styles.primaryText}>
                    {confirmLong ? 'Guardar de todos modos' : 'Terminar y registrar'}
                  </Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.outlineButton}
              onPress={handleDiscard}
              disabled={isSaving}
              activeOpacity={0.8}
            >
              <Text style={[styles.outlineText, confirmDiscard && styles.dangerText]}>
                {confirmDiscard ? 'Toca otra vez para descartar' : 'Descartar sesión'}
              </Text>
            </TouchableOpacity>
          </>
        )}

        {message ? <Text style={styles.message}>{message}</Text> : null}
      </ScrollView>
    </Screen>
  );
}

function TimerCard({ session, now }: { session: StudySession; now: number }) {
  const paused = session.runningSince === null;
  const phase = session.mode === 'pomodoro' ? pomodoroPhase(session, now) : null;

  const label = paused
    ? 'EN PAUSA'
    : phase
      ? `${phase.isBreak ? 'DESCANSO' : 'ENFOQUE'} · CICLO ${phase.cycle}`
      : 'EN CURSO';

  return (
    <View style={[styles.timerCard, phase?.isBreak && styles.timerCardBreak]}>
      <Text style={styles.heroTag}>{label}</Text>
      <Text style={styles.clock}>
        {/* La cuenta regresiva redondea hacia arriba para empezar en 25:00. */}
        {formatClock(phase ? Math.ceil(phase.remainingMs / 1000) * 1000 : elapsedMs(session, now))}
      </Text>
      {phase ? (
        <Text style={styles.timerHint}>Tiempo de estudio: {formatClock(focusMs(session, now))}</Text>
      ) : null}
      <Text style={styles.timerTitle} numberOfLines={2}>{session.activityTitle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screenBg: { backgroundColor: '#FAF6F0' },
  container: { paddingVertical: 20, paddingBottom: 40, gap: 14 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  topBarTitle: { fontSize: 11, fontWeight: '800', color: '#627D98', letterSpacing: 0.8, flex: 1, textAlign: 'center', marginHorizontal: 8 },
  heroCard: { backgroundColor: '#174A62', borderRadius: 20, padding: 18, gap: 6 },
  heroTag: { fontSize: 11, fontWeight: '800', color: '#94B8CD', letterSpacing: 1 },
  heroTitle: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
  timerCard: { backgroundColor: '#174A62', borderRadius: 24, paddingVertical: 34, paddingHorizontal: 18, alignItems: 'center', gap: 8 },
  timerCardBreak: { backgroundColor: '#1F6B5C' },
  clock: { fontSize: 64, fontWeight: '800', color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  timerHint: { fontSize: 13, fontWeight: '700', color: '#D8ECF8', fontVariant: ['tabular-nums'] },
  timerTitle: { fontSize: 13, color: '#D8ECF8', textAlign: 'center' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 18, borderWidth: 1, borderColor: '#E2E8F0', gap: 12 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: '#0F2C40' },
  cardText: { fontSize: 13, color: '#475569', lineHeight: 19 },
  modeCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 18, padding: 16, borderWidth: 1, borderColor: '#E2E8F0' },
  modeCardSelected: { borderColor: '#174A62', backgroundColor: '#EBF5FB' },
  modeLabel: { fontSize: 15, fontWeight: '800', color: '#0F2C40' },
  modeDescription: { fontSize: 12, color: '#627D98', marginTop: 2, lineHeight: 17 },
  primaryButton: { backgroundColor: '#174A62', borderRadius: 16, minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  outlineButton: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 16, minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  outlineText: { color: '#627D98', fontSize: 14, fontWeight: '700' },
  secondaryText: { color: '#174A62', fontSize: 14, fontWeight: '800' },
  dangerText: { color: '#C53030' },
  btnDisabled: { opacity: 0.7 },
  message: { color: '#C53030', fontSize: 13, fontWeight: '700', textAlign: 'center', lineHeight: 19 },
});
