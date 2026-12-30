import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CoverTile } from '@/components/covers';
import { Chip, EmptyState, ErrorNote, IconButton, Txt } from '@/components/ui';
import { auth, type RecordStatus, type ShelfPrivacy } from '@/lib/api';
import { useCabinet } from '@/lib/cabinet';
import { useSession, useUser } from '@/lib/session';
import { colors, fonts, gutter } from '@/lib/theme';

const PRIVACY: { value: ShelfPrivacy; label: string }[] = [
  { value: 'Public', label: 'Everyone' },
  { value: 'FriendsOnly', label: 'Friends' },
  { value: 'Private', label: 'Only me' },
];

const COLUMNS = 3;
const GAP = 2;

export default function Profile() {
  const { signOut } = useSession();
  const { user, setUser } = useUser();
  const { owned, wantlist, artistCount } = useCabinet();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<RecordStatus>('Owned');
  const [error, setError] = useState('');

  if (!user) return null;

  async function changePrivacy(value: ShelfPrivacy) {
    try {
      setError('');
      setUser(await auth.setPrivacy(value));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function confirmSignOut() {
    Alert.alert('Sign out?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: signOut },
    ]);
  }

  const tileSize = (width - GAP * (COLUMNS - 1)) / COLUMNS;

  return (
    <FlatList
      data={tab === 'Owned' ? owned : wantlist}
      numColumns={COLUMNS}
      keyExtractor={(r) => String(r.id)}
      renderItem={({ item }) => <CoverTile bare record={item} size={tileSize} />}
      columnWrapperStyle={{ gap: GAP }}
      contentContainerStyle={{ gap: GAP, paddingTop: insets.top + 8, paddingBottom: 32 }}
      ListHeaderComponent={
        <>
          <View style={styles.topBar}>
            <Txt variant="title" numberOfLines={1} style={{ flex: 1 }}>
              @{user.userName}
            </Txt>
            <IconButton icon="log-out-outline" label="Sign out" onPress={confirmSignOut} />
          </View>

          <View style={styles.identity}>
            <LinearGradient colors={['#f7a072', colors.accent, '#7a2a10']} style={styles.ring}>
              <View style={styles.avatar}>
                <Txt style={{ fontFamily: fonts.display, fontSize: 32, lineHeight: 40 }}>
                  {user.displayName.charAt(0).toUpperCase()}
                </Txt>
              </View>
            </LinearGradient>
            <Stat value={owned.length} label="Records" />
            <Stat value={wantlist.length} label="Want list" />
            <Stat value={artistCount} label="Artists" />
          </View>

          <View style={{ paddingHorizontal: gutter, gap: 12, paddingBottom: 18 }}>
            <Txt variant="strong">{user.displayName}</Txt>
            <View style={styles.privacy}>
              <Txt variant="small" color={colors.textSecondary}>
                Who can see your shelf
              </Txt>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {PRIVACY.map((p) => (
                  <Chip
                    key={p.value}
                    label={p.label}
                    selected={user.shelfPrivacy === p.value}
                    onPress={() => changePrivacy(p.value)}
                  />
                ))}
              </View>
            </View>
            {!!error && <ErrorNote message={error} />}
          </View>

          <View style={{ flexDirection: 'row' }}>
            <GridTab icon="grid" label="Records you own" selected={tab === 'Owned'} onPress={() => setTab('Owned')} />
            <GridTab icon="heart" label="Want list" selected={tab === 'Wantlist'} onPress={() => setTab('Wantlist')} />
          </View>
        </>
      }
      ListEmptyComponent={
        tab === 'Owned' ? (
          <EmptyState icon="disc-outline" title="No records yet" body="The records you own appear here." />
        ) : (
          <EmptyState icon="heart-outline" title="Want list is empty" body="Records you're hunting for appear here." />
        )
      }
    />
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Txt variant="title">{value}</Txt>
      <Txt variant="small" color={colors.textSecondary}>
        {label}
      </Txt>
    </View>
  );
}

function GridTab({
  icon,
  label,
  selected,
  onPress,
}: {
  icon: 'grid' | 'heart';
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.gridTab, selected && { borderBottomColor: colors.text }]}
    >
      <Ionicons name={selected ? icon : `${icon}-outline`} size={22} color={selected ? colors.text : colors.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', paddingLeft: gutter, paddingRight: 6 },
  identity: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: gutter, paddingVertical: 14, gap: 8 },
  ring: { width: 88, height: 88, borderRadius: 44, padding: 3 },
  avatar: {
    flex: 1,
    borderRadius: 41,
    borderWidth: 3,
    borderColor: colors.canvas,
    backgroundColor: colors.elevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  privacy: { gap: 10, padding: 14, borderRadius: 12, backgroundColor: colors.surface },
  gridTab: { flex: 1, height: 46, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 1.5, borderBottomColor: colors.border },
});
