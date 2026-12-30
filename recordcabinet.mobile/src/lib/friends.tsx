import { createContext, use, useCallback, useEffect, useMemo, useState, type PropsWithChildren } from 'react';

import { friends, type FriendsOverview } from './api';

const EMPTY: FriendsOverview = { friends: [], incomingRequests: [], outgoingRequests: [] };

const FriendsContext = createContext<{
  overview: FriendsOverview;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
} | null>(null);

export function useFriends() {
  const value = use(FriendsContext);
  if (!value) throw new Error('useFriends must be used inside FriendsProvider');
  return value;
}

/** Shared so the tab bar can show how many requests are waiting. */
export function FriendsProvider({ children }: PropsWithChildren) {
  const [overview, setOverview] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(
    () =>
      friends
        .overview()
        .then((next) => {
          setOverview(next);
          setError(null);
        })
        .catch((e: Error) => setError(e.message))
        .finally(() => setLoading(false)),
    [],
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  const value = useMemo(() => ({ overview, loading, error, refresh }), [overview, loading, error, refresh]);
  return <FriendsContext value={value}>{children}</FriendsContext>;
}
