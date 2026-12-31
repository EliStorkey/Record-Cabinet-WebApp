import { createContext, use, useCallback, useEffect, useState, type PropsWithChildren } from 'react';

import { cancelReminders } from './reminder';
import { ApiError, auth, setSessionExpiredHandler, type User } from './api';

type State =
  | { status: 'loading' | 'signedOut' | 'offline'; user: null }
  | { status: 'signedIn'; user: User };

const SIGNED_OUT: State = { status: 'signedOut', user: null };

const SessionContext = createContext<{
  state: State;
  restore: () => Promise<void>;
  setUser: (user: User) => void;
  signOut: () => Promise<void>;
} | null>(null);

export function useSession() {
  const value = use(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionProvider');
  return value;
}

export function useUser() {
  const { state, setUser } = useSession();
  return { user: state.user, setUser };
}

export function SessionProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<State>({ status: 'loading', user: null });

  const setUser = useCallback((user: User) => setState({ status: 'signedIn', user }), []);

  const restore = useCallback(
    () =>
      auth
        .hasSession()
        .then((saved) => (saved ? auth.me() : null))
        .then((user) => setState(user ? { status: 'signedIn', user } : SIGNED_OUT))
        .catch((error) => {
          const rejected = error instanceof ApiError && error.status === 401;
          setState(rejected ? SIGNED_OUT : { status: 'offline', user: null });
        }),
    [],
  );

  const signOut = useCallback(async () => {
    await auth.signOut();
    await cancelReminders();
    setState(SIGNED_OUT);
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => setState(SIGNED_OUT));
    restore();
  }, [restore]);

  return <SessionContext value={{ state, restore, setUser, signOut }}>{children}</SessionContext>;
}
