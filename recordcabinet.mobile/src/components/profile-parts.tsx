import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';

import type { RecordStatus } from '@/lib/api';
import { colors, fonts, gutter } from '@/lib/theme';
import { Txt } from './ui';

export function Avatar({ name, size }: { name: string; size: number }) {
  return (
    <LinearGradient
      colors={['#f7a072', colors.accent, '#7a2a10']}
      style={{ width: size, height: size, borderRadius: size / 2, padding: size > 60 ? 3 : 2 }}
    >
      <View style={[styles.avatar, { borderRadius: size / 2, borderWidth: size > 60 ? 3 : 2 }]}>
        <Txt style={{ fontFamily: fonts.display, fontSize: size * 0.36, lineHeight: size * 0.46 }}>
          {name.charAt(0).toUpperCase()}
        </Txt>
      </View>
    </LinearGradient>
  );
}

/** The avatar and counts across the top of a profile. */
export function ProfileHeader({
  name,
  stats,
}: {
  name: string;
  stats: { label: string; value: number; onPress: () => void }[];
}) {
  return (
    <View style={styles.header}>
      <Avatar name={name} size={88} />
      {stats.map(({ label, value, onPress }) => (
        <Pressable
          key={label}
          accessibilityRole="button"
          accessibilityLabel={`${value} ${label}`}
          onPress={onPress}
          style={({ pressed }) => [styles.stat, pressed && { opacity: 0.6 }]}
        >
          <Txt variant="title">{value}</Txt>
          <Txt variant="small" color={colors.textSecondary}>
            {label}
          </Txt>
        </Pressable>
      ))}
    </View>
  );
}

const TABS = [
  { status: 'Owned', icon: 'grid', label: 'Owned records' },
  { status: 'Wantlist', icon: 'heart', label: 'Want list' },
] as const;

export function ShelfTabs({ value, onChange }: { value: RecordStatus; onChange: (value: RecordStatus) => void }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      {TABS.map(({ status, icon, label }) => {
        const selected = value === status;
        return (
          <Pressable
            key={status}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            onPress={() => onChange(status)}
            style={[styles.tab, selected && { borderBottomColor: colors.text }]}
          >
            <Ionicons
              name={selected ? icon : `${icon}-outline`}
              size={22}
              color={selected ? colors.text : colors.textSecondary}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    flex: 1,
    borderColor: colors.canvas,
    backgroundColor: colors.elevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: gutter, paddingVertical: 14, gap: 8 },
  stat: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  tab: {
    flex: 1,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1.5,
    borderBottomColor: colors.border,
  },
});
