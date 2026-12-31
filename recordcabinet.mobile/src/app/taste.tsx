import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/profile-parts';
import { Button, EmptyState, ErrorNote, IconButton, Txt } from '@/components/ui';
import { discover, type Taste, type TasteShare } from '@/lib/api';
import { colors, gutter } from '@/lib/theme';

/** The server looks up a few albums at a time. Any faster would pass Discogs' limit. */
const NEXT_LOOKUP_MS = 10_000;

const percent = (share: number) => (share > 0 && share < 0.01 ? '<1%' : `${Math.round(share * 100)}%`);

export default function TasteScreen() {
  const insets = useSafeAreaInsets();
  const [taste, setTaste] = useState<Taste | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  // Keeps asking while the screen is open, until every album has been looked up
  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setTimeout>;
      let closed = false;
      const load = () =>
        discover
          .taste()
          .then((next) => {
            if (closed) return;
            setTaste(next);
            setError('');
            if (next.pending > 0) timer = setTimeout(load, NEXT_LOOKUP_MS);
          })
          .catch((e: Error) => !closed && setError(e.message));
      load();
      return () => {
        closed = true;
        clearTimeout(timer);
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- a new attempt starts it again
    }, [attempt]),
  );

  const top = taste?.styles.slice(0, 3).map((s) => s.name) ?? [];
  const decade = taste?.decades.reduce<TasteShare | null>((best, d) => (d.share > (best?.share ?? 0) ? d : best), null);

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <View style={styles.bar}>
        <IconButton icon="chevron-back" label="Back" onPress={() => router.back()} />
        <Txt variant="title">Your taste</Txt>
      </View>

      <ScrollView contentContainerStyle={{ padding: gutter, paddingBottom: insets.bottom + 32, gap: 28 }}>
        {!!error && <ErrorNote message={error} onRetry={() => setAttempt(attempt + 1)} />}
        {!taste ? (
          !error && (
            <View style={{ marginTop: 60, gap: 14 }}>
              <ActivityIndicator color={colors.text} />
              <Txt color={colors.textSecondary} style={{ textAlign: 'center' }}>
                Reading your shelves...
              </Txt>
            </View>
          )
        ) : (
          <>
            {taste.pending > 0 && (
              <View style={styles.pending}>
                <ActivityIndicator color={colors.accentBright} />
                <Txt variant="small" style={{ flex: 1 }}>
                  Looking up genres. {taste.pending} {taste.pending === 1 ? 'album' : 'albums'} to go, and it gets more
                  accurate as it goes.
                </Txt>
              </View>
            )}

            {taste.albums === 0 ? (
              taste.pending === 0 && (
                <EmptyState
                  icon="pie-chart-outline"
                  title="Nothing to go on yet"
                  body="Add some records or swipe through a few albums, and your taste takes shape here."
                >
                  <Button label="Discover albums" onPress={() => router.navigate('/discover')} style={{ marginTop: 10 }} />
                </EmptyState>
              )
            ) : (
              <>
                <View style={{ gap: 8 }}>
                  <Txt variant="hero" style={{ fontSize: 27, lineHeight: 33 }}>
                    {top.length > 0 ? top.join(', ') : taste.genres[0]?.name}
                  </Txt>
                  <Txt color={colors.textSecondary}>
                    {decade ? `Mostly from the ${decade.name}. ` : ''}Based on {taste.albums}{' '}
                    {taste.albums === 1 ? 'album' : 'albums'}, your ratings and what you listen to.
                  </Txt>
                </View>

                <Bars title="Genres" shares={taste.genres.slice(0, 6)} />
                <Bars title="Styles" shares={taste.styles.slice(0, 10)} />
                <Bars title="Decades" shares={taste.decades} />

                <View style={{ gap: 14 }}>
                  <Txt variant="title">People like you</Txt>
                  {taste.matches.length === 0 ? (
                    <Txt color={colors.textSecondary}>
                      Friends who share their shelf, and anyone with a public one, show up here once you each have a few
                      albums.
                    </Txt>
                  ) : (
                    taste.matches.map((person) => (
                      <Pressable
                        key={person.userName}
                        accessibilityRole="button"
                        accessibilityLabel={`${person.displayName}, ${person.match}% match`}
                        onPress={() =>
                          router.push({ pathname: '/friend/[userName]', params: { userName: person.userName } })
                        }
                        style={({ pressed }) => [styles.person, pressed && { opacity: 0.65 }]}
                      >
                        <Avatar name={person.displayName} size={48} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Txt variant="strong" numberOfLines={1}>
                            {person.displayName}
                          </Txt>
                          <Txt variant="small" color={colors.textSecondary} numberOfLines={1}>
                            {[
                              person.sharedAlbums > 0 &&
                                `${person.sharedAlbums} shared ${person.sharedAlbums === 1 ? 'album' : 'albums'}`,
                              person.sharedStyles.join(', '),
                            ]
                              .filter(Boolean)
                              .join(' · ') || 'Nothing in common yet'}
                          </Txt>
                        </View>
                        <Txt variant="title" color={colors.accentBright}>
                          {person.match}%
                        </Txt>
                        <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                      </Pressable>
                    ))
                  )}
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

/** Bars are drawn against the largest, so small shares can still be compared. */
function Bars({ title, shares }: { title: string; shares: TasteShare[] }) {
  if (shares.length === 0) return null;
  const largest = Math.max(...shares.map((s) => s.share));
  return (
    <View style={{ gap: 12 }}>
      <Txt variant="title">{title}</Txt>
      {shares.map(({ name, share }) => (
        <View key={name} accessible accessibilityLabel={`${name}, ${percent(share)}`} style={{ gap: 5 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
            <Txt numberOfLines={1} style={{ flexShrink: 1 }}>
              {name}
            </Txt>
            <Txt color={colors.textSecondary}>{percent(share)}</Txt>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${(share / largest) * 100}%` }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 },
  pending: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 12,
    backgroundColor: colors.accentTint,
  },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.elevated },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.accentBright },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
