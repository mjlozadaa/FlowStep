import { ReactNode } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '@/constants/theme';

type ScreenProps = {
  children: ReactNode;
  style?: ViewStyle;
  contentContainerStyle?: ViewStyle;
};

export function Screen({ children, style, contentContainerStyle }: ScreenProps) {
  const content =
    contentContainerStyle === undefined ? (
      children
    ) : (
      <View style={[styles.contentContainer, contentContainerStyle]}>
        {children}
      </View>
    );

  return (
    <SafeAreaView style={[styles.container, style]} edges={['top', 'left', 'right']}>
      {content}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
    paddingHorizontal: 16,
  },
  contentContainer: {
    flex: 1,
  },
});