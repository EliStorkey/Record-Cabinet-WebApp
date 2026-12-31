import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ListenRow, formatDay } from '@/components/listen-row';
import { Button, EmptyState, ErrorNote, IconButton, Txt } from '@/components/ui';
import { dateKey, listening as api, type Listen } from '@/lib/api';
import { useListening } from '@/lib/listening';
import { colors, gutter } from '@/lib/theme';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Everything the user has listened to, new or not, a month at a time. */
export default function Calendar() {
  const { refresh } = useListening();
  const insets = useSafeAreaInsets();
  const today = dateKey();
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [day, setDay] = useState<string | null>(null);
  // The month the listens are for, so an earlier one never shows under a new heading
  const [loaded, setLoaded] = useState<{ month: string; listens: Listen[] } | null>(null);
  const [error, setError] = useState('');

  const key = dateKey(month);
  const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const days = Array.from({ length }, (_, i) => dateKey(new Date(month.getFullYear(), month.getMonth(), i + 1)));
  const blanks = (month.getDay() + 6) % 7;
  const last = days[length - 1];

  const load = useCallback(
    () =>
      api
        .between(key, last)
        .then((listens) => ({ listens, error: '' }))
        .catch((e: Error) => ({ listens: null, error: e.message })),
    [key, last],
  );

  // Also loads again on coming back from logging something
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      load().then((result) => {
        if (cancelled) return;
        setError(result.error);
        if (result.listens) setLoaded({ month: key, listens: result.listens });
      });
      return () => {
        cancelled = true;
      };
    }, [load, key]),
  );

  const listens = loaded?.month === key ? loaded.listens : null;
  const shown = listens?.filter((l) => !day || l.listenedOn === day);

  function turn(by: number) {
    setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1));
    setDay(null);
    setError('');
  }

  const confirmRemove = (listen: Listen) =>
    Alert.alert('Remove from your log?', `"${listen.title}" on ${formatDay(listen.listenedOn)} will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.remove(listen.id);
            setLoaded((now) => now && { ...now, listens: now.listens.filter((l) => l.id !== listen.id) });
            await refresh();
          } catch (e) {
            setError((e as Error).message);
          }
        },
      },
    ]);

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <View style={styles.bar}>
        <IconButton icon="chevron-back" label="Back" onPress={() => router.back()} />
        <Txt variant="title">Listening log</Txt>
      </View>

      <ScrollView contentContainerStyle={{ padding: gutter, gap: 18 }}>
        <View style={styles.month}>
          <IconButton icon="chevron-back" label="Previous month" onPress={() => turn(-1)} />
          <Txt variant="title">{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</Txt>
          {last < today ? (
            <IconButton icon="chevron-forward" label="Next month" onPress={() => turn(1)} />
          ) : (
            <View style={{ width: 44 }} />
          )}
        </View>

        <View style={styles.grid}>
          {WEEKDAYS.map((name) => (
            <View key={name} style={styles.cell}>
              <Txt variant="small" color={colors.textSecondary}>
                {name}
              </Txt>
            </View>
          ))}
          {Array.from({ length: blanks }, (_, i) => (
            <View key={i} style={styles.cell} />
          ))}
          {days.map((date, i) => {
            const heard = listens?.filter((l) => l.listenedOn === date) ?? [];
            return (
              <View key={date} style={styles.cell}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${formatDay(date)}, ${heard.length} ${heard.length === 1 ? 'album' : 'albums'}`}
                  accessibilityState={{ selected: day === date, disabled: date > today }}
                  disabled={date > today}
                  onPress={() => setDay(day === date ? null : date)}
                  style={[
                    styles.day,
                    date === today && { borderColor: colors.textSecondary },
                    day === date && { borderColor: colors.accentBright },
                    date > today && { opacity: 0.35 },
                  ]}
                >
                  {heard[0]?.coverImageUrl && (
                    <>
                      <Image source={heard[0].coverImageUrl} contentFit="cover" style={StyleSheet.absoluteFill} />
                      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(11, 12, 14, 0.45)' }]} />
                    </>
                  )}
                  <Txt variant="strong" color={heard.length ? colors.text : colors.textSecondary}>
                    {i + 1}
                  </Txt>
                  {heard.length > 1 && (
                    <View style={styles.count}>
                      <Txt variant="strong" color={colors.canvas} style={{ fontSize: 10, lineHeight: 14 }}>
                        {heard.length}
                      </Txt>
                    </View>
                  )}
                  {heard.length === 1 && !heard[0].coverImageUrl && <View style={styles.dot} />}
                </Pressable>
              </View>
            );
          })}
        </View>

        {!!error && <ErrorNote message={error} />}
        {!shown ? (
          !error && <ActivityIndicator color={colors.text} style={{ marginTop: 30 }} />
        ) : shown.length === 0 ? (
          <EmptyState
            icon="musical-notes-outline"
            title={day ? 'Nothing logged' : 'Nothing logged this month'}
            body={day ? `Log what you heard on ${formatDay(day)} below.` : 'Tap a day to fill it in, or log a listen below.'}
          />
        ) : (
          shown.map((listen) => <ListenRow key={listen.id} listen={listen} onRemove={() => confirmRemove(listen)} />)
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Button
          icon="add"
          label={day && day !== today ? `Log for ${formatDay(day)}` : 'Log a listen'}
          onPress={() => router.push({ pathname: '/log', params: day ? { date: day } : {} })}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 },
  month: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  // Just under a seventh, so rounding never pushes Sunday onto the next row
  cell: { width: '14.28%', padding: 2, alignItems: 'center' },
  day: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: 'transparent',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  count: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    minWidth: 15,
    paddingHorizontal: 3,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: colors.gold,
  },
  dot: { position: 'absolute', bottom: 5, width: 5, height: 5, borderRadius: 3, backgroundColor: colors.gold },
  footer: { paddingHorizontal: gutter, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
});
