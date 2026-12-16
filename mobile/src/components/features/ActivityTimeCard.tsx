import { Feather } from '@expo/vector-icons';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import {
  BorderRadius,
  Colors,
  FontSizes,
  FontWeights,
  Spacing,
} from '@/constants/theme';

interface ActivityTimeCardProps {
  title?: string;
  hoursSpent: string;
  onChangeHours: (val: string) => void;
  minutesSpent: string;
  onChangeMinutes: (val: string) => void;
}

export function ActivityTimeCard({
  title = '¿Cuánto tiempo dedicaste?',
  hoursSpent,
  onChangeHours,
  minutesSpent,
  onChangeMinutes,
}: ActivityTimeCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeaderRow}>
        <View style={styles.iconCircle}>
          <Feather name="clock" size={16} color="#174A62" />
        </View>
        <View style={styles.headerTextFlex}>
          <Text style={styles.sectionCategory}>REGISTRO DE TIEMPO</Text>
          <Text style={styles.sectionTitle}>{title}</Text>
        </View>
      </View>

      <View style={styles.timeInputsRow}>
        <View style={styles.timeBoxContainer}>
          <TextInput
            style={styles.timeInput}
            value={hoursSpent}
            onChangeText={onChangeHours}
            keyboardType="numeric"
            maxLength={2}
          />
          <Text style={styles.timeUnitLabel}>horas</Text>
        </View>
        <Text style={styles.timeSeparator}>:</Text>
        <View style={styles.timeBoxContainer}>
          <TextInput
            style={styles.timeInput}
            value={minutesSpent}
            onChangeText={onChangeMinutes}
            keyboardType="numeric"
            maxLength={3}
          />
          <Text style={styles.timeUnitLabel}>minutos</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: Colors.light.cardBackground, borderRadius: BorderRadius.card, padding: Spacing.three, borderWidth: 1, borderColor: Colors.light.border, shadowColor: Colors.light.primary, shadowOffset: { width: 0, height: Spacing.one }, shadowOpacity: 0.04, elevation: 2 },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.fourteen },
  iconCircle: { width: 34, height: 34, borderRadius: BorderRadius.medium, backgroundColor: Colors.shared.infoSurface, alignItems: 'center', justifyContent: 'center', marginRight: Spacing.twelve },
  headerTextFlex: { flex: 1 },
  sectionCategory: { fontSize: FontSizes.micro, fontWeight: FontWeights.bold, color: Colors.light.primary, letterSpacing: 1 },
  sectionTitle: { fontSize: FontSizes.section, fontWeight: FontWeights.bold, color: Colors.light.text },
  timeInputsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  timeBoxContainer: { alignItems: 'center', flex: 1, maxWidth: 110 },
  timeInput: { width: '100%', height: 54, borderWidth: 1, borderColor: Colors.shared.borderSubtle, borderRadius: BorderRadius.input, textAlign: 'center', fontSize: FontSizes.time, fontWeight: FontWeights.bold, color: Colors.light.text, backgroundColor: Colors.shared.inputSurface, marginBottom: Spacing.one },
  timeUnitLabel: { fontSize: FontSizes.small, color: Colors.light.textSecondary, fontWeight: FontWeights.medium },
  timeSeparator: { fontSize: FontSizes.separator, fontWeight: FontWeights.bold, color: Colors.light.textSecondary, marginHorizontal: Spacing.twelve },
});