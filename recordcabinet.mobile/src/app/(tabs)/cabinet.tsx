import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CoverTile, RecordRow } from '@/components/covers';
import { Chip, EmptyState, ErrorNote, IconButton, SearchBox, Txt } from '@/components/ui';
import type { RecordStatus } from '@/lib/api';
import { useCabinet } from '@/lib/cabinet';
import { colors, gutter } from '@/lib/theme';

const GAP = 14;

const LISTS: { status: RecordStatus; label: string }[] = [
  { status: 'Owned', label: 'Owned' },
  { status: 'Wantlist', label: 'Want list' },
  { status: 'Interested', label: 'Interested' },
];

const EMPTY: Record<RecordStatus, string> = {
  Owned: 'The records you own will show up here.',
  Wantlist: "Records you're hunting for will show up here.",
  Interested: 'Swipe right on albums in Discover to save them here.',
};

export default function Cabinet() {
  // Other screens can open the cabinet already filtered. `at` changes each time, so asking for the
  // same search twice still works.
  const { q, at } = useLocalSearchParams<{ q?: string; at?: string }>();
  const [query, setQuery] = useState(q ?? '');

  const { records, loading, error, refresh } = useCabinet();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [status, setStatus] = useState<RecordStatus | null>('Owned');
  const [format, setFormat] = useState<string | null>(null);
  const [grid, setGrid] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [appliedAt, setAppliedAt] = useState(at);
  if (at !== appliedAt) {
    setAppliedAt(at);
    setQuery(q ?? '');
    setStatus('Owned');
    setFormat(null);
  }

  const formats = useMemo(() => [...new Set(records.map((r) => r.format))].sort(), [records]);
  const activeFormat = format && formats.includes(format) ? format : null;

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return records.filter(
      (r) =>
        (!status || r.status === status) &&
        (!activeFormat || r.format === activeFormat) &&
        (!term || `${r.title}\n${r.artistName}\n${r.pressing ?? ''}`.toLowerCase().includes(term)),
    );
  }, [records, query, status, activeFormat]);

  async function pullToRefresh() {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }

  const columns = grid ? Math.max(2, Math.floor(width / 190)) : 1;
  const tileSize = (width - gutter * 2 - GAP * (columns - 1)) / columns;

  return (
    <View style={{ flex: 1, paddingTop: insets.top + 8 }}>
      <View style={{ paddingHorizontal: gutter, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Txt variant="hero" style={{ fontSize: 26 }}>
            Your cabinet
          </Txt>
          <IconButton
            icon={grid ? 'list' : 'grid-outline'}
            label={grid ? 'Show as list' : 'Show as grid'}
            onPress={() => setGrid(!grid)}
          />
        </View>
        <SearchBox
          placeholder="Artist, title or pressing"
          value={query}
          onChangeText={setQuery}
          onClear={() => setQuery('')}
        />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0, flexShrink: 0 }}
        contentContainerStyle={{ gap: 8, paddingHorizontal: gutter, paddingVertical: 12 }}
      >
        {LISTS.map((list) => (
          <Chip
            key={list.status}
            label={list.label}
            selected={status === list.status}
            onPress={() => setStatus(status === list.status ? null : list.status)}
          />
        ))}
        {formats.map((f) => (
          <Chip key={f} label={f} selected={activeFormat === f} onPress={() => setFormat(activeFormat === f ? null : f)} />
        ))}
      </ScrollView>

      <FlatList
        // A list cannot change its column count, so switching layout starts a new one
        key={columns}
        data={visible}
        numColumns={columns}
        keyExtractor={(r) => String(r.id)}
        renderItem={({ item }) => (grid ? <CoverTile record={item} size={tileSize} /> : <RecordRow record={item} />)}
        columnWrapperStyle={columns > 1 ? { gap: GAP } : undefined}
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: 32, gap: grid ? 20 : 4 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={pullToRefresh}
            tintColor={colors.text}
            colors={[colors.accent]}
            progressBackgroundColor={colors.elevated}
          />
        }
        ListHeaderComponent={error ? <ErrorNote message={error} onRetry={pullToRefresh} /> : undefined}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={colors.text} style={{ marginTop: 60 }} />
          ) : error ? undefined : records.length === 0 ? (
            <EmptyState icon="disc-outline" title="Nothing here yet" body="Records you add will show up here." />
          ) : status && !query.trim() && !activeFormat ? (
            <EmptyState icon="disc-outline" title="Nothing on this list yet" body={EMPTY[status]} />
          ) : (
            <EmptyState icon="search" title="No matches" body="Try a different search or clear a filter." />
          )
        }
      />
    </View>
  );
}
