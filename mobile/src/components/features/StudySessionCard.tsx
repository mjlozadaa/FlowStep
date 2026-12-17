import { Feather } from '@expo/vector-icons';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { formatDuration } from '@/services/tracking-helpers';

interface StudySessionCardProps {
  hasActiveSession: boolean;
  loggedMinutes: number;
  onPress: () => void;
}

export function StudySessionCard({ hasActiveSession, loggedMinutes, onPress }: StudySessionCardProps) {
  const logged = formatDuration(loggedMinutes);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.iconCircle}>
          <Feather name="play-circle" size={16} color="#174A62" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.category}>MODO SESIÓN DE ESTUDIO</Text>
          <Text style={styles.title}>
            {hasActiveSession ? 'Tienes una sesión en curso' : 'Mide tu tiempo mientras trabajas'}
          </Text>
        </View>
      </View>

      <Text style={styles.text}>
        {logged
          ? `Llevas ${logged} registrados en esta actividad.`
          : 'Usa un cronómetro o Pomodoro y el tiempo se registra solo al terminar.'}
      </Text>

      <TouchableOpacity style={styles.button} onPress={onPress} activeOpacity={0.85}>
        <Feather name="play" size={18} color="#FFFFFF" />
        <Text style={styles.buttonText}>
          {hasActiveSession ? 'Continuar sesión' : 'Empezar sesión'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 16, borderWidth: 1, borderColor: '#E2E8F0', gap: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconCircle: { width: 34, height: 34, borderRadius: 12, backgroundColor: '#EBF5FB', alignItems: 'center', justifyContent: 'center' },
  category: { fontSize: 9, fontWeight: '800', color: '#174A62', letterSpacing: 1 },
  title: { fontSize: 15, fontWeight: '800', color: '#0F2C40' },
  text: { fontSize: 12, color: '#627D98', lineHeight: 17 },
  button: { backgroundColor: '#174A62', borderRadius: 14, minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
