/**
 * Theme configuration for FlowStep.
 * Includes colors, typography, spacing and layout constants.
 */

// theme.ts
import '@/global.css';
import { Platform } from 'react-native';

export const Colors = {
  light: {
    // Base
    text: '#0F2C40',
    background: '#FAF6F0', // Fondo crema suave
    cardBackground: '#FFFFFF',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#D8ECF8',
    textSecondary: '#627D98',
    textMuted: '#8FA3B8',

    // Brand
    primary: '#174A62', // Azul marino/petróleo del botón
    primaryHover: '#0E3345',
    accentBlue: '#D8ECF8', // Celeste para blobs de fondo

    // UI
    border: '#E2E8F0',

    // States
    success: '#69A98B',
    warning: '#E7A66B',
    error: '#D97A7A',
  },
  dark: {
    text: '#FAF6F0',
    background: '#0F2C40',
    cardBackground: '#174A62',
    backgroundElement: '#174A62',
    backgroundSelected: '#244B70',
    textSecondary: '#A0AEC0',
    textMuted: '#718096',

    primary: '#78B9D6',
    primaryHover: '#4D8BC6',
    accentBlue: '#244B70',

    border: '#2D3748',

    success: '#78B99A',
    warning: '#E7B77F',
    error: '#E28C8C',
  },
  shared: {
    textOnPrimary: '#FFFFFF',
    textSubtle: '#486581',
    textSlate: '#475569',
    placeholderText: '#94A3B8',
    borderSubtle: '#CBD5E1',
    inputSurface: '#F8FAFC',
    infoSurface: '#EBF5FB',
    successStrong: '#38A169',
    errorStrong: '#C53030',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  oneAndHalf: 6,
  two: 8,
  ten: 10,
  twelve: 12,
  fourteen: 14,
  three: 16,
  eighteen: 18,
  twenty: 20,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BorderRadius = {
  small: 10,
  medium: 12,
  input: 14,
  button: 16,
  feature: 18,
  card: 20,
  large: 24,
  modal: 28,
} as const;

export const FontSizes = {
  micro: 9,
  caption: 10,
  small: 11,
  body: 12,
  bodyLarge: 13,
  input: 14,
  section: 15,
  title: 16,
  time: 22,
  separator: 24,
} as const;

export const FontWeights = {
  regular: '400',
  medium: '600',
  semibold: '700',
  bold: '800',
} as const;

export const BottomTabInset = Platform.select({
  ios: 50,
  android: 80,
}) ?? 0;

export const MaxContentWidth = 800;
