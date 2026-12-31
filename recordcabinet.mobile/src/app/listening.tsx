import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Cover } from '@/components/covers';
import { ListenRow, formatDay } from '@/components/listen-row';
import { Streak } from '@/components/listening-card';
import { GoalRing } from '@/components/spinny';
import { Button, Chip, ErrorNote, IconButton, Txt } from '@/components/ui';
import { listening as api, type CabinetRecord } from '@/lib/api';
import { useCabinet } from '@/lib/cabinet';
import { useListening } from '@/lib/listening';
import * as preferences from '@/lib/preferences';
import { loadReminderDay, saveReminderDay, updateReminders, type ReminderDay } from '@/lib/reminder';
import { colors, gutter } from '@/lib/theme';

const GOALS = [1, 2, 3, 5];

const REMINDERS: { day: ReminderDay | null; label: string }[] = [
  { day: null, label: 'Off' },
  { day: 3, label: 'Wednesday' },
  { day: 5, label: 'Friday' },
  { day: 0, label: 'Sunday' },
];

/** How long each cover shows while shuffling, slowing towards the end. */
const SHUFFLE_MS = [60, 60, 70, 80, 90, 110, 130, 160, 200, 260];

export default function ListeningScreen() {
  const { listening, error, refresh, update } = useListening();
  const insets = useSafeAreaInsets();
  const [reminder, setReminder] = useState<ReminderDay | null>(null);
  // Shown next to the settings, as the page is longer than the screen
  const [problem, setProblem] = useState('');

  useEffect(() => {
    loadReminderDay().then(setReminder);
  }, []);

  async function run(action: () => Promise<void>) {
    setProblem('');
    try {
      await action();
    } catch (e) {
      setProblem((e as Error).message);
    }
  }

  const changeGoal = (goal: number) => run(async () => update(await api.setGoal(goal)));

  const changeReminder = (day: ReminderDay | null) =>
    run(async () => {
      await saveReminderDay(day);
      setReminder(day);
      if (listening) await updateReminders(listening);
    });

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <View style={styles.bar}>
        <IconButton icon="chevron-back" label="Back" onPress={() => router.back()} />
        <Txt variant="title" style={{ flex: 1 }}>
          Weekly listening
        </Txt>
        {listening && <Streak weeks={listening.streak} size={24} />}
      </View>

      <ScrollView contentContainerStyle={{ padding: gutter, paddingBottom: insets.bottom + 32, gap: 26 }}>
        {error && <ErrorNote message={error} onRetry={refresh} />}
        {!listening ? (
          !error && <ActivityIndicator color={colors.text} style={{ marginTop: 60 }} />
        ) : (
          <>
            <View style={{ alignItems: 'center', gap: 10 }}>
              <GoalRing done={listening.thisWeek} goal={listening.weeklyGoal} size={190} />
              <Txt variant="title">
                {listening.thisWeek} of {listening.weeklyGoal} this week
              </Txt>
              <Txt color={colors.textSecondary} style={{ textAlign: 'center' }}>
                {listening.thisWeek >= listening.weeklyGoal
                  ? "That's your goal done. Anything more is a bonus."
                  : listening.streak > 0
                    ? `Hit your goal by Sunday to make it ${listening.streak + 1} weeks in a row.`
                    : 'Hit your goal by Sunday to start a streak.'}
              </Txt>
              <View style={styles.weeks}>
                {listening.weeks.map((week) => (
                  <View
                    key={week.startsOn}
                    accessible
                    accessibilityLabel={`Week of ${formatDay(week.startsOn)}: ${week.albums} albums${week.goalMet ? ', goal met' : ''}`}
                    style={[styles.week, week.goalMet && { backgroundColor: colors.gold, borderColor: colors.gold }]}
                  >
                    {week.goalMet ? (
                      <Ionicons name="checkmark" size={18} color={colors.canvas} />
                    ) : (
                      <Txt variant="small" color={colors.textSecondary}>
                        {week.albums || ''}
                      </Txt>
                    )}
                  </View>
                ))}
              </View>
            </View>

            <Pick />

            <View style={styles.panel}>
              <Txt variant="strong">Albums a week</Txt>
              <View style={styles.chips}>
                {GOALS.map((goal) => (
                  <Chip
                    key={goal}
                    label={String(goal)}
                    selected={listening.weeklyGoal === goal}
                    onPress={() => changeGoal(goal)}
                  />
                ))}
              </View>
              <Txt variant="strong" style={{ marginTop: 6 }}>
                Send a reminder if the goal isn&apos;t met
              </Txt>
              <View style={styles.chips}>
                {REMINDERS.map(({ day, label }) => (
                  <Chip key={label} label={label} selected={reminder === day} onPress={() => changeReminder(day)} />
                ))}
              </View>
              {!!problem && <ErrorNote message={problem} />}
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Stat value={listening.totalAlbums} label="Albums heard" />
              <Stat value={listening.bestStreak} label="Best streak" />
            </View>

            <View style={{ gap: 14 }}>
              {listening.recent.length > 0 && <Txt variant="title">Listening log</Txt>}
              {listening.recent.slice(0, 3).map((listen) => (
                <ListenRow key={listen.id} listen={listen} />
              ))}
              <Button
                kind="outline"
                icon="calendar-outline"
                label="Open the calendar"
                onPress={() => router.push('/calendar')}
              />
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

/** Shuffles the interested list to choose what to hear next, and remembers the choice. */
function Pick() {
  const { interested, loading } = useCabinet();
  const [pickId, setPickId] = useState<number | null>(null);
  const [flash, setFlash] = useState<CabinetRecord | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useFocusEffect(
    useCallback(() => {
      preferences.load('listening-pick').then((saved) => setPickId(saved ? Number(saved) : null));
    }, []),
  );
  useEffect(() => () => clearTimeout(timer.current), []);

  const pick = interested.find((r) => r.id === pickId);
  const showing = flash ?? pick;

  async function shuffle() {
    const others = interested.filter((r) => r.id !== pickId);
    const random = () => others[Math.floor(Math.random() * others.length)];
    const winner = random();
    const steps = (await AccessibilityInfo.isReduceMotionEnabled()) || others.length < 2 ? [] : SHUFFLE_MS;

    const step = (i: number) => {
      if (i < steps.length) {
        setFlash(random());
        timer.current = setTimeout(() => step(i + 1), steps[i]);
        return;
      }
      setFlash(null);
      setPickId(winner.id);
      preferences.save('listening-pick', String(winner.id));
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    };
    step(0);
  }

  const logOther = () => router.push('/log');

  if (interested.length === 0) {
    return loading ? null : (
      <View style={[styles.panel, { alignItems: 'center' }]}>
        <Txt variant="title">Nothing to shuffle yet</Txt>
        <Txt color={colors.textSecondary} style={{ textAlign: 'center' }}>
          Swipe right on albums in Discover to fill your interested list.
        </Txt>
        <Button label="Find some albums" onPress={() => router.navigate('/discover')} style={{ marginTop: 6 }} />
        <Button kind="outline" label="Log another album" onPress={logOther} />
      </View>
    );
  }

  return (
    <View style={[styles.panel, { alignItems: 'center' }]}>
      <Txt variant="mono" color={colors.accentBright}>
        {flash ? 'Shuffling...' : pick ? 'Your next listen' : `${interested.length} albums waiting`}
      </Txt>
      <Cover uri={showing?.coverImageUrl ?? null} size={200} radius={12} />
      <View style={{ alignItems: 'center', minHeight: 46 }}>
        <Txt variant="title" numberOfLines={1}>
          {showing?.title ?? 'What will it be?'}
        </Txt>
        <Txt color={colors.textSecondary} numberOfLines={1}>
          {showing?.artistName ?? 'Shuffle your interested list to find out'}
        </Txt>
      </View>
      <View style={{ alignSelf: 'stretch', gap: 10 }}>
        {pick && (
          <Button
            label="I've listened to it"
            icon="checkmark-circle"
            busy={!!flash}
            onPress={() => router.push({ pathname: '/log', params: { id: String(pick.id) } })}
          />
        )}
        {(!pick || interested.length > 1) && (
          <Button
            kind={pick ? 'outline' : 'primary'}
            label={pick ? 'Shuffle again' : 'Shuffle'}
            icon="shuffle"
            busy={!!flash}
            onPress={shuffle}
          />
        )}
        <Button kind="outline" label="Log another album" onPress={logOther} />
      </View>
    </View>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={[styles.panel, { flex: 1, gap: 2 }]}>
      <Txt variant="hero" style={{ fontSize: 26 }}>
        {value}
      </Txt>
      <Txt variant="small" color={colors.textSecondary}>
        {label}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingLeft: 6, paddingRight: gutter },
  weeks: { flexDirection: 'row', gap: 7, marginTop: 6 },
  week: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panel: {
    gap: 12,
    padding: 16,
    borderRadius: 18,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
