import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Cover } from '@/components/covers';
import { Button, EmptyState, ErrorNote, IconButton, Txt } from '@/components/ui';
import { Vinyl } from '@/components/vinyl';
import { cabinet } from '@/lib/api';
import { useCabinet } from '@/lib/cabinet';
import { colors, gutter } from '@/lib/theme';

function formatDate(value: string) {
  // The server sends UTC times without saying so
  const date = new Date(/Z|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`);
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function RecordScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { records, loading, put, drop } = useCabinet();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const record = records.find((r) => r.id === Number(id));
  if (!record) {
    return (
      <View style={{ flex: 1, paddingTop: insets.top }}>
        <IconButton icon="chevron-back" label="Back" onPress={() => router.back()} />
        {!loading && (
          <EmptyState icon="disc-outline" title="Record not found" body="It may have been removed from your cabinet." />
        )}
      </View>
    );
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const markOwned = () =>
    run(async () => {
      put(await cabinet.markOwned(record.id));
      setBusy(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    });

  function confirmRemove() {
    Alert.alert('Remove record?', `"${record!.title}" will be removed from your cabinet.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () =>
          run(async () => {
            await cabinet.remove(record!.id);
            router.back();
            drop(record!.id);
          }),
      },
    ]);
  }

  const coverSize = Math.min(width * 0.62, 300);

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.backdrop}>
        {record.coverImageUrl && (
          <Image source={record.coverImageUrl} blurRadius={40} contentFit="cover" style={StyleSheet.absoluteFill} />
        )}
        <LinearGradient colors={['rgba(11,12,14,0.35)', colors.canvas]} style={StyleSheet.absoluteFill} />
      </View>

      <ScrollView contentContainerStyle={{ paddingTop: insets.top, paddingBottom: insets.bottom + 32 }}>
        <View style={styles.bar}>
          <IconButton icon="chevron-back" label="Back" onPress={() => router.back()} />
          <IconButton
            icon="create-outline"
            label="Edit record"
            onPress={() => router.push({ pathname: '/edit', params: { id: String(record.id) } })}
          />
        </View>

        {/* The record peeks out from behind its sleeve */}
        <View style={[styles.sleeve, { width: coverSize * 1.24, height: coverSize }]}>
          <View style={{ position: 'absolute', right: 0 }}>
            <Vinyl size={coverSize * 0.94} cover={record.coverImageUrl} />
          </View>
          <Cover uri={record.coverImageUrl} size={coverSize} style={styles.shadow} />
        </View>

        <View style={{ paddingHorizontal: gutter + 4, gap: 20 }}>
          <View style={{ gap: 6 }}>
            <Txt variant="hero" style={{ fontSize: 26, lineHeight: 31 }}>
              {record.title}
            </Txt>
            <Txt variant="strong">{record.artistName}</Txt>
            <Txt variant="small" color={colors.textSecondary}>
              {[record.format, record.releaseYear].filter(Boolean).join(' · ')}
            </Txt>
          </View>

          {!!error && <ErrorNote message={error} />}

          {record.status === 'Wantlist' ? (
            <Button label="Got it! Mark as owned" icon="checkmark-circle" busy={busy} onPress={markOwned} />
          ) : (
            <Txt variant="strong" color={colors.sage}>
              ✓ In your collection
            </Txt>
          )}

          <View style={styles.details}>
            <Detail label="Pressing" value={record.pressing} />
            <Detail label="Liner notes" value={record.notes} />
            <Detail label="Added" value={formatDate(record.dateAdded)} />
          </View>

          <Button kind="danger" label="Remove from cabinet" onPress={confirmRemove} />
        </View>
      </ScrollView>
    </View>
  );
}

function Detail({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <View style={{ gap: 4 }}>
      <Txt variant="mono" color={colors.textSecondary}>
        {label}
      </Txt>
      <Txt selectable>{value}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, height: 440, overflow: 'hidden', backgroundColor: colors.elevated },
  bar: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6 },
  sleeve: { alignSelf: 'center', justifyContent: 'center', marginTop: 8, marginBottom: 28 },
  shadow: { boxShadow: '0 12px 28px rgba(0, 0, 0, 0.55)' },
  details: { gap: 18, padding: 16, borderRadius: 12, backgroundColor: colors.surface },
});
