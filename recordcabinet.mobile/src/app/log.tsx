import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Confetti } from '@/components/confetti';
import { Cover } from '@/components/covers';
import { KeyboardView, useBottomInset } from '@/components/keyboard-view';
import { formatDay } from '@/components/listen-row';
import { Streak } from '@/components/listening-card';
import { GoalRing } from '@/components/spinny';
import { Stars } from '@/components/stars';
import { Button, Chip, EmptyState, ErrorNote, Field, IconButton, SearchBox, Txt } from '@/components/ui';
import { cabinet, dateKey, listening as api, type CatalogResult, type ListenInput } from '@/lib/api';
import { useCabinet } from '@/lib/cabinet';
import { useListening } from '@/lib/listening';
import * as preferences from '@/lib/preferences';
import { colors, gutter } from '@/lib/theme';

type Outcome = ListenInput['outcome'];

/** Notes down a listen to the record in `id`, or to an album searched for here, on `date` or lately. */
export default function Log() {
  const { id, date } = useLocalSearchParams<{ id?: string; date?: string }>();
  const { records, put, drop } = useCabinet();
  const { listening, update } = useListening();
  const insets = useSafeAreaInsets();
  const bottom = useBottomInset();

  // Kept from the start, as saving may take the record off the list
  const [record] = useState(() => records.find((r) => r.id === Number(id)));
  const [found, setFound] = useState<CatalogResult | null>(null);
  const [listenedOn, setListenedOn] = useState(date ?? dateKey());
  const [days] = useState(() => {
    const now = new Date();
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    return [
      { key: dateKey(now), label: 'Today' },
      { key: dateKey(yesterday), label: 'Yesterday' },
    ];
  });
  const [rating, setRating] = useState<number | null>(record?.rating ?? null);
  const [notes, setNotes] = useState(record?.status === 'Owned' ? '' : (record?.notes ?? ''));
  const interested = record?.status === 'Interested';
  const [heardBefore, setHeardBefore] = useState(!!record && !interested);
  const [outcome, setOutcome] = useState<Outcome | null>(interested ? null : 'Keep');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ goalReached: boolean } | null>(null);

  function pick(album: CatalogResult) {
    const same = (other: { artistName: string; title: string }) =>
      other.artistName.toLowerCase() === album.artistName.toLowerCase() &&
      other.title.toLowerCase() === album.title.toLowerCase();
    // A first guess, which the user can change
    setHeardBefore(records.some((r) => r.status === 'Owned' && same(r)) || !!listening?.recent.some(same));
    setFound(album);
  }

  function choose(next: Outcome) {
    setOutcome(next);
    setError('');
  }

  async function save() {
    if (!outcome) {
      setError('Choose where the album goes next.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const before = listening?.thisWeek ?? 0;
      const result = await api.log({
        recordId: record?.id ?? null,
        album: found && {
          catalogAlbumId: found.catalogAlbumId,
          discogsMasterId: found.discogsMasterId,
          artistName: found.artistName,
          title: found.title,
          releaseYear: found.releaseYear,
          coverImageUrl: found.defaultCoverUrl,
        },
        listenedOn,
        heardBefore,
        rating,
        notes: notes.trim() || null,
        outcome,
      });
      if (result.record) put(result.record);
      else if (record) drop(record.id);
      if (record && (await preferences.load('listening-pick')) === String(record.id)) {
        await preferences.clear('listening-pick');
      }
      update(result.listening);
      const { thisWeek, weeklyGoal } = result.listening;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      // Only new albums this week move the goal along
      if (thisWeek > before) setDone({ goalReached: before < weeklyGoal && thisWeek >= weeklyGoal });
      else router.back();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  if (done && listening) {
    const left = listening.weeklyGoal - listening.thisWeek;
    return (
      <View style={[styles.done, { paddingTop: insets.top, paddingBottom: bottom + 16 }]}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
          <GoalRing done={listening.thisWeek} goal={listening.weeklyGoal} size={230} />
          <Txt variant="hero" style={{ textAlign: 'center' }}>
            {done.goalReached ? 'Weekly goal done!' : left > 0 ? 'Nice listening!' : 'Bonus album!'}
          </Txt>
          <Txt color={colors.textSecondary} style={{ textAlign: 'center' }}>
            {left > 0
              ? `${left} more ${left === 1 ? 'album' : 'albums'} to reach this week's goal.`
              : `${listening.thisWeek} new ${listening.thisWeek === 1 ? 'album' : 'albums'} this week.`}
          </Txt>
          {listening.streak > 0 && left <= 0 && (
            <View style={{ alignItems: 'center', gap: 4 }}>
              <Streak weeks={listening.streak} size={44} />
              <Txt variant="strong" color={colors.gold}>
                week streak
              </Txt>
            </View>
          )}
        </View>
        <Button label="Continue" onPress={() => router.back()} />
        {done.goalReached && <Confetti />}
      </View>
    );
  }

  const album = record ? { ...record, cover: record.coverImageUrl } : found && { ...found, cover: found.defaultCoverUrl };

  return (
    <KeyboardView style={{ paddingTop: insets.top }}>
      <View style={styles.bar}>
        <IconButton icon="close" label="Close without saving" onPress={() => router.back()} />
        <Txt variant="strong">What did you hear?</Txt>
        <View style={{ width: 44 }} />
      </View>

      {!album ? (
        id ? (
          <EmptyState icon="disc-outline" title="Record not found" body="It may have been removed from your cabinet." />
        ) : (
          <AlbumSearch onPick={pick} />
        )
      ) : (
        <>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: gutter, gap: 22 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <Cover uri={album.cover} size={96} />
              <View style={{ flex: 1, gap: 2 }}>
                <Txt variant="title" numberOfLines={2}>
                  {album.title}
                </Txt>
                <Txt color={colors.textSecondary} numberOfLines={1}>
                  {album.artistName}
                </Txt>
              </View>
            </View>

            <View style={{ gap: 10 }}>
              <Txt variant="mono" color={colors.textSecondary}>
                When?
              </Txt>
              <View style={styles.chips}>
                {date && !days.some((d) => d.key === date) && (
                  <Chip label={formatDay(date)} selected={listenedOn === date} onPress={() => setListenedOn(date)} />
                )}
                {days.map((d) => (
                  <Chip key={d.key} label={d.label} selected={listenedOn === d.key} onPress={() => setListenedOn(d.key)} />
                ))}
              </View>
              <View style={styles.chips}>
                <Chip label="New to me" selected={!heardBefore} onPress={() => setHeardBefore(false)} />
                <Chip label="Heard it before" selected={heardBefore} onPress={() => setHeardBefore(true)} />
              </View>
              <Txt variant="small" color={colors.textSecondary}>
                {heardBefore ? "Goes in your log, but not towards the weekly goal." : 'Counts towards your weekly goal.'}
              </Txt>
            </View>

            <View style={{ gap: 6 }}>
              <Txt variant="mono" color={colors.textSecondary}>
                How was it?
              </Txt>
              <Stars value={rating} onChange={setRating} size={38} />
            </View>

            <Field
              label="Notes"
              value={notes}
              onChangeText={setNotes}
              maxLength={1000}
              multiline
              placeholder="Favourite track, what it reminded you of..."
              style={{ minHeight: 110, textAlignVertical: 'top' }}
            />

            {(interested || !record) && (
              <View style={{ gap: 10 }}>
                <Txt variant="mono" color={colors.textSecondary}>
                  What next?
                </Txt>
                <View style={styles.chips}>
                  <Chip label="Add to want list" selected={outcome === 'Wantlist'} onPress={() => choose('Wantlist')} />
                  <Chip
                    label={record ? 'Stay interested' : 'Just note it down'}
                    selected={outcome === 'Keep'}
                    onPress={() => choose('Keep')}
                  />
                  {record && <Chip label="Not for me" selected={outcome === 'Remove'} onPress={() => choose('Remove')} />}
                </View>
              </View>
            )}
          </ScrollView>
          <View style={[styles.footer, { paddingBottom: bottom + 12 }]}>
            {!!error && <ErrorNote message={error} />}
            <Button label="Save" busy={busy} onPress={save} />
          </View>
        </>
      )}
    </KeyboardView>
  );
}

function AlbumSearch({ onPick }: { onPick: (album: CatalogResult) => void }) {
  const [query, setQuery] = useState('');
  // The search the results are for, so older ones never show under a newer search
  const [answer, setAnswer] = useState<{ term: string; results: CatalogResult[]; error: string } | null>(null);
  const term = query.trim();
  const current = answer?.term === term ? answer : null;

  useEffect(() => {
    if (!term) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      cabinet
        .search(term, true)
        .then((results) => !cancelled && setAnswer({ term, results, error: '' }))
        .catch((e: Error) => !cancelled && setAnswer({ term, results: [], error: e.message }));
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [term]);

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ padding: gutter, gap: 12 }}
    >
      <SearchBox autoFocus placeholder="Album or artist" value={query} onChangeText={setQuery} onClear={() => setQuery('')} />
      {!!term && !current && <ActivityIndicator color={colors.text} style={{ marginTop: 30 }} />}
      {!!term && !!current?.error && <ErrorNote message={current.error} />}
      {!!term && current && !current.error && current.results.length === 0 && (
        <EmptyState icon="search" title="Nothing found" body="Check the spelling, or try just the artist." />
      )}
      {!!term &&
        current?.results.map((album, i) => (
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityLabel={`${album.title} by ${album.artistName}`}
            onPress={() => onPick(album)}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.65 }]}
          >
            <Cover uri={album.defaultCoverUrl} size={56} radius={4} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt variant="strong" numberOfLines={1}>
                {album.title}
              </Txt>
              <Txt variant="small" color={colors.textSecondary} numberOfLines={1}>
                {[album.artistName, album.releaseYear].filter(Boolean).join(' · ')}
              </Txt>
            </View>
          </Pressable>
        ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6 },
  footer: { gap: 12, paddingHorizontal: gutter, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  done: { flex: 1, paddingHorizontal: gutter },
});
