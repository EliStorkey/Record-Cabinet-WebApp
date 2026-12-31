import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { CabinetRecord } from '@/lib/api';
import { colors } from '@/lib/theme';
import { Stars } from './stars';
import { Txt } from './ui';

/** Album art, or a blank vinyl sleeve when there is none. */
export function Cover({
  uri,
  size,
  radius = 6,
  style,
}: {
  uri: string | null;
  size: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  return (
    <View
      style={[
        { width: size, height: size, borderRadius: radius, overflow: 'hidden', backgroundColor: colors.elevated },
        styles.center,
        style,
      ]}
    >
      {uri && uri !== failedUri ? (
        <Image
          source={uri}
          recyclingKey={uri}
          contentFit="cover"
          transition={150}
          onError={() => setFailedUri(uri)}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <Ionicons name="disc-outline" size={size * 0.45} color={colors.textSecondary} />
      )}
    </View>
  );
}

export const openRecord = (id: number) =>
  router.push({ pathname: '/record/[id]', params: { id: String(id) } });

type Album = Pick<CabinetRecord, 'id' | 'title' | 'artistName' | 'coverImageUrl'> & { rating?: number | null };

const describe = (record: Album) => `${record.title} by ${record.artistName}`;

export function CoverTile({
  record,
  size,
  bare = false,
  onPress = () => openRecord(record.id),
}: {
  record: Album;
  size: number;
  bare?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={describe(record)}
      onPress={onPress}
      style={({ pressed }) => [{ width: size }, pressed && styles.pressed]}
    >
      <Cover uri={record.coverImageUrl} size={size} radius={bare ? 0 : 6} />
      {!bare && (
        <>
          <Txt variant="strong" numberOfLines={1} style={{ marginTop: 8, fontSize: 14 }}>
            {record.title}
          </Txt>
          <Txt variant="small" color={colors.textSecondary} numberOfLines={1}>
            {record.artistName}
          </Txt>
          {!!record.rating && (
            <View style={{ marginTop: 4 }}>
              <Stars value={record.rating} size={13} />
            </View>
          )}
        </>
      )}
    </Pressable>
  );
}

export function RecordRow({ record }: { record: CabinetRecord }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={describe(record)}
      onPress={() => openRecord(record.id)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Cover uri={record.coverImageUrl} size={58} radius={4} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt variant="strong" numberOfLines={1}>
          {record.title}
        </Txt>
        <Txt variant="small" color={colors.textSecondary} numberOfLines={1}>
          {record.format} · {record.artistName}
        </Txt>
        {!!record.rating && <Stars value={record.rating} size={13} />}
      </View>
      {record.status === 'Interested' && (
        <Ionicons name="headset" size={17} color={colors.textSecondary} accessibilityLabel="On your interested list" />
      )}
      {record.status === 'Wantlist' && (
        <Ionicons name="heart" size={17} color={colors.accentBright} accessibilityLabel="On your want list" />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.65 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
});
