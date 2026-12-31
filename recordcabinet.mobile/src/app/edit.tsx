import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Cover } from '@/components/covers';
import { Stars } from '@/components/stars';
import { KeyboardView, useBottomInset } from '@/components/keyboard-view';
import { Button, Chip, ErrorNote, Field, IconButton, Txt } from '@/components/ui';
import { cabinet, type CatalogResult, type RecordStatus } from '@/lib/api';
import { useCabinet } from '@/lib/cabinet';
import { colors, gutter } from '@/lib/theme';

const FORMATS = ['LP', '12"', '10"', '7"', 'EP', 'Box Set', 'CD', 'Cassette', 'Other'];

/**
 * Edits the record in `id`, or adds a new one, optionally filled in from an `album` and starting on
 * the shelf in `status`.
 */
export default function Edit() {
  const params = useLocalSearchParams<{ id?: string; album?: string; status?: RecordStatus }>();
  const { records, put } = useCabinet();
  const insets = useSafeAreaInsets();
  const bottom = useBottomInset();

  const [existing] = useState(() => records.find((r) => r.id === Number(params.id)));
  const [album] = useState<CatalogResult | null>(() => (params.album ? JSON.parse(params.album) : null));

  const [title, setTitle] = useState(existing?.title ?? album?.title ?? '');
  const [artistName, setArtistName] = useState(existing?.artistName ?? album?.artistName ?? '');
  const [year, setYear] = useState(String(existing?.releaseYear ?? album?.releaseYear ?? ''));
  const [format, setFormat] = useState(existing?.format ?? 'LP');
  const [status, setStatus] = useState<RecordStatus>(existing?.status ?? params.status ?? 'Owned');
  const [pressing, setPressing] = useState(existing?.pressing ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [rating, setRating] = useState(existing?.rating ?? null);
  const [cover, setCover] = useState(existing?.coverImageUrl ?? album?.defaultCoverUrl ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    if (!title.trim() || !artistName.trim()) {
      setError('Add a title and an artist first.');
      return;
    }
    if (year && !/^(19|20)\d\d$/.test(year)) {
      setError('Enter the year as four digits, like 1978.');
      return;
    }

    setBusy(true);
    setError('');
    const input = {
      title: title.trim(),
      artistName: artistName.trim(),
      releaseYear: year ? Number(year) : null,
      format,
      status,
      pressing: pressing.trim() || null,
      notes: notes.trim() || null,
      coverImageUrl: cover.trim() || null,
      rating: existing ? (rating ?? 0) : rating,
    };
    // Changing the name means it is no longer the album that was picked
    const sameAlbum = album && album.title === input.title && album.artistName === input.artistName;

    try {
      const saved = existing
        ? await cabinet.update(existing.id, input)
        : await cabinet.create({
            ...input,
            catalogAlbumId: sameAlbum ? album.catalogAlbumId : null,
            discogsMasterId: sameAlbum ? album.discogsMasterId : null,
          });
      put(saved);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (existing) router.back();
      // Show the new record, so it is clear that it was added
      else router.replace({ pathname: '/record/[id]', params: { id: String(saved.id) } });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const formats = FORMATS.includes(format) ? FORMATS : [format, ...FORMATS];

  return (
    <KeyboardView style={{ paddingTop: insets.top }}>
      <View style={styles.bar}>
        <IconButton icon="close" label="Close without saving" onPress={() => router.back()} />
        <Txt variant="strong">{existing ? 'Edit record' : 'New record'}</Txt>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: gutter, gap: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Cover uri={cover || null} size={84} />
          <View style={{ flex: 1 }}>
            <Txt variant="title" numberOfLines={2}>
              {title || 'Untitled'}
            </Txt>
            <Txt color={colors.textSecondary} numberOfLines={1}>
              {artistName || 'Unknown artist'}
            </Txt>
          </View>
        </View>

        <Choice label="Shelf">
          <Chip label="I own it" selected={status === 'Owned'} onPress={() => setStatus('Owned')} />
          <Chip label="I want it" selected={status === 'Wantlist'} onPress={() => setStatus('Wantlist')} />
          <Chip label="I'm interested" selected={status === 'Interested'} onPress={() => setStatus('Interested')} />
        </Choice>
        <Choice label="Rating">
          <Stars value={rating} onChange={setRating} />
        </Choice>
        <Choice label="Format">
          {formats.map((f) => (
            <Chip key={f} label={f} selected={format === f} onPress={() => setFormat(f)} />
          ))}
        </Choice>

        <Field label="Title" value={title} onChangeText={setTitle} maxLength={250} />
        <Field label="Artist" value={artistName} onChangeText={setArtistName} maxLength={200} />
        {/* The year belongs to the shared album, so it is only set when adding */}
        {!existing && (
          <Field
            label="Year"
            value={year}
            onChangeText={setYear}
            keyboardType="number-pad"
            maxLength={4}
            placeholder="1978"
          />
        )}
        <Field
          label="Pressing"
          value={pressing}
          onChangeText={setPressing}
          maxLength={150}
          placeholder="UK first press, 180g black"
        />
        <Field
          label="Liner notes"
          value={notes}
          onChangeText={setNotes}
          maxLength={1000}
          multiline
          placeholder="Matrix runout, sleeve grading..."
          style={{ minHeight: 92, textAlignVertical: 'top' }}
        />
        <Field
          label="Cover image link"
          value={cover}
          onChangeText={setCover}
          maxLength={500}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          placeholder="https://"
        />
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: bottom + 12 }]}>
        {!!error && <ErrorNote message={error} />}
        <Button label={existing ? 'Save changes' : 'Add to cabinet'} busy={busy} onPress={save} />
      </View>
    </KeyboardView>
  );
}

function Choice({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Txt variant="mono" color={colors.textSecondary}>
        {label}
      </Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6 },
  footer: { gap: 12, paddingHorizontal: gutter, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
});
