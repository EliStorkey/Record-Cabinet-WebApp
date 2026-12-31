import { isRunningInExpoGo } from 'expo';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { Listening } from './api';
import * as preferences from './preferences';

/** As in Date.getDay(). */
export type ReminderDay = 3 | 5 | 0;

const CHANNEL = 'weekly-listening';
const HOUR = 18;
/** Reminders are set this far ahead, in case the app isn't opened for a while. */
const WEEKS = 4;

export async function loadReminderDay(): Promise<ReminderDay | null> {
  const saved = await preferences.load('reminder-day');
  return saved === null ? null : (Number(saved) as ReminderDay);
}

/** Throws with a message to show when reminders can't be sent. */
export async function saveReminderDay(day: ReminderDay | null) {
  if (day === null) {
    await preferences.clear('reminder-day');
    return;
  }
  // Its Android version can't create the channel: https://github.com/expo/expo/issues/53907
  if (isRunningInExpoGo()) throw new Error('Reminders only work in the installed app, not in Expo Go.');
  // Android only asks for permission once there is a channel
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Weekly listening',
      // eslint-disable-next-line import/namespace -- it is there, but the lint rule cannot read the package's enums
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) throw new Error("Allow notifications for Record Cabinet in your phone's settings, then try again.");
  await preferences.save('reminder-day', String(day));
}

export const cancelReminders = () => Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});

async function schedule({ weeklyGoal, thisWeek, streak }: Listening) {
  await cancelReminders();
  const day = await loadReminderDay();
  if (day === null) return;

  const now = new Date();
  // Weeks run from Monday to Sunday, as on the server
  const monday = now.getDate() - ((now.getDay() + 6) % 7);
  for (let week = 0; week < WEEKS; week++) {
    const date = new Date(now.getFullYear(), now.getMonth(), monday + week * 7 + ((day + 6) % 7), HOUR);
    const left = week === 0 ? weeklyGoal - thisWeek : weeklyGoal;
    if (date <= now || left <= 0) continue;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: week === 0 && streak > 0 ? `Keep your ${streak}-week streak spinning` : 'Your turntable misses you',
        body: `${left} new ${left === 1 ? 'album' : 'albums'} to go this week. Shuffle one from your list?`,
        data: { url: '/listening' },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL },
    });
  }
}

// One at a time, so two updates close together never leave doubles behind
let queue = Promise.resolve();

/** Sets the coming reminders again, leaving out this week's once the goal is met. */
export function updateReminders(listening: Listening) {
  queue = queue.then(() => schedule(listening)).catch(() => {});
  return queue;
}

/** Calls back with the screen to open when a reminder is tapped, including the one that started the app. */
export function onReminderTapped(open: () => void) {
  const handle = (response: Notifications.NotificationResponse | null) => {
    if (response?.notification.request.content.data?.url !== '/listening') return;
    Notifications.clearLastNotificationResponse();
    open();
  };
  handle(Notifications.getLastNotificationResponse());
  const subscription = Notifications.addNotificationResponseReceivedListener(handle);
  return () => subscription.remove();
}
