import { Feather } from '@expo/vector-icons';
import DateTimePicker, {
  DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { BrandHeader } from '@/components/ui/BrandHeader';
import { Screen } from '@/components/ui/Screen';
import { BackButton } from '@/components/ui/BackButton';
import { useAuth } from '@/contexts/auth-context';
import {
  getAvailability,
  getWeeklyAvailabilityMinutes,
} from '@/services/api/availability';
import { GoalFormCard } from '@/components/features/GoalFormCard';
import { GoalSettingsRow } from '@/components/features/GoalSettingsRow';
import { FlowMascotAvatar } from '@/components/features/FlowMascotAvatar';

type Priority = 'baja' | 'media' | 'alta';

export default function CreateGoalScreen() {
  const [title, setTitle] = useState('Crear una aplicación web');
  const [priority, setPriority] = useState<Priority>('media');
  const [weeklyHours, setWeeklyHours] = useState<number | null>(null);
  const [isLoadingAvailability, setIsLoadingAvailability] = useState(true);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const [targetDate, setTargetDate] = useState<Date | null>(new Date(2026, 11, 30));
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const { token } = useAuth();

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!token) return undefined;

      getAvailability(token)
        .then((slots) => {
          if (!active) return;
          setWeeklyHours(
            slots.length > 0 ? getWeeklyAvailabilityMinutes(slots) / 60 : null,
          );
          setAvailabilityError(null);
        })
        .catch((error: unknown) => {
          if (!active) return;
          setWeeklyHours(null);
          setAvailabilityError(
            error instanceof Error ? error.message : 'No se pudo consultar la disponibilidad.',
          );
        })
        .finally(() => {
          if (active) setIsLoadingAvailability(false);
        });

      return () => {
        active = false;
      };
    }, [token]),
  );

  const isAvailabilityLoading = isLoadingAvailability && Boolean(token);
  const availabilityErrorMessage =
    availabilityError ??
    (!token ? 'Inicia sesión para consultar la disponibilidad.' : null);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const formattedDate = targetDate
    ? targetDate.toLocaleDateString('es-ES', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '';

  const handleDateValueChange = (
    _event: DateTimePickerEvent,
    selectedDate?: Date,
  ) => {
    if (Platform.OS === 'android') {
      setShowDatePicker(false);
    }
    if (selectedDate) {
      setTargetDate(selectedDate);
    }
  };

  const handleCreatePlan = () => {
    const cleanTitle = title.trim();

    if (!cleanTitle) {
      setErrorMessage('Por favor, cuéntanos qué quieres conseguir.');
      return;
    }

    setErrorMessage('');

    router.push({
      pathname: '/availability',
      params: {
        title: cleanTitle,
        description: cleanTitle,
        priority,
        targetDate: targetDate
          ? [
              targetDate.getFullYear(),
              String(targetDate.getMonth() + 1).padStart(2, '0'),
              String(targetDate.getDate()).padStart(2, '0'),
            ].join('-')
          : '',
      },
    });
  };

  return (
    <Screen style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.container}>
            {/* Cabecera superior con BackButton unificado y la marca */}
            <View style={styles.topRow}>
              <BackButton />
              <BrandHeader showTagline={false} />
            </View>

            <View style={styles.avatarContainer}>
              <FlowMascotAvatar />
            </View>

            <View style={styles.titleSection}>
              <Text style={styles.badge}>CUÉNTAME TU META</Text>
              <Text style={styles.mainTitle}>¿Qué quieres conseguir?</Text>
              <Text style={styles.subtitle}>
                Puede ser algo que quieras aprender, crear o alcanzar. Yo lo
                convertiré en un camino claro.
              </Text>
            </View>

            {/* Componente 1: Tarjeta de Objetivo */}
            <GoalFormCard
              title={title}
              onChangeTitle={(text) => {
                setTitle(text);
                if (errorMessage) setErrorMessage('');
              }}
              isFocused={isInputFocused}
              onFocus={() => setIsInputFocused(true)}
              onBlur={() => setIsInputFocused(false)}
              hasError={Boolean(errorMessage)}
            />

            {errorMessage ? (
              <Text style={styles.errorText}>{errorMessage}</Text>
            ) : null}

            {/* Componente 2: Configuración (Prioridad y Horas) */}
            <GoalSettingsRow
              priority={priority}
              onSelectPriority={setPriority}
              weeklyHours={weeklyHours}
              onChangeHours={(newHours) => setWeeklyHours(newHours)}
              isLoadingAvailability={isAvailabilityLoading}
              availabilityErrorMessage={availabilityErrorMessage}
            />

            {/* Fecha Límite */}
            <View style={styles.fieldSection}>
              <Text style={styles.fieldLabel}>FECHA LÍMITE</Text>
              <Pressable
                onPress={() => setShowDatePicker(true)}
                style={styles.datePickerButton}
              >
                <Feather name="calendar" size={18} color="#8FA3B8" style={styles.dateIcon} />
                <Text
                  style={[
                    styles.dateText,
                    !targetDate && styles.datePlaceholder,
                  ]}
                >
                  {targetDate ? formattedDate : 'Seleccionar fecha'}
                </Text>
                <Feather name="chevron-right" size={18} color="#8FA3B8" />
              </Pressable>

              {targetDate ? (
                <TouchableOpacity
                  onPress={() => setTargetDate(null)}
                  style={styles.clearDateBtn}
                >
                  <Text style={styles.clearDateText}>Quitar fecha</Text>
                </TouchableOpacity>
              ) : null}

              {showDatePicker && Platform.OS === 'ios' ? (
                <View style={styles.iosPickerContainer}>
                  <DateTimePicker
                    value={targetDate ?? today}
                    mode="date"
                    display="spinner"
                    minimumDate={today}
                    onChange={handleDateValueChange}
                    locale="es-ES"
                  />
                  <TouchableOpacity
                    style={styles.iosDoneBtn}
                    onPress={() => setShowDatePicker(false)}
                  >
                    <Text style={styles.iosDoneText}>Listo</Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              {showDatePicker && Platform.OS === 'android' ? (
                <DateTimePicker
                  value={targetDate ?? today}
                  mode="date"
                  display="default"
                  minimumDate={today}
                  onChange={handleDateValueChange}
                />
              ) : null}
            </View>

            <View style={styles.infoBanner}>
              <Feather name="compass" size={16} color="#174A62" style={styles.bannerIcon} />
              <View style={styles.bannerTextContainer}>
                <Text style={styles.bannerTitle}>
                  Un objetivo claro es el primer paso.
                </Text>
                <Text style={styles.bannerSubtitle}>
                  No te preocupes, podrás avanzar a tu ritmo.
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.submitButton}
              onPress={handleCreatePlan}
              activeOpacity={0.85}
            >
              <Text style={styles.submitButtonText}>Configurar disponibilidad</Text>
              <Feather name="arrow-right" size={20} color="#FFFFFF" style={styles.buttonArrow} />
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: '#FAF6F0',
    flex: 1,
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingVertical: 24,
  },
  container: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    gap: 16,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  avatarContainer: {
    alignItems: 'center',
    marginVertical: 2,
  },
  titleSection: {
    alignItems: 'center',
    marginBottom: 2,
  },
  badge: {
    fontSize: 11,
    fontWeight: '800',
    color: '#174A62',
    letterSpacing: 1.2,
    marginBottom: 4,
    textAlign: 'center',
  },
  mainTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F2C40',
    marginBottom: 4,
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    color: '#627D98',
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 8,
  },
  errorText: {
    fontSize: 12,
    color: '#D97A7A',
    fontWeight: '600',
    marginTop: -8,
    marginLeft: 4,
  },
  fieldSection: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#174A62',
    letterSpacing: 1.2,
  },
  datePickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1.2,
    borderColor: '#E2E8F0',
    paddingHorizontal: 16,
    height: 48,
  },
  dateIcon: {
    marginRight: 10,
  },
  dateText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#0F2C40',
  },
  datePlaceholder: {
    color: '#94A3B8',
    fontWeight: '400',
  },
  clearDateBtn: {
    alignSelf: 'flex-start',
    marginTop: 2,
  },
  clearDateText: {
    fontSize: 12,
    color: '#174A62',
    fontWeight: '700',
  },
  iosPickerContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  iosDoneBtn: {
    alignSelf: 'flex-end',
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: '#D8ECF8',
    borderRadius: 10,
  },
  iosDoneText: {
    color: '#174A62',
    fontWeight: '700',
    fontSize: 12,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EBF5FB',
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  bannerIcon: {
    marginTop: 2,
  },
  bannerTextContainer: {
    flex: 1,
  },
  bannerTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F2C40',
  },
  bannerSubtitle: {
    fontSize: 11,
    color: '#627D98',
    marginTop: 2,
  },
  submitButton: {
    backgroundColor: '#174A62',
    height: 50,
    borderRadius: 18,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 2,
    shadowColor: '#174A62',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    elevation: 3,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  buttonArrow: {
    marginLeft: 8,
  },
});