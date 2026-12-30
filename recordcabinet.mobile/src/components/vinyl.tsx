import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';

import type { VinylLook } from '@/lib/api';
import { colors } from '@/lib/theme';
import { Cover } from './covers';
import { LiquidArt, VinylArt, ZOETROPE_FRAMES } from './vinyl-art';

const GROOVES = [0.94, 0.84, 0.74, 0.64, 0.54];
const TURN_MS = 9000;
/** Ten frames a second. */
const ZOETROPE_MS = ZOETROPE_FRAMES * 100;

/** Loops a value from 0 to 1. Stays at 0 when the phone asks for reduced motion. */
function useLoop(duration: number, easing: (value: number) => number) {
  const [value] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let cancelled = false;
    value.setValue(0);
    const animation = Animated.loop(Animated.timing(value, { toValue: 1, duration, easing, useNativeDriver: true }));
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!reduced && !cancelled) animation.start();
    });
    return () => {
      cancelled = true;
      animation.stop();
    };
  }, [value, duration, easing]);

  return value;
}

const frameByFrame = (value: number) => Math.floor(value * ZOETROPE_FRAMES) / ZOETROPE_FRAMES;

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
  const spin = useLoop(TURN_MS, Easing.linear);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const label = size * 0.38;
  const showsCover = !!cover && !look?.labelColor;

  return (
    <View importantForAccessibility="no-hide-descendants" style={[styles.center, { width: size, height: size }]}>
      {look?.pattern === 'Liquid' && <Liquid color={look.accent} size={size} spin={spin} />}
      {look?.pattern === 'Zoetrope' ? (
        <Zoetrope look={look} size={size} seed={seed} />
      ) : look ? (
        <Animated.View style={[styles.layer, { transform: [{ rotate }] }]}>
          <VinylArt look={look} size={size} seed={seed} />
        </Animated.View>
      ) : (
        <View style={[styles.layer, styles.disc, { width: size, height: size, borderRadius: size / 2 }]}>
          {GROOVES.map((scale) => (
            <View
              key={scale}
              style={[
                styles.groove,
                { width: size * scale, height: size * scale, borderRadius: (size * scale) / 2 },
              ]}
            />
          ))}
        </View>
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

/** Sloshes from side to side instead of turning with the record. */
function Liquid({ color, size, spin }: { color: string; size: number; spin: Animated.Value }) {
  const rotate = spin.interpolate({
    inputRange: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1],
    outputRange: ['0deg', '6deg', '9deg', '6deg', '0deg', '-6deg', '-9deg', '-6deg', '0deg'],
  });
  return (
    <Animated.View style={[styles.layer, { transform: [{ rotate }] }]}>
      <LiquidArt color={color} size={size} />
    </Animated.View>
  );
}

function Zoetrope({ look, size, seed }: { look: VinylLook; size: number; seed: number }) {
  const step = useLoop(ZOETROPE_MS, frameByFrame);
  const rotate = step.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <Animated.View style={[styles.layer, { transform: [{ rotate }] }]}>
      <VinylArt look={look} size={size} seed={seed} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  layer: { position: 'absolute' },
  disc: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#111216', borderWidth: 1, borderColor: '#2b2e38' },
  groove: { position: 'absolute', borderWidth: 1, borderColor: '#23262e' },
  label: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.accent },
  spindle: { position: 'absolute', borderRadius: 99, backgroundColor: colors.canvas },
});
