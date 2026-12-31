import { Ionicons } from '@expo/vector-icons';
import { useImperativeHandle, useState, type Ref } from 'react';
import { Animated, PanResponder, StyleSheet, View, useWindowDimensions } from 'react-native';

import type { Suggestion } from '@/lib/api';
import { colors } from '@/lib/theme';
import { Cover } from './covers';
import { Txt, type IconName } from './ui';

export type Swipe = 'left' | 'right' | 'up';

export type SwipeCardHandle = {
  /** Sends the card off as if it had been swiped. */
  fly: (direction: Swipe) => void;
  /** Brings it back. */
  comeBack: () => void;
};

const FAR_ENOUGH = 96;
const FAST_ENOUGH = 0.7;

function directionOf(dx: number, dy: number, vx: number, vy: number): Swipe | null {
  if (-dy > Math.abs(dx) && (dy < -FAR_ENOUGH || (vy < -FAST_ENOUGH && dy < -30))) return 'up';
  if (Math.abs(dx) < Math.abs(dy)) return null;
  if (dx > FAR_ENOUGH || (vx > FAST_ENOUGH && dx > 30)) return 'right';
  if (dx < -FAR_ENOUGH || (vx < -FAST_ENOUGH && dx < -30)) return 'left';
  return null;
}

/** An album that can be dragged off to the left, right or top. */
export function SwipeCard({
  suggestion,
  size,
  onSwipe,
  ref,
}: {
  suggestion: Suggestion;
  size: number;
  /** Called once the card has left the screen. */
  onSwipe: (direction: Swipe) => void;
  ref?: Ref<SwipeCardHandle>;
}) {
  const { width, height } = useWindowDimensions();
  const [offset] = useState(() => new Animated.ValueXY());

  const comeBack = () =>
    Animated.spring(offset, { toValue: { x: 0, y: 0 }, friction: 7, useNativeDriver: true }).start();

  const fly = (direction: Swipe) =>
    Animated.timing(offset, {
      toValue: {
        x: direction === 'right' ? width * 1.4 : direction === 'left' ? -width * 1.4 : 0,
        y: direction === 'up' ? -height : 0,
      },
      duration: 230,
      useNativeDriver: true,
      // A second tap restarts the flight, which must not count as another swipe
    }).start(({ finished }) => finished && onSwipe(direction));

  useImperativeHandle(ref, () => ({ fly, comeBack }));

  const responder = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.hypot(g.dx, g.dy) > 6,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) => offset.setValue({ x: g.dx, y: g.dy }),
    onPanResponderRelease: (_, g) => {
      const direction = directionOf(g.dx, g.dy, g.vx, g.vy);
      if (direction) fly(direction);
      else comeBack();
    },
    onPanResponderTerminate: comeBack,
  });

  const { album, styles: musicStyles, reason, critics } = suggestion;
  const fade = (value: Animated.Value, to: number) =>
    value.interpolate({ inputRange: to > 0 ? [20, to] : [to, -20], outputRange: to > 0 ? [0, 1] : [1, 0], extrapolate: 'clamp' });

  return (
    <Animated.View
      {...responder.panHandlers}
      style={[
        styles.card,
        {
          width: size,
          transform: [
            { translateX: offset.x },
            { translateY: offset.y },
            {
              rotate: offset.x.interpolate({ inputRange: [-width, width], outputRange: ['-18deg', '18deg'] }),
            },
          ],
        },
      ]}
    >
      <Cover uri={album.defaultCoverUrl} size={size - 4} radius={0} />
      <View style={styles.text}>
        <Txt variant="mono" color={colors.accentBright} numberOfLines={1}>
          {reason}
        </Txt>
        <Txt variant="title" numberOfLines={1}>
          {album.title}
        </Txt>
        <Txt numberOfLines={1}>{[album.artistName, album.releaseYear].filter(Boolean).join(' · ')}</Txt>
        <Txt variant="small" color={colors.textSecondary} numberOfLines={1}>
          {musicStyles.slice(0, 3).join(' · ') || ' '}
        </Txt>
        <View style={styles.rating}>
          {critics && (
            <Txt variant="strong" color={colors.canvas} style={styles.score}>
              {critics.score}
            </Txt>
          )}
          <Txt variant="small" color={colors.textSecondary}>
            {!critics ? 'No critics’ score' : critics.reviews ? `Average of ${critics.reviews} critics` : 'Metacritic'}
          </Txt>
        </View>
      </View>
      <Stamp icon="headset" label="Interested" color={colors.sage} style={{ left: 16, opacity: fade(offset.x, 90) }} />
      <Stamp icon="close" label="Skip" color={colors.danger} style={{ right: 16, opacity: fade(offset.x, -90) }} />
      <Stamp
        icon="heart"
        label="Want it"
        color={colors.accentBright}
        style={{ alignSelf: 'center', top: size * 0.6, opacity: fade(offset.y, -90) }}
      />
    </Animated.View>
  );
}

function Stamp({ icon, label, color, style }: { icon: IconName; label: string; color: string; style: object }) {
  return (
    <Animated.View style={[styles.stamp, { backgroundColor: color }, style]}>
      <Ionicons name={icon} size={20} color="#fff" />
      <Txt variant="strong" color="#fff">
        {label}
      </Txt>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    borderRadius: 20,
    borderWidth: 2,
    borderBottomWidth: 6,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
    backgroundColor: colors.elevated,
  },
  text: { padding: 14, gap: 3 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24, marginTop: 3 },
  score: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.gold },
  stamp: {
    position: 'absolute',
    top: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    pointerEvents: 'none',
  },
});
