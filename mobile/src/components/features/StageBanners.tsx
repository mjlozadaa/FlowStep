import { Feather } from '@expo/vector-icons';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface StageBannersProps {
  onPressHistory: () => void;
}

export function StageBanners({ onPressHistory }: StageBannersProps) {
  return (
    <TouchableOpacity
      style={styles.banner}
      onPress={onPressHistory}
      activeOpacity={0.8}
    >
      <View style={styles.bannerLeft}>
        <Feather name="clock" size={18} color="#174A62" />
        <View style={styles.bannerTextFlex}>
          <Text style={styles.bannerTitle}>Historial de actividades</Text>
          <Text style={styles.bannerSub}>Revisa sesiones completadas e incidencias</Text>
        </View>
      </View>
      <Text style={styles.bannerAction}>Ver historial</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2EEF1',
    gap: 10,
  },
  bannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  bannerTextFlex: {
    flex: 1,
  },
  bannerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F2C40',
  },
  bannerSub: {
    fontSize: 11,
    color: '#627D98',
    marginTop: 2,
  },
  bannerAction: {
    fontSize: 12,
    fontWeight: '800',
    color: '#174A62',
  },
});