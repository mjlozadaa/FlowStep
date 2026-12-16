import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { AppModal } from '@/components/ui/Modal';
import {
  BorderRadius,
  Colors,
  FontSizes,
  FontWeights,
  Spacing,
} from '@/constants/theme';

interface MissReason {
  reason_id: number;
  name: string;
  description?: string;
}

interface ActivityMissModalProps {
  visible: boolean;
  onClose: () => void;
  reasons: MissReason[];
  selectedReasonId: number | null;
  onSelectReason: (id: number) => void;
  details: string;
  onChangeDetails: (text: string) => void;
  onSubmit: () => void;
  isSubmitting: boolean;
}

export function ActivityMissModal({
  visible,
  onClose,
  reasons,
  selectedReasonId,
  onSelectReason,
  details,
  onChangeDetails,
  onSubmit,
  isSubmitting,
}: ActivityMissModalProps) {
  return (
    <AppModal visible={visible} onClose={onClose} title="Registrar Resultado">
      <View style={{ width: '100%' }}>
        <Text style={styles.modalTitleQuestion}>¿Por qué no pudiste completarla?</Text>
        <View style={styles.pillsContainer}>
          {reasons.map((reason) => {
            const isSelected = selectedReasonId === reason.reason_id;
            return (
              <TouchableOpacity
                key={reason.reason_id}
                style={[styles.pillButton, isSelected && styles.pillButtonSelected]}
                onPress={() => onSelectReason(reason.reason_id)}
                activeOpacity={0.7}
              >
                <Text style={[styles.pillText, isSelected && styles.pillTextSelected]}>
                  {reason.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.subLabel}>DETALLES OPCIONALES</Text>
        <TextInput
          style={styles.textArea}
          value={details}
          onChangeText={onChangeDetails}
          placeholder="Explica brevemente..."
          multiline
          placeholderTextColor="#94A3B8"
        />

        <TouchableOpacity
          style={[styles.primaryActionButton, !selectedReasonId && styles.buttonDisabled]}
          onPress={onSubmit}
          disabled={!selectedReasonId || isSubmitting}
          activeOpacity={0.85}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryActionText}>Guardar motivo</Text>
          )}
        </TouchableOpacity>
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  modalTitleQuestion: { fontSize: FontSizes.title, fontWeight: FontWeights.bold, color: Colors.light.text, marginBottom: Spacing.fourteen },
  pillsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.oneAndHalf, marginBottom: Spacing.fourteen },
  pillButton: { paddingHorizontal: Spacing.twelve, paddingVertical: Spacing.two, borderRadius: BorderRadius.medium, borderWidth: 1, borderColor: Colors.shared.borderSubtle, backgroundColor: Colors.shared.inputSurface },
  pillButtonSelected: { borderColor: Colors.light.primary, backgroundColor: Colors.light.backgroundSelected },
  pillText: { fontSize: FontSizes.body, color: Colors.shared.textSubtle, fontWeight: FontWeights.medium },
  pillTextSelected: { color: Colors.light.primary, fontWeight: FontWeights.bold },
  subLabel: { fontSize: FontSizes.caption, fontWeight: FontWeights.bold, color: Colors.light.textSecondary, marginBottom: Spacing.oneAndHalf, letterSpacing: 0.8, marginTop: Spacing.ten },
  textArea: { borderWidth: 1, borderColor: Colors.shared.borderSubtle, borderRadius: BorderRadius.medium, padding: Spacing.twelve, height: 80, fontSize: FontSizes.bodyLarge, color: Colors.light.text, backgroundColor: Colors.shared.inputSurface, textAlignVertical: 'top', marginBottom: Spacing.twelve },
  primaryActionButton: { backgroundColor: Colors.light.primary, borderRadius: BorderRadius.button, height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: Spacing.ten, shadowColor: Colors.light.primary, shadowOffset: { width: 0, height: Spacing.one }, shadowOpacity: 0.2, elevation: 3 },
  primaryActionText: { color: Colors.shared.textOnPrimary, fontSize: FontSizes.section, fontWeight: FontWeights.bold },
  buttonDisabled: { opacity: 0.5 },
});