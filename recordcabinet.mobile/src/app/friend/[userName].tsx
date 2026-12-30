import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CoverTile } from '@/components/covers';
import { ProfileHeader, ShelfTabs } from '@/components/profile-parts';
import { EmptyState, ErrorNote, IconButton, Txt } from '@/components/ui';
import { friends, type CatalogResult, type FriendRecord, type FriendShelf, type RecordStatus } from '@/lib/api';
import { colors, gutter } from '@/lib/theme';

const COLUMNS = 3;
const GAP = 2;

function showRecord(record: FriendRecord) {
  const album: CatalogResult = {
    catalogAlbumId: null,
    discogsMasterId: null,
    artistName: record.artistName,
    title: record.title,
    releaseYear: record.releaseYear,
    defaultCoverUrl: record.coverImageUrl,
    source: 'Catalog',
  };
  const details = [
    record.artistName,
    [record.format, record.releaseYear].filter(Boolean).join(' · '),
    record.pressing,
  ];
  Alert.alert(
    record.title,
    details.filter(Boolean).join('\n'),
    [
      { text: 'Close', style: 'cancel' },
      {
        text: 'I want this too',
        onPress: () =>
          router.push({ pathname: '/edit', params: { album: JSON.stringify(album), status: 'Wantlist' } }),
      },
    ],
    { cancelable: true },
  );
}

export default function FriendScreen() {
  const { userName } = useLocalSearchParams<{ userName: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [shelf, setShelf] = useState<FriendShelf | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<RecordStatus>('Owned');

  const load = useCallback(
    () =>
      friends
        .shelf(userName)
        .then((next) => {
          setShelf(next);
          setError('');
        })
        .catch((e: Error) => setError(e.message)),
    [userName],
  );

  useEffect(() => {
    load();
  }, [load]);

  const tileSize = (width - GAP * (COLUMNS - 1)) / COLUMNS;
  const name = shelf?.displayName ?? userName;

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 }}>
        <IconButton icon="chevron-back" label="Back" onPress={() => router.back()} />
        <Txt variant="title" numberOfLines={1} style={{ flex: 1 }}>
          @{userName}
        </Txt>
      </View>

      {!!error && (
        <View style={{ padding: gutter }}>
          <ErrorNote message={error} onRetry={load} />
        </View>
      )}
      {!shelf && !error && <ActivityIndicator color={colors.text} style={{ marginTop: 60 }} />}

      {shelf && (
        <FlatList
          data={shelf.records.filter((r) => r.status === tab)}
          numColumns={COLUMNS}
          keyExtractor={(r) => String(r.id)}
          renderItem={({ item }) => <CoverTile bare record={item} size={tileSize} onPress={() => showRecord(item)} />}
          columnWrapperStyle={{ gap: GAP }}
          contentContainerStyle={{ gap: GAP, paddingBottom: insets.bottom + 32 }}
          ListHeaderComponent={
            <>
              <ProfileHeader
                name={shelf.displayName}
                stats={[
                  { label: 'Records', value: shelf.totalOwned, onPress: () => setTab('Owned') },
                  { label: 'Want list', value: shelf.totalWantlist, onPress: () => setTab('Wantlist') },
                ]}
              />
              <Txt variant="strong" style={{ paddingHorizontal: gutter, paddingBottom: 14 }}>
                {shelf.displayName}
              </Txt>
              <ShelfTabs value={tab} onChange={setTab} />
            </>
          }
          ListEmptyComponent={
            <EmptyState
              icon={tab === 'Owned' ? 'disc-outline' : 'heart-outline'}
              title="Nothing here yet"
              body={`${name} hasn't added any records to this list.`}
            />
          }
        />
      )}
    </View>
  );
}
