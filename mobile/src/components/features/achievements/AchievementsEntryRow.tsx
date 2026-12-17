import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

/** Fila "Mis logros" para la sección Cuenta del perfil (mismo aspecto que sus vecinas). */
export function AchievementsEntryRow() {
  return (
    <TouchableOpacity
      style={styles.row}
      activeOpacity={0.7}
      onPress={() => router.push('/achievements' as any)}
    >
      <View style={styles.iconBox}>
        <Feather name="award" size={16} color="#174A62" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>Mis logros</Text>
        <Text style={styles.subtitle}>Racha e insignias</Text>
      </View>
      <Feather name="chevron-right" size={16} color="#627D98" />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#EBF5FB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F2C40',
  },
  subtitle: {
    fontSize: 11,
    color: '#627D98',
    marginTop: 2,
  },
});
