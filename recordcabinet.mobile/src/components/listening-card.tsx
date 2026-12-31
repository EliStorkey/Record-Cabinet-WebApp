import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { useListening } from '@/lib/listening';
import { colors, gutter } from '@/lib/theme';
import { GoalRing } from './spinny';
import { Txt } from './ui';

export function Streak({ weeks, size = 20 }: { weeks: number; size?: number }) {
  const color = weeks > 0 ? colors.gold : colors.textSecondary;
  return (
    <View
      accessible
      accessibilityLabel={`${weeks} week streak`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
    >
      <Ionicons name="flame" size={size} color={color} />
      <Txt variant="strong" color={color} style={{ fontSize: size * 0.85, lineHeight: size * 1.2 }}>
        {weeks}
      </Txt>
    </View>
  );
}

/** This week's listening at a glance, opening the full screen. */
export function ListeningCard() {
  const { listening } = useListening();
  if (!listening) return null;
  const { thisWeek, weeklyGoal, streak } = listening;
  const left = weeklyGoal - thisWeek;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push('/listening')}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}
    >
      <GoalRing done={thisWeek} goal={weeklyGoal} size={84} />
      <View style={{ flex: 1, gap: 3 }}>
        <Txt variant="title" style={{ fontSize: 18, lineHeight: 23 }}>
          {left <= 0 ? 'Goal smashed!' : 'Weekly listening'}
        </Txt>
        <Txt color={colors.textSecondary}>
          {left <= 0
            ? `${thisWeek} new ${thisWeek === 1 ? 'album' : 'albums'} this week`
            : `${left} new ${left === 1 ? 'album' : 'albums'} to go`}
        </Txt>
      </View>
      <Streak weeks={streak} size={26} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginHorizontal: gutter,
    padding: 14,
    paddingRight: 18,
    borderRadius: 18,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
