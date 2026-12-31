import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Cover, CoverTile, openRecord } from '@/components/covers';
import { ListeningCard } from '@/components/listening-card';
import { RecordPicker } from '@/components/record-picker';
import { Button, EmptyState, ErrorNote, Txt } from '@/components/ui';
import type { CabinetRecord } from '@/lib/api';
import { useCabinet } from '@/lib/cabinet';
import { useUser } from '@/lib/session';
import { colors, gutter } from '@/lib/theme';

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

/** The artists with the most records, each shown with one of their covers. */
function topArtists(owned: CabinetRecord[]) {
  const artists = new Map<number, { id: number; name: string; cover: string | null; count: number }>();
  for (const r of owned) {
    const artist = artists.get(r.artistId) ?? { id: r.artistId, name: r.artistName, cover: null, count: 0 };
    artist.count++;
    artist.cover ??= r.coverImageUrl;
    artists.set(r.artistId, artist);
  }
  return [...artists.values()].sort((a, b) => b.count - a.count).slice(0, 12);
}

export default function Home() {
  const { user } = useUser();
  const { records, owned, wantlist, loading, error, refresh } = useCabinet();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);

  async function pullToRefresh() {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }

  return (
    <View style={{ flex: 1 }}>
      <LinearGradient colors={['#4a1f11', colors.canvas]} style={styles.glow} />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 18, paddingBottom: 32, gap: 30 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={pullToRefresh}
            tintColor={colors.text}
            colors={[colors.accent]}
            progressBackgroundColor={colors.elevated}
            progressViewOffset={insets.top}
          />
        }
      >
        <View style={{ paddingHorizontal: gutter, gap: 18 }}>
          <Txt variant="hero" numberOfLines={2} style={{ fontSize: 26, lineHeight: 31 }}>
            {greeting()}, {user?.displayName}
          </Txt>
          {error && <ErrorNote message={error} onRetry={pullToRefresh} />}
          {owned.length > 0 && (
            <View style={{ gap: 12 }}>
              <Txt variant="title">Recently added</Txt>
              <View style={styles.quickGrid}>
                {owned.slice(0, 6).map((record) => (
                  <Pressable
                    key={record.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${record.title} by ${record.artistName}`}
                    onPress={() => openRecord(record.id)}
                    style={({ pressed }) => [styles.quickTile, pressed && { opacity: 0.65 }]}
                  >
                    <Cover uri={record.coverImageUrl} size={56} radius={0} />
                    <Txt variant="strong" numberOfLines={2} style={styles.quickTitle}>
                      {record.title}
                    </Txt>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
        </View>

        {loading ? (
          <ActivityIndicator color={colors.text} style={{ marginTop: 40 }} />
        ) : records.length === 0 && !error ? (
          <EmptyState
            icon="disc-outline"
            title="Your cabinet is empty"
            body="Search for an album to put your first record on the shelf."
          >
            <Button label="Add a record" onPress={() => router.navigate('/add')} style={{ marginTop: 10 }} />
            <Button kind="outline" label="Import from Discogs" onPress={() => router.push('/discogs')} />
          </EmptyState>
        ) : (
          <>
            <ListeningCard />
            <Shelf title="On the hunt" records={wantlist} />
            {owned.length > 0 && (
              <View style={{ gap: 14 }}>
                <Txt variant="title" style={{ paddingHorizontal: gutter }}>
                  Your top artists
                </Txt>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
                  {topArtists(owned).map((artist) => (
                    <Pressable
                      key={artist.id}
                      accessibilityRole="button"
                      style={({ pressed }) => [styles.artist, pressed && { opacity: 0.65 }]}
                      onPress={() =>
                        router.navigate({ pathname: '/cabinet', params: { q: artist.name, at: String(Date.now()) } })
                      }
                    >
                      <Cover uri={artist.cover} size={108} radius={54} />
                      <Txt variant="strong" numberOfLines={1} style={{ marginTop: 8, fontSize: 14 }}>
                        {artist.name}
                      </Txt>
                      <Txt variant="small" color={colors.textSecondary}>
                        {artist.count} {artist.count === 1 ? 'record' : 'records'}
                      </Txt>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}
            {owned.length > 1 && <RecordPicker records={owned} />}
          </>
        )}
      </ScrollView>
      {/* Keeps the clock and battery readable when the page scrolls beneath them */}
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(11, 12, 14, 0.85)', 'rgba(11, 12, 14, 0)']}
        locations={[0.55, 1]}
        style={[styles.statusBar, { height: insets.top + 14 }]}
      />
    </View>
  );
}

function Shelf({ title, records }: { title: string; records: CabinetRecord[] }) {
  if (records.length === 0) return null;
  return (
    <View style={{ gap: 14 }}>
      <Txt variant="title" style={{ paddingHorizontal: gutter }}>
        {title}
      </Txt>
      <FlatList
        horizontal
        data={records.slice(0, 15)}
        keyExtractor={(r) => String(r.id)}
        renderItem={({ item }) => <CoverTile record={item} size={146} />}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.shelf}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute', top: 0, left: 0, right: 0, height: 300 },
  statusBar: { position: 'absolute', top: 0, left: 0, right: 0 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickTile: {
    flexGrow: 1,
    flexBasis: '45%',
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: 'rgba(242, 239, 233, 0.09)',
  },
  quickTitle: { flex: 1, paddingHorizontal: 10, fontSize: 12.5, lineHeight: 16 },
  shelf: { paddingHorizontal: gutter, gap: 14 },
  artist: { width: 108, alignItems: 'center' },
});
