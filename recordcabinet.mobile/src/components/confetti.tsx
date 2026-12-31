import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';

import { colors } from '@/lib/theme';

const COLORS = [colors.gold, colors.accentBright, colors.sage, '#5aa9f0', '#e86bb0'];

/** One burst, falling over whatever is behind it. */
export function Confetti() {
  const { width, height } = useWindowDimensions();
  const [fall] = useState(() => new Animated.Value(0));
  const [pieces] = useState(() =>
    Array.from({ length: 44 }, (_, i) => ({
      x: Math.random(),
      drift: (Math.random() - 0.5) * 160,
      start: Math.random() * 0.35,
      turns: 1 + Math.random() * 3,
      color: COLORS[i % COLORS.length],
      round: i % 3 === 0,
    })),
  );

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (reduced) return;
      Animated.timing(fall, { toValue: 1, duration: 3200, easing: Easing.linear, useNativeDriver: true }).start();
    });
  }, [fall]);

  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none', overflow: 'hidden' }]}>
      {pieces.map((piece, i) => {
        const during = (from: number, to: number) =>
          fall.interpolate({ inputRange: [piece.start, piece.start + 0.65], outputRange: [from, to], extrapolate: 'clamp' });
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              top: -20,
              left: piece.x * width,
              width: 9,
              height: piece.round ? 9 : 15,
              borderRadius: piece.round ? 5 : 2,
              backgroundColor: piece.color,
              transform: [
                { translateY: during(0, height + 40) },
                { translateX: during(0, piece.drift) },
                {
                  rotate: fall.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${piece.turns * 360}deg`] }),
                },
              ],
            }}
          />
        );
      })}
    </View>
  );
}
