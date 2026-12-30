import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';

import { colors } from '@/lib/theme';
import { Cover } from './covers';

const GROOVES = [0.94, 0.84, 0.74, 0.64, 0.54];

/** The spinning record from the web app. Stays still when the phone asks for reduced motion. */
export function Vinyl({ size, cover }: { size: number; cover: string | null }) {
  const [spin] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let cancelled = false;
    const animation = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: true }),
    );
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!reduced && !cancelled) animation.start();
    });
    return () => {
      cancelled = true;
      animation.stop();
    };
  }, [spin]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const label = size * 0.38;

  return (
    <Animated.View
      importantForAccessibility="no-hide-descendants"
      style={[styles.disc, { width: size, height: size, borderRadius: size / 2, transform: [{ rotate }] }]}
    >
      {GROOVES.map((scale) => (
        <View
          key={scale}
          style={[
            styles.groove,
            { width: size * scale, height: size * scale, borderRadius: (size * scale) / 2 },
          ]}
        />
      ))}
      <View style={[styles.label, { width: label, height: label, borderRadius: label / 2 }]}>
        {cover ? (
          <Cover uri={cover} size={label} radius={label / 2} />
        ) : (
          // An off-centre mark, so the spin is visible
          <View style={{ width: label * 0.4, height: 2, marginTop: label * 0.5, backgroundColor: colors.canvas }} />
        )}
      </View>
      <View style={[styles.spindle, { width: size * 0.05, height: size * 0.05 }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  disc: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#111216', borderWidth: 1, borderColor: '#2b2e38' },
  groove: { position: 'absolute', borderWidth: 1, borderColor: '#23262e' },
  label: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.accent },
  spindle: { position: 'absolute', borderRadius: 99, backgroundColor: colors.canvas },
});
