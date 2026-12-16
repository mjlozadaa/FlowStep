import { Feather } from '@expo/vector-icons';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import {
  BorderRadius,
  Colors,
  FontSizes,
  FontWeights,
  Spacing,
} from '@/constants/theme';

const DIFFICULTY_TAGS = [
  'Falta de conocimientos',
  'Falta de tiempo',
  'Difícil de comprender',
  'Problemas externos',
  'Otra',
];

interface ActivityDifficultyCardProps {
  selectedTag: string;
  onSelectTag: (tag: string) => void;
  notes: string;
  onChangeNotes: (val: string) => void;
}

export function ActivityDifficultyCard({
  selectedTag,
  onSelectTag,
  notes,
  onChangeNotes,
}: ActivityDifficultyCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeaderRow}>
        <View style={styles.iconCircle}>
          <Feather name="alert-circle" size={16} color="#174A62" />
        </View>
        <View style={styles.headerTextFlex}>
          <Text style={styles.sectionCategory}>EXPERIENCIA</Text>
          <Text style={styles.sectionTitle}>¿Tuviste alguna dificultad?</Text>
        </View>
      </View>

      <View style={styles.pillsContainer}>
        {DIFFICULTY_TAGS.map((tag) => {
          const isSelected = selectedTag === tag;
          return (
            <TouchableOpacity
              key={tag}
              style={[styles.pillButton, isSelected && styles.pillButtonSelected]}
              onPress={() => onSelectTag(tag)}
              activeOpacity={0.7}
            >
              <Text style={[styles.pillText, isSelected && styles.pillTextSelected]}>
                {tag}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.subLabel}>CUÉNTANOS UN POCO MÁS</Text>
      <TextInput
        style={styles.textArea}
        value={notes}
        onChangeText={onChangeNotes}
        placeholder="Me costó entender..."
        multiline
        placeholderTextColor="#94A3B8"
      />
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
  pillsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.oneAndHalf, marginBottom: Spacing.fourteen },
  pillButton: { paddingHorizontal: Spacing.twelve, paddingVertical: Spacing.two, borderRadius: BorderRadius.medium, borderWidth: 1, borderColor: Colors.shared.borderSubtle, backgroundColor: Colors.shared.inputSurface },
  pillButtonSelected: { borderColor: Colors.light.primary, backgroundColor: Colors.light.backgroundSelected },
  pillText: { fontSize: FontSizes.body, color: Colors.shared.textSubtle, fontWeight: FontWeights.medium },
  pillTextSelected: { color: Colors.light.primary, fontWeight: FontWeights.bold },
  subLabel: { fontSize: FontSizes.caption, fontWeight: FontWeights.bold, color: Colors.light.textSecondary, marginBottom: Spacing.oneAndHalf, letterSpacing: 0.8 },
  textArea: { borderWidth: 1, borderColor: Colors.shared.borderSubtle, borderRadius: BorderRadius.medium, padding: Spacing.twelve, height: 80, fontSize: FontSizes.bodyLarge, color: Colors.light.text, backgroundColor: Colors.shared.inputSurface, textAlignVertical: 'top' },
});