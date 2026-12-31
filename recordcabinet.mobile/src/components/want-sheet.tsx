import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import type { CatalogResult } from '@/lib/api';
import { colors, gutter } from '@/lib/theme';
import { Cover } from './covers';
import { KeyboardView, useBottomInset } from './keyboard-view';
import { Stars } from './stars';
import { Button, ErrorNote, Field, Txt } from './ui';

/** Asks for a rating and a description on the way to the want list. */
export function WantSheet({
  album,
  onSave,
  onClose,
}: {
  album: CatalogResult;
  /** Saves it, or throws with a message to show. */
  onSave: (rating: number | null, notes: string | null) => Promise<void>;
  onClose: () => void;
}) {
  const bottom = useBottomInset();
  const [rating, setRating] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setBusy(true);
    setError('');
    try {
      await onSave(rating, notes.trim() || null);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const close = () => {
    if (!busy) onClose();
  };

  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent animationType="slide" onRequestClose={close}>
      <KeyboardView style={{ backgroundColor: 'transparent', justifyContent: 'flex-end' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close without adding" style={{ flex: 1 }} onPress={close} />
        <View style={[styles.sheet, { paddingBottom: bottom + 14 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Cover uri={album.defaultCoverUrl} size={56} radius={6} />
            <View style={{ flex: 1 }}>
              <Txt variant="mono" color={colors.accentBright}>
                Add to want list
              </Txt>
              <Txt variant="strong" numberOfLines={1}>
                {album.title}
              </Txt>
              <Txt variant="small" color={colors.textSecondary} numberOfLines={1}>
                {album.artistName}
              </Txt>
            </View>
          </View>
          <Stars value={rating} onChange={setRating} />
          <Field
            label="Description"
            value={notes}
            onChangeText={setNotes}
            maxLength={1000}
            multiline
            placeholder="Why you want it, which pressing..."
            style={{ minHeight: 76, textAlignVertical: 'top' }}
          />
          {!!error && <ErrorNote message={error} />}
          <Button label="Add to want list" icon="heart" busy={busy} onPress={save} />
        </View>
      </KeyboardView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    gap: 14,
    paddingHorizontal: gutter,
    paddingTop: 18,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
