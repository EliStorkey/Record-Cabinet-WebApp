import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';

import { cabinet, type CabinetRecord } from './api';

type Cabinet = {
  records: CabinetRecord[];
  owned: CabinetRecord[];
  wantlist: CabinetRecord[];
  artistCount: number;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  /** Adds or replaces a record after the server has saved it. */
  put: (record: CabinetRecord) => void;
  drop: (id: number) => void;
};

const CabinetContext = createContext<Cabinet | null>(null);

export function useCabinet() {
  const value = use(CabinetContext);
  if (!value) throw new Error('useCabinet must be used inside CabinetProvider');
  return value;
}

/** Loads the whole cabinet once, so every screen filters instantly and stays in step. */
export function CabinetProvider({ children }: PropsWithChildren) {
  const [records, setRecords] = useState<CabinetRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(
    () =>
      cabinet
        .list()
        .then((list) => {
          setRecords(list);
          setError(null);
        })
        .catch((e: Error) => setError(e.message))
        .finally(() => setLoading(false)),
    [],
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  const put = useCallback((record: CabinetRecord) => {
    setRecords((current) =>
      current.some((r) => r.id === record.id)
        ? current.map((r) => (r.id === record.id ? record : r))
        : [record, ...current],
    );
  }, []);

  const drop = useCallback((id: number) => {
    setRecords((current) => current.filter((r) => r.id !== id));
  }, []);

  const value = useMemo(() => {
    const owned = records.filter((r) => r.status === 'Owned');
    return {
      records,
      owned,
      wantlist: records.filter((r) => r.status === 'Wantlist'),
      artistCount: new Set(owned.map((r) => r.artistId)).size,
      loading,
      error,
      refresh,
      put,
      drop,
    };
  }, [records, loading, error, refresh, put, drop]);

  return <CabinetContext value={value}>{children}</CabinetContext>;
}
