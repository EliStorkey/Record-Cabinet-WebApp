import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { colors } from '@/lib/theme';

export type Mood = 'sleepy' | 'happy' | 'party';

/** The record who cheers the listener on. */
export function Spinny({ mood, size }: { mood: Mood; size: number }) {
  const [bob] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let cancelled = false;
    const step = (toValue: number) =>
      Animated.timing(bob, {
        toValue,
        duration: mood === 'party' ? 260 : 1500,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      });
    const animation = Animated.loop(Animated.sequence([step(1), step(-1)]));
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!reduced && !cancelled) animation.start();
    });
    return () => {
      cancelled = true;
      animation.stop();
    };
  }, [bob, mood]);

  const tilt = mood === 'party' ? 12 : 4;
  const rotate = bob.interpolate({ inputRange: [-1, 1], outputRange: [`-${tilt}deg`, `${tilt}deg`] });

  return (
    <Animated.View style={{ width: size, height: size, transform: [{ rotate }] }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Circle cx={50} cy={50} r={48} fill="#1d2027" stroke="#3a3f4c" strokeWidth={1.5} />
        {[43, 38, 33].map((r) => (
          <Circle key={r} cx={50} cy={50} r={r} fill="none" stroke="#343946" strokeWidth={0.8} />
        ))}
        <Circle cx={50} cy={50} r={28} fill={mood === 'party' ? colors.gold : colors.accentBright} />
        <Face mood={mood} />
      </Svg>
    </Animated.View>
  );
}

function Face({ mood }: { mood: Mood }) {
  const line = { stroke: colors.canvas, strokeWidth: 3.2, strokeLinecap: 'round', fill: 'none' } as const;
  if (mood === 'sleepy') {
    return (
      <G>
        <Path d="M35 47 q4 4 8 0 M57 47 q4 4 8 0" {...line} />
        <Path d="M46 60 h8" {...line} />
      </G>
    );
  }
  return (
    <G>
      {mood === 'party' ? (
        <Path d="M35 48 q4 -6 8 0 M57 48 q4 -6 8 0" {...line} />
      ) : (
        <>
          <Circle cx={39.5} cy={46} r={4} fill={colors.canvas} />
          <Circle cx={60.5} cy={46} r={4} fill={colors.canvas} />
          <Circle cx={41} cy={44.6} r={1.3} fill="#fff" />
          <Circle cx={62} cy={44.6} r={1.3} fill="#fff" />
        </>
      )}
      <Path d="M40 56 q10 14 20 0 z" fill={colors.canvas} stroke={colors.canvas} strokeWidth={2} strokeLinejoin="round" />
    </G>
  );
}

/** Spinny inside a ring with one part for each album of the weekly goal. */
export function GoalRing({ done, goal, size }: { done: number; goal: number; size: number }) {
  const mood: Mood = done >= goal ? 'party' : done > 0 ? 'happy' : 'sleepy';
  const around = 2 * Math.PI * 45;
  const gap = goal > 1 ? 13 : 0;
  const part = around / goal - gap;

  return (
    <View
      accessible
      accessibilityLabel={`${done} of ${goal} albums this week`}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
        {Array.from({ length: goal }, (_, i) => (
          <Circle
            key={i}
            cx={50}
            cy={50}
            r={45}
            fill="none"
            stroke={i < done ? (done >= goal ? colors.gold : colors.accentBright) : colors.borderStrong}
            strokeWidth={7}
            strokeLinecap={goal > 1 ? 'round' : 'butt'}
            strokeDasharray={[part, around - part]}
            transform={`rotate(${-90 + ((i * (part + gap) + gap / 2) / around) * 360} 50 50)`}
          />
        ))}
      </Svg>
      <Spinny mood={mood} size={size * 0.72} />
    </View>
  );
}
