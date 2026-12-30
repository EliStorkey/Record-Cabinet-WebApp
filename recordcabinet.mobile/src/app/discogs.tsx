import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, AppState, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, ErrorNote, IconButton, Txt } from '@/components/ui';
import { discogs, type DiscogsImportResult, type DiscogsStatus } from '@/lib/api';
import { useCabinet } from '@/lib/cabinet';
import { colors, gutter } from '@/lib/theme';

// Each code works once, and Android can hand the app the same link again
let usedToken: string | null = null;

/** Reads the one-time code from the link Discogs sends the user back with. */
function takeCode(url: string | null) {
  if (!url) return null;
  const { oauth_token: token, oauth_verifier: verifier } = Linking.parse(url).queryParams ?? {};
  if (typeof token !== 'string' || typeof verifier !== 'string' || token === usedToken) return null;
  usedToken = token;
  return { token, verifier };
}

export default function Discogs() {
  const { refresh } = useCabinet();
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState<DiscogsStatus | null>(null);
  const [collection, setCollection] = useState(true);
  const [wantlist, setWantlist] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<DiscogsImportResult | null>(null);

  const load = useCallback(
    () =>
      discogs
        .status()
        .then((next) => {
          setStatus(next);
          if (next.connected) setError('');
        })
        .catch((e: Error) => setError(e.message)),
    [],
  );

  useEffect(() => {
    load();
    // The account may have been connected on the website in the meantime
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') load();
    });
    return () => subscription.remove();
  }, [load]);

  // Listen for the whole life of the screen: people leave the browser and come back while signing in
  useEffect(() => {
    const finish = (url: string | null) => {
      const code = takeCode(url);
      if (!code) return;
      setBusy(true);
      discogs
        .complete(code.token, code.verifier)
        .then((next) => {
          setStatus(next);
          setError('');
        })
        .catch((e: Error) => setError(e.message))
        .finally(() => setBusy(false));
    };
    const subscription = Linking.addEventListener('url', ({ url }) => finish(url));
    // Android may have closed the app while the browser was open
    Linking.getInitialURL().then(finish);
    return () => subscription.remove();
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const connect = () =>
    run(async () => {
      const { authorizeUrl } = await discogs.start(Linking.createURL('discogs'));
      // In the app's own task, switching apps and back returns to the browser, and no old tab is reused
      await WebBrowser.openBrowserAsync(authorizeUrl, { createTask: false });
    });

  const startImport = () =>
    run(async () => {
      setResult(null);
      setResult(await discogs.import(collection, wantlist));
      await refresh();
    });

  function confirmDisconnect() {
    Alert.alert('Disconnect Discogs?', 'Records you already imported stay in your cabinet.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Disconnect',
        style: 'destructive',
        onPress: () =>
          run(async () => {
            await discogs.disconnect();
            setStatus({ connected: false, discogsUserName: null });
            setResult(null);
          }),
      },
    ]);
  }

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <View style={styles.bar}>
        <IconButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <Txt variant="strong">Import from Discogs</Txt>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: gutter, paddingBottom: insets.bottom + 32, gap: 20 }}>
        {!!error && <ErrorNote message={error} onRetry={status ? undefined : load} />}

        {!status ? (
          !error && <ActivityIndicator color={colors.text} style={{ marginTop: 60 }} />
        ) : !status.connected ? (
          <View style={styles.intro}>
            <Ionicons name="cloud-download-outline" size={52} color={colors.accentBright} />
            <Txt variant="title" style={{ textAlign: 'center' }}>
              Bring your collection with you
            </Txt>
            <Txt color={colors.textSecondary} style={{ textAlign: 'center' }}>
              Sign in to Discogs in your browser, then choose what to import. Covers, years and pressings come across
              too.
            </Txt>
            <Button label="Connect Discogs" icon="open-outline" busy={busy} onPress={connect} style={{ alignSelf: 'stretch', marginTop: 8 }} />
          </View>
        ) : (
          <>
            <View style={styles.card}>
              <Ionicons name="checkmark-circle" size={26} color={colors.sage} />
              <View style={{ flex: 1 }}>
                <Txt variant="strong">Connected</Txt>
                <Txt variant="small" color={colors.textSecondary}>
                  {status.discogsUserName}
                </Txt>
              </View>
            </View>

            <View style={[styles.card, { flexDirection: 'column', alignItems: 'stretch', gap: 6 }]}>
              <Toggle label="Collection" value={collection} onChange={setCollection} disabled={busy} />
              <Toggle label="Want list" value={wantlist} onChange={setWantlist} disabled={busy} />
            </View>

            {result && <Summary result={result} />}

            {collection || wantlist ? (
              <Button label={result ? 'Import again' : 'Import now'} busy={busy} onPress={startImport} />
            ) : (
              <Txt color={colors.textSecondary} style={{ textAlign: 'center' }}>
                Choose at least one list to import.
              </Txt>
            )}
            <Txt variant="small" color={colors.textSecondary} style={{ textAlign: 'center' }}>
              {busy
                ? 'Importing. A big collection can take up to a minute.'
                : 'Records already in your cabinet are skipped. Up to 1,000 from each list.'}
            </Txt>
            {!busy && <Button kind="danger" label="Disconnect" onPress={confirmDisconnect} />}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Toggle({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled: boolean;
}) {
  return (
    <View style={styles.toggle}>
      <Txt variant="strong">{label}</Txt>
      <Switch
        accessibilityLabel={`Import ${label.toLowerCase()}`}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: colors.accent, false: colors.borderStrong }}
        thumbColor={colors.text}
      />
    </View>
  );
}

function Summary({ result }: { result: DiscogsImportResult }) {
  const added = result.importedOwned + result.importedWantlist;
  return (
    <View accessibilityRole="alert" style={[styles.card, { flexDirection: 'column', alignItems: 'flex-start', gap: 4 }]}>
      <Txt variant="title">
        {added === 0 ? "You're up to date" : `${added} ${added === 1 ? 'record' : 'records'} added`}
      </Txt>
      <Txt color={colors.textSecondary}>
        {result.importedOwned} owned · {result.importedWantlist} want list · {result.skippedDuplicates} skipped
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6 },
  intro: { alignItems: 'center', gap: 12, paddingTop: 48, paddingHorizontal: 12 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 12, backgroundColor: colors.surface },
  toggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
});
