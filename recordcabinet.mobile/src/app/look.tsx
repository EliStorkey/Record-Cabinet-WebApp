import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ColorSheet } from '@/components/color-sheet';
import { useBottomInset } from '@/components/keyboard-view';
import { Button, Chip, EmptyState, ErrorNote, IconButton, Txt } from '@/components/ui';
import { Vinyl } from '@/components/vinyl';
import { cabinet, type VinylLook } from '@/lib/api';
import { useCabinet } from '@/lib/cabinet';
import { PATTERNS, PLAIN, SHAPES, SWATCHES } from '@/lib/looks';
import { colors, gutter } from '@/lib/theme';

/** Changes how the record in `id` is drawn. */
export default function Look() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { records, put } = useCabinet();
  const insets = useSafeAreaInsets();
  const bottom = useBottomInset();
  const { width } = useWindowDimensions();

  const record = records.find((r) => r.id === Number(id));
  // Null is plain black
  const [look, setLook] = useState<VinylLook | null>(record?.look ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const shown = look ?? PLAIN;
  const pattern = PATTERNS.find((p) => p.id === shown.pattern)!;
  const change = (part: Partial<VinylLook>) => setLook({ ...shown, ...part });

  async function save() {
    setBusy(true);
    setError('');
    try {
      put(await cabinet.setLook(record!.id, look));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.back();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <View style={styles.bar}>
        <IconButton icon="close" label="Close without saving" onPress={() => router.back()} />
        <Txt variant="strong">Customise record</Txt>
        <IconButton icon="refresh" label="Back to plain black" onPress={() => setLook(null)} />
      </View>

      {record ? (
        <>
          <View style={styles.preview}>
            <Vinyl size={Math.min(width * 0.6, 260)} cover={record.coverImageUrl} look={look} seed={record.id} />
          </View>
          <ScrollView contentContainerStyle={{ paddingVertical: gutter, gap: 22 }}>
            <View style={{ gap: 10 }}>
              <Heading>Style</Heading>
              <View style={styles.chips}>
                {PATTERNS.map((p) => (
                  <Chip
                    key={p.id}
                    label={p.label}
                    selected={shown.pattern === p.id}
                    onPress={() => change({ pattern: p.id })}
                  />
                ))}
              </View>
            </View>
            <View style={{ gap: 10 }}>
              <Heading>Shape</Heading>
              <View style={styles.chips}>
                {SHAPES.map((s) => (
                  <Chip
                    key={s.id}
                    label={s.label}
                    selected={shown.shape === s.id}
                    onPress={() => change({ shape: s.id })}
                  />
                ))}
              </View>
            </View>
            <Swatches label={`${pattern.color} colour`} value={shown.color} onChange={(color) => change({ color })} />
            {pattern.accent && (
              <Swatches
                label={`${pattern.accent} colour`}
                value={shown.accent}
                onChange={(accent) => change({ accent })}
              />
            )}
            <Swatches
              label="Centre label"
              value={shown.labelColor}
              onChange={(labelColor) => change({ labelColor })}
              onCover={() => change({ labelColor: null })}
            />
          </ScrollView>
          <View style={[styles.footer, { paddingBottom: bottom + 12 }]}>
            {!!error && <ErrorNote message={error} />}
            <Button label="Save look" busy={busy} onPress={save} />
          </View>
        </>
      ) : (
        <EmptyState icon="disc-outline" title="Record not found" body="It may have been removed from your cabinet." />
      )}
    </View>
  );
}

function Heading({ children }: { children: string }) {
  return (
    <Txt variant="mono" color={colors.textSecondary} style={{ paddingHorizontal: gutter }}>
      {children}
    </Txt>
  );
}

function Swatches({
  label,
  value,
  onChange,
  onCover,
}: {
  label: string;
  value: string | null;
  onChange: (hex: string) => void;
  /** Adds a choice to show the cover art, which is selected when the value is null. */
  onCover?: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const current = value?.toLowerCase();
  const custom = !!current && !SWATCHES.some((s) => s.hex === current);
  return (
    <View style={{ gap: 10 }}>
      <Heading>{label}</Heading>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.swatches}>
        {onCover && <Chip label="Cover art" selected={value === null} onPress={onCover} />}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: any colour`}
          accessibilityState={{ selected: custom }}
          hitSlop={{ top: 4, bottom: 4 }}
          onPress={() => setPicking(true)}
          style={[styles.ring, custom && { borderColor: colors.text }]}
        >
          <LinearGradient colors={['#ff4d4d', '#ffd84d', '#4dd97a', '#4da6ff', '#c04dff']} style={styles.any}>
            {custom && <View style={[styles.custom, { backgroundColor: current }]} />}
          </LinearGradient>
        </Pressable>
        {SWATCHES.map(({ name, hex }) => {
          const selected = current === hex;
          return (
            <Pressable
              key={hex}
              accessibilityRole="button"
              accessibilityLabel={`${label}: ${name}`}
              accessibilityState={{ selected }}
              hitSlop={{ top: 4, bottom: 4 }}
              onPress={() => onChange(hex)}
              style={[styles.ring, selected && { borderColor: colors.text }]}
            >
              <View style={[styles.swatch, { backgroundColor: hex }]} />
            </Pressable>
          );
        })}
      </ScrollView>
      {picking && (
        <ColorSheet title={label} value={current ?? PLAIN.accent} onChange={onChange} onClose={() => setPicking(false)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6 },
  preview: { alignItems: 'center', paddingVertical: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: gutter },
  swatches: { alignItems: 'center', gap: 6, paddingHorizontal: gutter },
  ring: { width: 42, height: 42, borderRadius: 21, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: colors.borderStrong },
  any: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  custom: { width: 20, height: 20, borderRadius: 10 },
  footer: { gap: 12, paddingHorizontal: gutter, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
});
