import { Feather } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { BorderRadius, Colors, FontSizes, FontWeights, Spacing } from '@/constants/theme';

interface GoalSuccessMascotCardProps {
  quote?: string;
}

export function GoalSuccessMascotCard({ quote }: GoalSuccessMascotCardProps) {
  return (
    <View style={styles.mascotCard}>
      <View style={styles.mascotAvatar}>
        <Feather name="smile" size={20} color="#174A62" />
      </View>
      <View style={styles.mascotTextContainer}>
        <Text style={styles.mascotTitle}>Flow dice:</Text>
        <Text style={styles.mascotSubtitle}>
          &ldquo;{quote || 'El progreso se construye paso a paso. Cada actividad cuenta.'}&rdquo;
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mascotCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.shared.infoSurface,
    borderRadius: BorderRadius.feature,
    padding: Spacing.three,
    gap: Spacing.twelve,
  },
  mascotAvatar: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.feature,
    backgroundColor: Colors.light.backgroundSelected,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mascotTextContainer: {
    flex: 1,
  },
  mascotTitle: {
    fontSize: FontSizes.body,
    fontWeight: FontWeights.bold,
    color: Colors.light.primary,
    marginBottom: 2,
  },
  mascotSubtitle: {
    fontSize: FontSizes.body,
    color: Colors.shared.textSlate,
    fontStyle: 'italic',
    lineHeight: 17,
  },
});