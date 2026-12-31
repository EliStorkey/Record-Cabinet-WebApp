import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { colors } from '@/lib/theme';

const STARS = [1, 2, 3, 4, 5];

/** A rating out of five. With onChange it can be set, and tapping the same star again clears it. */
export function Stars({
  value,
  onChange,
  size = 32,
}: {
  value: number | null;
  onChange?: (value: number | null) => void;
  size?: number;
}) {
  const star = (n: number) => (
    <Ionicons
      key={n}
      name={n <= (value ?? 0) ? 'star' : 'star-outline'}
      size={size}
      color={n <= (value ?? 0) ? colors.gold : colors.textSecondary}
    />
  );

  if (!onChange) {
    return (
      <View accessible accessibilityLabel={`Rated ${value} out of 5`} style={{ flexDirection: 'row', gap: 2 }}>
        {STARS.map(star)}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row' }}>
      {STARS.map((n) => (
        <Pressable
          key={n}
          accessibilityRole="button"
          accessibilityLabel={n === 1 ? '1 star' : `${n} stars`}
          accessibilityState={{ selected: value === n }}
          onPress={() => onChange(value === n ? null : n)}
          style={{ paddingRight: 10, paddingVertical: 6 }}
        >
          {star(n)}
        </Pressable>
      ))}
    </View>
  );
}
