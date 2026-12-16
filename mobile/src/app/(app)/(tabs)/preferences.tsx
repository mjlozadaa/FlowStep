import { Feather } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { Screen } from '@/components/ui/Screen';
import { AchievementsEntryRow } from '@/components/features/achievements/AchievementsEntryRow';
import { BrandHeader } from '@/components/ui/BrandHeader';
import { useAuth } from '@/contexts/auth-context';
import { logoutUser } from '@/services/api/auth';
import {
  getUserPreferences,
  updateUserPreferences,
} from '@/services/api/users';
import { cancelReminders, ReminderStatus, syncReminders } from '@/services/reminders';

const REMINDER_OPTIONS = [15, 30, 60, 120];

export default function PreferencesScreen() {
  const { user, token, clearSession } = useAuth();

  // Estados locales para las preferencias (HU-49)
  const [remindersEnabled, setRemindersEnabled] = useState(true);
  const [delayAlertsEnabled, setDelayAlertsEnabled] = useState(true);
  const [periodicSummaryEnabled, setPeriodicSummaryEnabled] = useState(true);
  const [reminderMinutes, setReminderMinutes] = useState(30);
  const [reminderStatus, setReminderStatus] = useState<ReminderStatus | null>(null);
  const [reminderError, setReminderError] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  // Programa los avisos con las preferencias guardadas y muestra el resultado.
  const refreshReminders = useCallback(async () => {
    if (!token) return;
    setIsSyncing(true);
    try {
      setReminderStatus(await syncReminders(token));
      setReminderError(null);
    } catch (error) {
      console.warn('No se pudieron programar los recordatorios:', error);
      setReminderStatus(null);
      setReminderError(error instanceof Error ? error.message : String(error));
    } finally {
      setIsSyncing(false);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!token) return;

      getUserPreferences(token)
        .then((pref) => {
          if (!active || !pref) return;
          if (typeof pref.reminders_enabled === 'boolean') {
            setRemindersEnabled(pref.reminders_enabled);
          }
          if (typeof pref.delay_alerts_enabled === 'boolean') {
            setDelayAlertsEnabled(pref.delay_alerts_enabled);
          }
          if (typeof pref.periodic_summary_enabled === 'boolean') {
            setPeriodicSummaryEnabled(pref.periodic_summary_enabled);
          }
          if (typeof pref.reminder_minutes_before === 'number') {
            setReminderMinutes(pref.reminder_minutes_before);
          }
        })
        .catch(() => {});

      refreshReminders();

      return () => {
        active = false;
      };
    }, [token, refreshReminders]),
  );

  const handleToggleReminders = async (val: boolean) => {
    const prev = remindersEnabled;
    setRemindersEnabled(val);
    if (!token) return;
    try {
      await updateUserPreferences(token, { reminders_enabled: val });
      await refreshReminders();
    } catch {
      setRemindersEnabled(prev);
    }
  };

  const handleToggleDelayAlerts = async (val: boolean) => {
    const prev = delayAlertsEnabled;
    setDelayAlertsEnabled(val);
    if (!token) return;
    try {
      await updateUserPreferences(token, { delay_alerts_enabled: val });
    } catch {
      setDelayAlertsEnabled(prev);
    }
  };

  const handleTogglePeriodicSummary = async (val: boolean) => {
    const prev = periodicSummaryEnabled;
    setPeriodicSummaryEnabled(val);
    if (!token) return;
    try {
      await updateUserPreferences(token, { periodic_summary_enabled: val });
      await refreshReminders();
    } catch {
      setPeriodicSummaryEnabled(prev);
    }
  };

  // Ciclar entre opciones permitidas por UpdatePreferencesDto: [15, 30, 60, 120]
  const handleCycleReminderMinutes = async () => {
    const prevMinutes = reminderMinutes;
    const currentIndex = REMINDER_OPTIONS.indexOf(prevMinutes);
    const nextMinutes =
      REMINDER_OPTIONS[(currentIndex + 1) % REMINDER_OPTIONS.length];

    setReminderMinutes(nextMinutes);
    if (!token) return;
    try {
      await updateUserPreferences(token, {
        reminder_minutes_before: nextMinutes,
      });
      await refreshReminders();
    } catch {
      setReminderMinutes(prevMinutes);
    }
  };

  const displayName = user?.name ?? 'Lucía Martínez';
  const displayEmail = user?.email ?? 'lucia@gmail.com';
  const initials = displayName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const reminderNotice = isSyncing
    ? 'Programando avisos…'
    : reminderError
    ? `No se pudieron programar los avisos. ${reminderError}`
    : reminderStatus?.state === 'denied'
      ? 'Las notificaciones están bloqueadas. Toca aquí para activarlas en los ajustes del celular.'
      : reminderStatus?.state === 'unsupported'
      ? 'Los avisos solo funcionan en la app del celular, no en el navegador.'
      : reminderStatus && remindersEnabled
      ? `Recordatorios programados para los próximos 14 días: ${reminderStatus.activityReminders}`
      : null;

  const handleLogout = async () => {
    await cancelReminders().catch(() => {});
    if (token) {
      try {
        await logoutUser(token);
      } catch {}
    }
    clearSession();
    router.replace('/login');
  };

  return (
    <Screen style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Cabecera superior con BrandHeader y etiqueta PERFIL */}
        <View style={styles.topHeader}>
          <BrandHeader showTagline={false} />
          <Text style={styles.headerTag}>PERFIL</Text>
        </View>

        {/* Tarjeta Azul Oscura de Usuario */}
        <View style={styles.userCardDark}>
          <View style={styles.userAvatarBox}>
            <Text style={styles.userInitials}>{initials}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.userName}>{displayName}</Text>
            <Text style={styles.userEmail}>{displayEmail}</Text>
          </View>
        </View>

        {/* Sección PREFERENCIAS */}
        <View style={styles.sectionContainer}>
          <Text style={styles.sectionCategory}>PREFERENCIAS</Text>
          <Text style={styles.sectionMainTitle}>Tu experiencia FlowStep</Text>

          <View style={styles.preferenceDivider} />

          {/* Opción 1: Recordatorios */}
          <View style={styles.preferenceItem}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.preferenceTitle}>Recordatorios de actividades</Text>
              <Text style={styles.preferenceSubtitle}>Recibe avisos antes de cada sesión</Text>
            </View>
            <Switch
              value={remindersEnabled}
              onValueChange={handleToggleReminders}
              trackColor={{ false: '#CBD5E1', true: '#174A62' }}
              thumbColor="#FFFFFF"
            />
          </View>

          {/* Opción 2: Alertas de retraso */}
          <View style={styles.preferenceItem}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.preferenceTitle}>Alertas de retraso</Text>
              <Text style={styles.preferenceSubtitle}>Te avisaremos si pierdes el ritmo</Text>
            </View>
            <Switch
              value={delayAlertsEnabled}
              onValueChange={handleToggleDelayAlerts}
              trackColor={{ false: '#CBD5E1', true: '#174A62' }}
              thumbColor="#FFFFFF"
            />
          </View>

          {/* Opción 3: Resumen semanal */}
          <View style={styles.preferenceItem}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.preferenceTitle}>Resumen semanal</Text>
              <Text style={styles.preferenceSubtitle}>Aviso cada domingo a las 18:00</Text>
            </View>
            <Switch
              value={periodicSummaryEnabled}
              onValueChange={handleTogglePeriodicSummary}
              trackColor={{ false: '#CBD5E1', true: '#174A62' }}
              thumbColor="#FFFFFF"
            />
          </View>

          {/* Opción 4: Hora de recordatorio */}
          <TouchableOpacity
            style={styles.preferenceItemClickable}
            activeOpacity={0.7}
            onPress={handleCycleReminderMinutes}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.preferenceTitle}>Anticipación del recordatorio</Text>
              <Text style={styles.preferenceSubtitle}>Toca para cambiar</Text>
            </View>
            <View style={styles.rowValueContainer}>
              <Text style={styles.valueText}>{reminderMinutes} min antes</Text>
              <Feather name="chevron-right" size={16} color="#627D98" />
            </View>
          </TouchableOpacity>

          {reminderNotice ? (
            <TouchableOpacity
              disabled={reminderStatus?.state !== 'denied'}
              onPress={() => Linking.openSettings()}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.reminderNotice,
                  (reminderStatus?.state === 'denied' || (reminderError && !isSyncing)) &&
                    styles.reminderNoticeWarning,
                ]}
              >
                {reminderNotice}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Sección CUENTA */}
        <View style={styles.sectionContainer}>
          <Text style={styles.sectionCategory}>CUENTA</Text>

          <View style={styles.preferenceDivider} />

          <AchievementsEntryRow />

          {/* Objetivos anteriores (Conecta con archivados HU-46/47) */}
          <TouchableOpacity
            style={styles.menuRowButton}
            activeOpacity={0.7}
            onPress={() => router.push('/archived-goals' as any)}
          >
            <View style={styles.menuIconBox}>
              <Feather name="folder" size={16} color="#174A62" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.preferenceTitle}>Objetivos anteriores</Text>
              <Text style={styles.preferenceSubtitle}>Archivados y completados</Text>
            </View>
            <Feather name="chevron-right" size={16} color="#627D98" />
          </TouchableOpacity>

          {/* Privacidad y datos */}
          <TouchableOpacity
            style={styles.menuRowButton}
            activeOpacity={0.7}
            onPress={() =>
              Alert.alert(
                'Privacidad y datos',
                'Tus datos están protegidos y sincronizados de manera segura con tu cuenta académica de FlowStep.',
              )
            }
          >
            <View style={styles.menuIconBox}>
              <Feather name="lock" size={16} color="#174A62" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.preferenceTitle}>Privacidad y datos</Text>
              <Text style={styles.preferenceSubtitle}>Gestiona tu información</Text>
            </View>
            <Feather name="chevron-right" size={16} color="#627D98" />
          </TouchableOpacity>
        </View>

        {/* Botón de Cerrar Sesión (HU-55) */}
        <TouchableOpacity
          style={styles.logoutButton}
          onPress={handleLogout}
          activeOpacity={0.85}
        >
          <Text style={styles.logoutButtonText}>Cerrar sesión</Text>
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
    fontSize: 12,
    fontWeight: '800',
    color: '#0F2C40',
    letterSpacing: 1.2,
  },
  userCardDark: {
    backgroundColor: '#174A62',
    borderRadius: 22,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    shadowColor: '#174A62',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    elevation: 4,
  },
  userAvatarBox: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: '#335E75',
    justifyContent: 'center',
    alignItems: 'center',
  },
  userInitials: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 18,
  },
  userName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  userEmail: {
    fontSize: 12,
    color: '#D8ECF8',
  },
  sectionContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 14,
    shadowColor: '#174A62',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    elevation: 2,
  },
  sectionCategory: {
    fontSize: 10,
    fontWeight: '800',
    color: '#174A62',
    letterSpacing: 1.2,
  },
  sectionMainTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F2C40',
    marginTop: -8,
  },
  preferenceDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginBottom: 2,
  },
  preferenceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  preferenceItemClickable: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  preferenceTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F2C40',
  },
  preferenceSubtitle: {
    fontSize: 11,
    color: '#627D98',
    marginTop: 2,
  },
  rowValueContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  valueText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#174A62',
  },
  reminderNotice: {
    fontSize: 11,
    color: '#627D98',
    lineHeight: 16,
  },
  reminderNoticeWarning: {
    color: '#C53030',
    fontWeight: '700',
  },
  menuRowButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 6,
  },
  menuIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#EBF5FB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoutButton: {
    backgroundColor: '#FDF2F2',
    borderRadius: 20,
    paddingVertical: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F8D7CD',
    marginTop: 4,
  },
  logoutButtonText: {
    color: '#9C4221',
    fontSize: 14,
    fontWeight: '800',
  },
});