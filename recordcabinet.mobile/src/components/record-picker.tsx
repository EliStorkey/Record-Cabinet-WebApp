import * as Haptics from 'expo-haptics';
import { memo, useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import type { CabinetRecord } from '@/lib/api';
import { colors, gutter } from '@/lib/theme';
import { RecordRow } from './covers';
import { Button, Txt } from './ui';
import { Vinyl } from './vinyl';

/** More slices than this are too thin to tell apart. */
const MAX_SLICES = 24;
const SPIN_MS = 3800;
const SPIN_TURNS = 5;
/** How long the winning slice stays under the needle before it turns into the record. */
const HOLD_MS = 600;

// The turntable's layout, as fractions of its width
const DISC = { size: 0.72, inset: 0.05 };
const ARM = { x: 0.88, y: 0.12, length: 0.5, playing: 31 };

/** Where the needle touches the disc, in turns clockwise from the top. */
const NEEDLE = (() => {
  const centre = DISC.inset + DISC.size / 2;
  const swing = (ARM.playing * Math.PI) / 180;
  const x = ARM.x - ARM.length * Math.sin(swing) - centre;
  const y = ARM.y + ARM.length * Math.cos(swing) - centre;
  return Math.atan2(x, -y) / (2 * Math.PI);
})();

/** Steps of the golden angle keep neighbouring slices far apart in colour, however many there are. */
const sliceColor = (i: number) => `hsl(${Math.round((i * 137.508) % 360)}, 62%, ${[52, 42, 60][i % 3]}%)`;

/** The coloured wheel, with its slices clockwise from the top. */
const Slices = memo(function Slices({ count, size }: { count: number; size: number }) {
  const point = (i: number) => {
    const angle = (i / count) * 2 * Math.PI;
    return `${50 + 50 * Math.sin(angle)} ${50 - 50 * Math.cos(angle)}`;
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {Array.from({ length: count }, (_, i) => (
        <Path key={i} d={`M50 50 L${point(i)} A50 50 0 0 1 ${point(i + 1)} Z`} fill={sliceColor(i)} />
      ))}
      <Circle cx={50} cy={50} r={9} fill={colors.elevated} />
      <Circle cx={50} cy={50} r={2.5} fill={colors.text} />
    </Svg>
  );
});

/**
 * A turntable that spins a coloured wheel, then plays the record the needle lands on. Every record can
 * be picked: in a big collection, the wheel stands for a random few of them, the winner included.
 * Needs at least two records.
 */
export function RecordPicker({ records }: { records: CabinetRecord[] }) {
  const { width } = useWindowDimensions();
  const [turn] = useState(() => new Animated.Value(0));
  const [arm] = useState(() => new Animated.Value(0));
  const [reveal] = useState(() => new Animated.Value(0));
  const [pickedId, setPickedId] = useState<number | null>(null);
  const [picking, setPicking] = useState(false);
  const slices = Math.min(records.length, MAX_SLICES);

  // Looked up each time, so an edited or removed record never shows out of date
  const picked = picking ? undefined : records.find((r) => r.id === pickedId);

  useEffect(
    () => () => {
      for (const value of [turn, arm, reveal]) value.stopAnimation();
    },
    [turn, arm, reveal],
  );

  async function pick() {
    setPicking(true);
    // Any record but the one just played
    const choices = records.filter((r) => r.id !== pickedId);
    const winner = choices[Math.floor(Math.random() * choices.length)];
    const slice = records.length > slices ? Math.floor(Math.random() * slices) : records.indexOf(winner);
    // Stop somewhere inside the slice, clear of its edges
    const spot = (slice + 0.2 + Math.random() * 0.6) / slices;
    const stop = (NEEDLE - spot + 1) % 1;

    const show = () => {
      setPickedId(winner.id);
      setPicking(false);
    };

    if (await AccessibilityInfo.isReduceMotionEnabled()) {
      turn.setValue(stop);
      arm.setValue(1);
      reveal.setValue(1);
      show();
      return;
    }

    const swing = (toValue: number, duration: number) =>
      Animated.timing(arm, { toValue, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: true });

    reveal.setValue(0);
    turn.stopAnimation((value) => {
      turn.setValue(value % 1);
      Animated.parallel([
        Animated.timing(turn, {
          toValue: SPIN_TURNS + stop,
          duration: SPIN_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.sequence([swing(0, 400), Animated.delay(600), swing(1, 900)]),
      ]).start(({ finished }) => {
        if (!finished) return;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        Animated.delay(HOLD_MS).start(({ finished: held }) => {
          if (!held) return;
          show();
          Animated.timing(reveal, { toValue: 1, duration: 650, useNativeDriver: true }).start();
        });
      });
    });
  }

  const deck = Math.min(width - gutter * 2, 380);
  const disc = deck * DISC.size;
  const armLength = deck * ARM.length;
  const discRotation = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  // The wheel is gone before the record appears, so neither shows through the other
  const wheelOpacity = reveal.interpolate({ inputRange: [0, 0.4], outputRange: [1, 0], extrapolate: 'clamp' });
  const recordOpacity = reveal.interpolate({ inputRange: [0.4, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  const armRotation = arm.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${ARM.playing}deg`] });

  return (
    <View style={{ paddingHorizontal: gutter, gap: 14 }}>
      <Txt variant="title">Pick a random record</Txt>

      {/* Tapping the turntable works too; screen readers get the button below */}
      <Pressable
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        disabled={picking}
        onPress={pick}
        style={[styles.deck, { width: deck, height: deck * (DISC.size + DISC.inset * 2) }]}
      >
        <View style={{ position: 'absolute', left: deck * DISC.inset, top: deck * DISC.inset }}>
          <Animated.View style={{ opacity: wheelOpacity, transform: [{ rotate: discRotation }] }}>
            <Slices count={slices} size={disc} />
          </Animated.View>
          {picked && (
            <Animated.View style={{ position: 'absolute', opacity: recordOpacity }}>
              <Vinyl size={disc} cover={picked.coverImageUrl} look={picked.look} seed={picked.id} />
            </Animated.View>
          )}
        </View>

        {/* Twice the arm's length and centred on the pivot, so it swings from its top end */}
        <Animated.View
          style={[
            styles.armBox,
            {
              left: deck * ARM.x - 15,
              top: deck * ARM.y - armLength,
              height: armLength * 2,
              transform: [{ rotate: armRotation }],
            },
          ]}
        >
          <View style={[styles.arm, { top: armLength, height: armLength }]} />
          <View style={[styles.head, { top: armLength * 2 - 28 }]} />
          <View style={[styles.needle, { top: armLength * 2 - 4 }]} />
          <View style={[styles.pivot, { top: armLength - 15 }]} />
        </Animated.View>
      </Pressable>

      <View accessibilityLiveRegion="polite" style={styles.result}>
        {picked ? (
          <RecordRow record={picked} />
        ) : (
          <Txt color={colors.textSecondary} style={{ textAlign: 'center' }}>
            {picking ? 'Finding you something to play' : "Can't decide what to play? Give it a spin."}
          </Txt>
        )}
      </View>
      <Button label={picked ? 'Spin again' : 'Spin'} busy={picking} onPress={pick} />
    </View>
  );
}

const styles = StyleSheet.create({
  deck: {
    alignSelf: 'center',
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: colors.elevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  armBox: { position: 'absolute', width: 30, alignItems: 'center' },
  arm: { position: 'absolute', width: 5, borderRadius: 3, backgroundColor: '#b9bbc3' },
  head: { position: 'absolute', width: 14, height: 26, borderRadius: 3, backgroundColor: colors.text },
  needle: { position: 'absolute', width: 4, height: 6, borderRadius: 2, backgroundColor: colors.text },
  pivot: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.borderStrong,
    borderWidth: 6,
    borderColor: '#4a4f5e',
  },
  // Room for the result, so the page doesn't jump when it appears
  result: {
    minHeight: 82,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
});
