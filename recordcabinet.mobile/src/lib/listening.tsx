import { router } from 'expo-router';
import { createContext, use, useCallback, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';

import { listening as api, type Listening } from './api';
import { onReminderTapped, updateReminders } from './reminder';

const ListeningContext = createContext<{
  listening: Listening | null;
  error: string | null;
  refresh: () => Promise<void>;
  /** Replaces it with what the server sent back. */
  update: (listening: Listening) => void;
} | null>(null);

export function useListening() {
  const value = use(ListeningContext);
  if (!value) throw new Error('useListening must be used inside ListeningProvider');
  return value;
}

/** The weekly listening goal and streak, kept in step with the phone's reminders. */
export function ListeningProvider({ children }: PropsWithChildren) {
  const [listening, setListening] = useState<Listening | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(
    () =>
      api
        .get()
        .then((next) => {
          setListening(next);
          setError(null);
        })
        .catch((e: Error) => setError(e.message)),
    [],
  );

  useEffect(() => {
    refresh();
    // A new week may have started while the app was in the background
    const subscription = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    return () => subscription.remove();
  }, [refresh]);

  useEffect(() => {
    if (listening) updateReminders(listening);
  }, [listening]);

  useEffect(() => onReminderTapped(() => router.navigate('/listening')), []);

  const value = useMemo(
    () => ({ listening, error, refresh, update: setListening }),
    [listening, error, refresh],
  );
  return <ListeningContext value={value}>{children}</ListeningContext>;
}
