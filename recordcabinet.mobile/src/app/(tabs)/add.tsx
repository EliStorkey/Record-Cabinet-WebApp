import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Cover } from '@/components/covers';
import { Button, EmptyState, ErrorNote, SearchBox, Txt } from '@/components/ui';
import { cabinet, type CatalogResult } from '@/lib/api';
import { colors, gutter } from '@/lib/theme';

function openEditor(result?: CatalogResult) {
  router.push({ pathname: '/edit', params: result ? { album: JSON.stringify(result) } : {} });
}

export default function Add() {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CatalogResult[]>([]);
  const [searchedAll, setSearchedAll] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  // Identifies the newest search, so slower earlier ones are ignored
  const latest = useRef(0);

  async function search(term: string, everywhere: boolean) {
    const id = ++latest.current;
    setSearching(true);
    setError('');
    try {
      const found = await cabinet.search(term, everywhere);
      if (id !== latest.current) return;
      setResults(found);
      setSearchedAll(everywhere);
    } catch (e) {
      if (id === latest.current) setError((e as Error).message);
    } finally {
      if (id === latest.current) setSearching(false);
    }
  }

  const term = query.trim();
  function changeQuery(text: string) {
    setQuery(text);
    if (text.trim() === term) return;
    latest.current++;
    setSearchedAll(false);
    setError('');
    setSearching(!!text.trim());
    if (!text.trim()) setResults([]);
  }

  useEffect(() => {
    if (!term) return;
    const timer = setTimeout(() => search(term, false), 400);
    return () => clearTimeout(timer);
  }, [term]);

  return (
    <View style={{ flex: 1, paddingTop: insets.top + 14 }}>
      <View style={{ paddingHorizontal: gutter, gap: 14, paddingBottom: 12 }}>
        <Txt variant="hero" style={{ fontSize: 26 }}>
          Add a record
        </Txt>
        <SearchBox
          placeholder="Album or artist"
          value={query}
          onChangeText={changeQuery}
          onClear={() => changeQuery('')}
          onSubmitEditing={() => term && search(term, true)}
        />
        {!!error && <ErrorNote message={error} />}
      </View>

      <FlatList
        data={results}
        keyExtractor={(_, index) => String(index)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: 32 }}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Add ${item.title} by ${item.artistName}`}
            onPress={() => openEditor(item)}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.65 }]}
          >
            <Cover uri={item.defaultCoverUrl} size={56} radius={4} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt variant="strong" numberOfLines={1}>
                {item.title}
              </Txt>
              <Txt variant="small" color={colors.textSecondary} numberOfLines={1}>
                {[item.artistName, item.releaseYear].filter(Boolean).join(' · ')}
              </Txt>
            </View>
            <Ionicons name="add-circle-outline" size={26} color={colors.textSecondary} />
          </Pressable>
        )}
        ListEmptyComponent={
          searching ? undefined : term ? (
            error ? undefined : (
              <EmptyState icon="search" title="Nothing found" body="Check the spelling, or enter the details yourself." />
            )
          ) : (
            <EmptyState
              icon="search"
              title="Find your pressing"
              body="Search by album or artist and the cover and year are filled in for you."
            />
          )
        }
        ListFooterComponent={
          <View style={{ gap: 10, paddingTop: 14 }}>
            {searching ? (
              <ActivityIndicator color={colors.text} style={{ height: 48 }} />
            ) : (
              !!term &&
              !searchedAll && (
                <Button kind="outline" icon="globe-outline" label="Search all of Discogs" onPress={() => search(term, true)} />
              )
            )}
            <Button kind="outline" icon="create-outline" label="Enter details myself" onPress={() => openEditor()} />
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7 },
});
