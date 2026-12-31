import { StyleSheet, View } from 'react-native';

import type { Listen } from '@/lib/api';
import { colors } from '@/lib/theme';
import { Cover } from './covers';
import { Stars } from './stars';
import { IconButton, Txt } from './ui';

/** Takes a date like "2026-12-31". */
export const formatDay = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

export function ListenRow({ listen, onRemove }: { listen: Listen; onRemove?: () => void }) {
  return (
    <View style={styles.row}>
      <Cover uri={listen.coverImageUrl} size={58} radius={4} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Txt variant="strong" numberOfLines={1}>
          {listen.title}
        </Txt>
        <Txt variant="small" color={colors.textSecondary} numberOfLines={1}>
          {listen.artistName}
        </Txt>
        <Txt variant="small" color={colors.textSecondary}>
          {formatDay(listen.listenedOn)}
          {!listen.heardBefore && <Txt variant="small" color={colors.gold}>{'  ·  New to you'}</Txt>}
        </Txt>
        {listen.rating && <Stars value={listen.rating} size={14} />}
        {listen.notes && <Txt style={{ marginTop: 3 }}>{listen.notes}</Txt>}
      </View>
      {onRemove && (
        <IconButton
          icon="trash-outline"
          label={`Remove ${listen.title} from your log`}
          color={colors.textSecondary}
          onPress={onRemove}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
});
