import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  View,
  Platform,
} from 'react-native';
import {
  BorderRadius,
  Colors,
  FontSizes,
  FontWeights,
  Spacing,
} from '@/constants/theme';

interface AuthInputProps extends TextInputProps {
  label: string;
  icon: keyof typeof Feather.glyphMap;
  error?: string;
  isPassword?: boolean;
  showPassword?: boolean;
  onTogglePassword?: () => void;
}

export function AuthInput({
  label,
  icon,
  error,
  isPassword,
  showPassword,
  onTogglePassword,
  ...props
}: AuthInputProps) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={styles.fieldContainer}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[
          styles.inputWrapper,
          isFocused && styles.inputFocused,
          error ? styles.inputError : null,
        ]}
      >
        <Feather
          name={icon}
          size={18}
          color={isFocused ? Colors.light.primary : Colors.light.textMuted}
          style={styles.inputIcon}
        />
        <TextInput
          {...props}
          secureTextEntry={isPassword && !showPassword}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          style={styles.input}
          placeholderTextColor={Colors.shared.placeholderText}
        />
        {isPassword && onTogglePassword && (
          <TouchableOpacity onPress={onTogglePassword} style={styles.eyeBtn}>
            <Feather
              name={showPassword ? 'eye-off' : 'eye'}
              size={18}
              color={Colors.light.textMuted}
            />
          </TouchableOpacity>
        )}
      </View>
      {error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  fieldContainer: {
    gap: Spacing.oneAndHalf,
  },
  label: {
    fontSize: FontSizes.bodyLarge,
    fontWeight: FontWeights.semibold,
    color: Colors.light.text,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.2,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.button,
    paddingHorizontal: Spacing.three,
    height: 52,
    backgroundColor: Colors.light.cardBackground,
  },
  inputFocused: {
    borderColor: Colors.light.primary,
    borderWidth: 1.5,
  },
  inputError: {
    borderColor: Colors.light.error,
  },
  inputIcon: {
    marginRight: Spacing.ten,
  },
  eyeBtn: {
    padding: Spacing.one,
  },
  input: {
    flex: 1,
    height: '100%',
    fontSize: FontSizes.input,
    color: Colors.light.text,
    ...(Platform.OS === 'web'
      ? ({
          outlineStyle: 'none',
          outlineWidth: 0,
          outlineColor: 'transparent',
        } as any)
      : {}),
  },
  errorText: {
    fontSize: FontSizes.body,
    color: Colors.light.error,
    marginTop: 2,
  },
});