import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';

const BLUE = '#174A62';
const useNativeDriver = Platform.OS !== 'web';

/** Flow festejando: brazos arriba, confeti y un vaivén sutil de arriba a abajo. */
export function CelebratingMascot() {
  const [offset] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let cancelled = false;
    let loop: Animated.CompositeAnimation | null = null;
    const step = (toValue: number) =>
      Animated.timing(offset, {
        toValue,
        duration: 1100,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver,
      });

    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduceMotion) => {
        if (cancelled || reduceMotion) return;
        loop = Animated.loop(Animated.sequence([step(-6), step(0)]));
        loop.start();
      });

    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [offset]);

  return (
    <View style={styles.stage} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.confetti, styles.pill]} />
      <View style={[styles.confetti, styles.purpleDot]} />
      <View style={[styles.confetti, styles.orangeDotTop]} />
      <View style={[styles.confetti, styles.yellowSquare]} />
      <View style={[styles.confetti, styles.orangeDotLeft]} />
      <View style={[styles.confetti, styles.blueDot]} />

      <Animated.View style={[styles.mascot, { transform: [{ translateY: offset }] }]}>
        <View style={[styles.arm, styles.armLeft]} />
        <View style={[styles.arm, styles.armRight]} />
        <View style={styles.head}>
          <View style={styles.eyes}>
            <View style={styles.eye} />
            <View style={styles.eye} />
          </View>
          <View style={styles.mouth} />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    width: 150,
    height: 104,
  },
  mascot: {
    position: 'absolute',
    left: 23,
    top: 24,
    width: 104,
    height: 74,
  },
  head: {
    position: 'absolute',
    left: 15,
    top: 0,
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: BLUE,
    alignItems: 'center',
    paddingTop: 23,
    gap: 7,
    shadowColor: BLUE,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 4,
  },
  arm: {
    position: 'absolute',
    top: 0,
    width: 17,
    height: 44,
    borderRadius: 9,
    backgroundColor: BLUE,
  },
  armLeft: {
    left: 7,
    transform: [{ rotate: '-40deg' }],
  },
  armRight: {
    right: 7,
    transform: [{ rotate: '40deg' }],
  },
  eyes: {
    flexDirection: 'row',
    gap: 15,
  },
  eye: {
    width: 15,
    height: 8,
    borderTopWidth: 3.5,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderColor: '#FFFFFF',
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
  },
  mouth: {
    width: 29,
    height: 16,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
  },
  confetti: {
    position: 'absolute',
  },
  pill: {
    left: 34,
    top: 7,
    width: 8,
    height: 16,
    borderRadius: 4,
    backgroundColor: '#9CC3DB',
    transform: [{ rotate: '-25deg' }],
  },
  purpleDot: {
    left: 75,
    top: 0,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#B8A6EC',
  },
  orangeDotTop: {
    left: 124,
    top: 4,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#D97706',
  },
  yellowSquare: {
    left: 137,
    top: 28,
    width: 13,
    height: 13,
    borderRadius: 4,
    backgroundColor: '#FDE38A',
    transform: [{ rotate: '15deg' }],
  },
  orangeDotLeft: {
    left: 16,
    top: 36,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#D97706',
  },
  blueDot: {
    left: 10,
    top: 78,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#9CC3DB',
  },
});
