import { useIsFocused } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  SensorType,
  createAnimatedComponent,
  useAnimatedProps,
  useAnimatedSensor,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, Path } from 'react-native-svg';

import type { VinylLook, VinylShape } from '@/lib/api';
import { bubblesPath, createLiquid, findLevels, liquidPath, stepLiquid, type Levels } from '@/lib/liquid';
import { OUTLINES, Pressing, ShapeClip } from './vinyl-art';

const AnimatedPath = createAnimatedComponent(Path);

/** The hollow for the liquid is slightly smaller than the record around it. */
const HOLLOW = 0.94;

/** Whether a point, measured from the middle, is inside the outline. */
function isInside(shape: VinylShape, x: number, y: number) {
  if (shape === 'Round') return Math.hypot(x, y) < 50;
  const corners = OUTLINES[shape].slice(1, -1).split('L').map((p) => p.split(' ').map((value) => Number(value) - 50));
  let inside = false;
  corners.forEach(([ax, ay], i) => {
    const [bx, by] = corners[(i + 1) % corners.length];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  });
  return inside;
}

const levelsByShape: Partial<Record<VinylShape, Levels>> = {};
const levelsFor = (shape: VinylShape) => (levelsByShape[shape] ??= findLevels((x, y) => isInside(shape, x, y)));

/** A turning, see-through record with liquid inside that answers to tilting and shaking the phone. */
export function LiquidVinyl({ look, size, turnMs }: { look: VinylLook; size: number; turnMs: number }) {
  const { shape } = look;
  const levels = useMemo(() => levelsFor(shape), [shape]);
  const gravity = useAnimatedSensor(SensorType.GRAVITY, { interval: 16 }).sensor;
  const shake = useAnimatedSensor(SensorType.ACCELEROMETER, { interval: 16 }).sensor;
  const reducedMotion = useReducedMotion();
  const focused = useIsFocused();

  const liquid = useSharedValue(createLiquid());
  const turned = useSharedValue(0);
  const spin = (2 * Math.PI) / (turnMs / 1000);

  const frames = useFrameCallback(({ timeSincePreviousFrame }) => {
    const seconds = Math.min((timeSincePreviousFrame ?? 16) / 1000, 0.05);
    const down = gravity.get();
    const push = shake.get();
    // Both point the way things are thrown, with y up the phone; on screen y goes down.
    // No reading at all means there is no sensor, so treat the phone as upright
    const pull =
      down.x === 0 && down.y === 0 && down.z === 0
        ? { x: 0, y: 9.81 }
        : { x: down.x + push.x, y: -(down.y + push.y) };
    turned.set((turned.get() + spin * seconds) % (2 * Math.PI));
    liquid.modify((state) => {
      'worklet';
      stepLiquid(state, pull, spin, seconds);
      return state;
    }, true);
  }, false);

  // Nothing runs behind another screen
  const moving = focused && !reducedMotion;
  useEffect(() => {
    frames.setActive(moving);
  }, [frames, moving]);

  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${turned.get()}rad` }] }));
  const body = useAnimatedProps(() => ({ d: liquidPath(liquid.get(), turned.get(), levels) }));
  const bubbles = useAnimatedProps(() => ({ d: bubblesPath(liquid.get(), turned.get()) }));

  return (
    <Animated.View style={[styles.layer, turn]}>
      <Svg width={size} height={size} viewBox="0 0 100 100" style={{ overflow: 'visible' }}>
        <ShapeClip shape={shape} />
        <Defs>
          <ClipPath id={`${shape}-hollow`}>
            <Path d={OUTLINES[shape]} transform={`translate(50 50) scale(${HOLLOW}) translate(-50 -50)`} />
          </ClipPath>
        </Defs>
        <Path d={OUTLINES[shape]} fill={look.color} />
        <G clipPath={`url(#${shape}-hollow)`}>
          <Path d="M-5 -5H105V105H-5Z" fill="#1b1d23" fillOpacity={0.86} />
          <AnimatedPath animatedProps={body} fill={look.accent} stroke="#fff" strokeOpacity={0.45} strokeWidth={0.7} />
          <AnimatedPath animatedProps={bubbles} fill="#fff" fillOpacity={0.35} />
        </G>
        <Pressing shape={shape} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({ layer: { position: 'absolute' } });
