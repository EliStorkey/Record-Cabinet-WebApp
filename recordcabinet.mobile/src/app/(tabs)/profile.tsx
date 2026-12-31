import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CoverTile } from '@/components/covers';
import { ProfileHeader, ShelfTabs } from '@/components/profile-parts';
import { Button, Chip, EmptyState, ErrorNote, IconButton, Txt } from '@/components/ui';
import { auth, type RecordStatus, type ShelfPrivacy } from '@/lib/api';
import { useCabinet } from '@/lib/cabinet';
import { useFriends } from '@/lib/friends';
import { useSession, useUser } from '@/lib/session';
import { colors, gutter } from '@/lib/theme';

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
  const { owned, wantlist } = useCabinet();
  const { overview, refresh: refreshFriends } = useFriends();
  const requests = overview.incomingRequests.length;
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<RecordStatus>('Owned');
  const [error, setError] = useState('');

  useFocusEffect(
    useCallback(() => {
      refreshFriends();
    }, [refreshFriends]),
  );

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
            <IconButton
              icon="person-add-outline"
              label={requests ? `Friends, ${requests} new` : 'Find friends'}
              badge={requests}
              // With requests waiting, show those first instead of the keyboard
              onPress={() => router.push({ pathname: '/friends', params: requests ? {} : { find: '1' } })}
            />
            <IconButton icon="log-out-outline" label="Sign out" onPress={confirmSignOut} />
          </View>

          <ProfileHeader
            name={user.displayName}
            stats={[
              { label: 'Records', value: owned.length, onPress: () => setTab('Owned') },
              { label: 'Want list', value: wantlist.length, onPress: () => setTab('Wantlist') },
              { label: 'Friends', value: overview.friends.length, onPress: () => router.push('/friends') },
            ]}
          />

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
            <Button
              kind="outline"
              icon="calendar-outline"
              label="Listening log"
              onPress={() => router.push('/calendar')}
            />
            <Button kind="outline" icon="pie-chart-outline" label="Your taste" onPress={() => router.push('/taste')} />
            <Button
              kind="outline"
              icon="cloud-download-outline"
              label="Import from Discogs"
              onPress={() => router.push('/discogs')}
            />
          </View>

          <ShelfTabs value={tab} onChange={setTab} />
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

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', paddingLeft: gutter, paddingRight: 6 },
  privacy: { gap: 10, padding: 14, borderRadius: 12, backgroundColor: colors.surface },
});
