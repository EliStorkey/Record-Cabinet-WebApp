import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';

import type { VinylLook } from '@/lib/api';
import { PLAIN } from '@/lib/looks';
import { colors } from '@/lib/theme';
import { Cover } from './covers';
import { LiquidVinyl } from './liquid-vinyl';
import { VinylArt } from './vinyl-art';

/** One turn of the record. */
const TURN_MS = 9000;

/** Loops a value from 0 to 1. Stays at 0 when the phone asks for reduced motion. */
function useSpin() {
  const [value] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let cancelled = false;
    const animation = Animated.loop(Animated.timing(value, { toValue: 1, duration: TURN_MS, easing: Easing.linear, useNativeDriver: true }));
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!reduced && !cancelled) animation.start();
    });
    return () => {
      cancelled = true;
      animation.stop();
    };
  }, [value]);

  return value;
}

/** A spinning record: plain black as in the web app, or in the look its owner gave it. */
export function Vinyl({
  size,
  cover,
  look = null,
  seed = 1,
}: {
  size: number;
  cover: string | null;
  look?: VinylLook | null;
  /** Decides where splatter and glitter fall, so use the record's id. */
  seed?: number;
}) {
  const spin = useSpin();
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const label = size * 0.38;
  const showsCover = !!cover && !look?.labelColor;

  return (
    <View importantForAccessibility="no-hide-descendants" style={[styles.center, { width: size, height: size }]}>
      {look?.pattern === 'Liquid' ? (
        <LiquidVinyl look={look} size={size} turnMs={TURN_MS} />
      ) : (
        <Animated.View style={[styles.layer, { transform: [{ rotate }] }]}>
          <VinylArt look={look ?? PLAIN} size={size} seed={seed} />
        </Animated.View>
      )}

      <Animated.View
        style={[
          styles.label,
          { width: label, height: label, borderRadius: label / 2, transform: [{ rotate }] },
          !!look?.labelColor && { backgroundColor: look.labelColor },
        ]}
      >
        {showsCover ? (
          <Cover uri={cover} size={label} radius={label / 2} />
        ) : (
          // An off-centre mark, so the spin is visible
          <View style={{ width: label * 0.4, height: 2, marginTop: label * 0.5, backgroundColor: colors.canvas }} />
        )}
      </Animated.View>
      <View style={[styles.spindle, { width: size * 0.05, height: size * 0.05 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  layer: { position: 'absolute' },
  label: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.accent },
  spindle: { position: 'absolute', borderRadius: 99, backgroundColor: colors.canvas },
});
