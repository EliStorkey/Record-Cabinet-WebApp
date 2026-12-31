import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ListeningCard } from '@/components/listening-card';
import { useBottomInset } from '@/components/keyboard-view';
import { SwipeCard, type Swipe, type SwipeCardHandle } from '@/components/swipe-card';
import { Button, EmptyState, ErrorNote, IconButton, Txt, type IconName } from '@/components/ui';
import { WantSheet } from '@/components/want-sheet';
import { cabinet, discover, type RecordStatus, type Suggestion } from '@/lib/api';
import { useCabinet } from '@/lib/cabinet';
import { colors, gutter } from '@/lib/theme';

/** More are fetched when this few are left. */
const LOW = 4;

/** The last swipe. `saved` gives the new record's id, or null for a skip. */
type Swiped = { suggestion: Suggestion; saved: Promise<number | null> };

export default function Discover() {
  const { put, drop } = useCabinet();
  const insets = useSafeAreaInsets();
  const bottom = useBottomInset();
  const { width, height } = useWindowDimensions();
  const [deck, setDeck] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [finished, setFinished] = useState(false);
  const [error, setError] = useState('');
  const [last, setLast] = useState<Swiped | null>(null);
  const [wanting, setWanting] = useState(false);
  const card = useRef<SwipeCardHandle>(null);
  // Everything shown so far, as a new batch may repeat an album whose swipe is still being saved
  const shown = useRef(new Set<number>());

  const load = useCallback(
    () =>
      discover
        .suggestions()
        .then((batch) => {
          const fresh = batch.filter((s) => !shown.current.has(s.album.discogsMasterId));
          fresh.forEach((s) => shown.current.add(s.album.discogsMasterId));
          setDeck((current) => [...current, ...fresh]);
          setFinished(fresh.length === 0);
          setError('');
        })
        .catch((e: Error) => {
          setError(e.message);
          setFinished(true);
        })
        .finally(() => setLoading(false)),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  function loadMore() {
    setLoading(true);
    setFinished(false);
    load();
  }

  const top = deck[0];

  function advance(saved: Promise<number | null>) {
    setDeck((current) => current.slice(1));
    setLast({ suggestion: top, saved });
    if (deck.length - 1 <= LOW && !loading && !finished) loadMore();
  }

  async function addTo(status: RecordStatus, rating: number | null = null, notes: string | null = null) {
    const { album } = top;
    const record = await cabinet.create({
      catalogAlbumId: album.catalogAlbumId,
      discogsMasterId: album.discogsMasterId,
      artistName: album.artistName,
      title: album.title,
      releaseYear: album.releaseYear,
      coverImageUrl: album.defaultCoverUrl,
      format: 'LP',
      pressing: null,
      status,
      rating,
      notes,
    });
    put(record);
    return record.id;
  }

  function onSwipe(direction: Swipe) {
    if (direction === 'up') {
      setWanting(true);
      return;
    }
    if (direction === 'right') Haptics.selectionAsync().catch(() => {});
    const { title, discogsMasterId } = top.album;
    const saved = direction === 'right' ? addTo('Interested') : discover.skip(discogsMasterId).then(() => null);
    saved.catch((e: Error) => {
      // Skips aren't worth interrupting for, as the album just comes up again some day
      if (direction === 'right') setError(`"${title}" wasn't saved. ${e.message}`);
    });
    setError('');
    advance(saved);
  }

  async function saveWant(rating: number | null, notes: string | null) {
    const id = await addTo('Wantlist', rating, notes);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setWanting(false);
    advance(Promise.resolve(id));
  }

  async function undo() {
    if (!last) return;
    setLast(null);
    setDeck((current) => [last.suggestion, ...current]);
    try {
      // A swipe that failed to save has nothing to take back
      const saved = await last.saved.catch(() => undefined);
      if (saved === null) await discover.undoSkip(last.suggestion.album.discogsMasterId);
      else if (saved !== undefined) {
        await cabinet.remove(saved);
        drop(saved);
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }

  // Room for the text under the cover, the buttons and everything above
  const size = Math.min(width - gutter * 2, height - insets.top - bottom - 445);

  return (
    <View style={{ flex: 1, paddingTop: insets.top + 8, gap: 14 }}>
      <View style={styles.header}>
        <Txt variant="hero" style={{ flex: 1, fontSize: 26 }}>
          Discover
        </Txt>
        {last && <IconButton icon="arrow-undo" label="Undo the last swipe" onPress={undo} />}
        <IconButton icon="pie-chart-outline" label="Your taste" onPress={() => router.push('/taste')} />
      </View>

      <ListeningCard />
      {!!error && (
        <View style={{ paddingHorizontal: gutter }}>
          <ErrorNote message={error} onRetry={deck.length === 0 && !loading ? loadMore : undefined} />
        </View>
      )}

      {top ? (
        <>
          <View style={styles.deck}>
            {/* The next card waits underneath */}
            {deck
              .slice(0, 2)
              .reverse()
              .map((suggestion) => (
                <SwipeCard
                  key={suggestion.album.discogsMasterId}
                  ref={suggestion === top ? card : undefined}
                  suggestion={suggestion}
                  size={size}
                  onSwipe={onSwipe}
                />
              ))}
          </View>
          <View style={styles.actions}>
            <Action icon="close" label="Skip" color={colors.danger} onPress={() => card.current?.fly('left')} />
            <Action icon="heart" label="Want it" color={colors.accentBright} onPress={() => card.current?.fly('up')} />
            <Action icon="headset" label="Interested" color={colors.sage} onPress={() => card.current?.fly('right')} />
          </View>
        </>
      ) : loading ? (
        <View style={{ flex: 1, justifyContent: 'center', gap: 14 }}>
          <ActivityIndicator color={colors.text} />
          <Txt color={colors.textSecondary} style={{ textAlign: 'center' }}>
            Digging through the crates...
          </Txt>
        </View>
      ) : (
        !error && (
          <EmptyState icon="disc-outline" title="That's the whole crate" body="Look again for a different mix.">
            <Button label="Dig for more" onPress={loadMore} style={{ marginTop: 10 }} />
          </EmptyState>
        )
      )}

      {wanting && top && (
        <WantSheet
          album={top.album}
          onSave={saveWant}
          onClose={() => {
            setWanting(false);
            card.current?.comeBack();
          }}
        />
      )}
    </View>
  );
}

function Action({
  icon,
  label,
  color,
  onPress,
}: {
  icon: IconName;
  label: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
    >
      <View style={[styles.actionIcon, { borderColor: color }]}>
        <Ionicons name={icon} size={26} color={color} />
      </View>
      <Txt variant="small" color={colors.textSecondary}>
        {label}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingLeft: gutter, paddingRight: 6 },
  deck: { flex: 1, alignItems: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 26, paddingBottom: 12 },
  action: { width: 76, alignItems: 'center', gap: 5 },
  actionIcon: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2,
    borderBottomWidth: 5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
});
