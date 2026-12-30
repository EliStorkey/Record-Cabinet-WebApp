import { Ionicons } from '@expo/vector-icons';
import { useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';

import { colors, fonts } from '@/lib/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

const textStyles = StyleSheet.create({
  hero: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34, letterSpacing: -0.8 },
  title: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 26, letterSpacing: -0.3 },
  strong: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20 },
  body: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 20 },
  small: { fontFamily: fonts.sans, fontSize: 12.5, lineHeight: 17 },
  mono: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 15, letterSpacing: 0.9, textTransform: 'uppercase' },
});

export function Txt({
  variant = 'body',
  color = colors.text,
  style,
  ...props
}: TextProps & { variant?: keyof typeof textStyles; color?: string }) {
  return <Text {...props} style={[textStyles[variant], { color }, style]} />;
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  icon,
  busy = false,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'outline' | 'danger';
  icon?: IconName;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const color = kind === 'primary' ? colors.canvas : kind === 'danger' ? colors.danger : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        kind === 'primary' && styles.buttonPrimary,
        kind === 'outline' && { borderColor: colors.borderStrong },
        (pressed || busy) && styles.pressed,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={color} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={18} color={color} />}
          <Txt variant="strong" color={color}>
            {label}
          </Txt>
        </>
      )}
    </Pressable>
  );
}

export function SmallButton({
  label,
  onPress,
  outline = false,
  busy = false,
}: {
  label: string;
  onPress: () => void;
  outline?: boolean;
  busy?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      hitSlop={{ top: 6, bottom: 6 }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.smallButton,
        outline && { backgroundColor: colors.elevated },
        (pressed || busy) && styles.pressed,
      ]}
    >
      <Txt variant="strong" color="#fff" style={{ fontSize: 13 }}>
        {label}
      </Txt>
    </Pressable>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  color = colors.text,
  badge = 0,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
  /** Shown in the corner when above zero. */
  badge?: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={24} color={color} />
      {badge > 0 && (
        <View style={styles.badge}>
          <Txt variant="strong" color="#fff" style={{ fontSize: 11, lineHeight: 15 }}>
            {badge}
          </Txt>
        </View>
      )}
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      hitSlop={{ top: 6, bottom: 6 }}
      onPress={onPress}
      style={[styles.chip, selected && { backgroundColor: colors.accent }]}
    >
      <Txt variant="small" color={selected ? '#fff' : colors.text}>
        {label}
      </Txt>
    </Pressable>
  );
}

export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 7 }}>
      <Txt variant="mono" color={colors.textSecondary}>
        {label}
      </Txt>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textSecondary}
        selectionColor={colors.accentBright}
        {...props}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.input, focused && { borderColor: colors.accentBright }, style]}
      />
    </View>
  );
}

export function SearchBox(props: TextInputProps & { onClear: () => void }) {
  const { onClear, ...input } = props;
  return (
    <View style={styles.search}>
      <Ionicons name="search" size={19} color={colors.textSecondary} />
      <TextInput
        accessibilityLabel={input.placeholder}
        placeholderTextColor={colors.textSecondary}
        selectionColor={colors.accentBright}
        autoCorrect={false}
        returnKeyType="search"
        {...input}
        style={styles.searchInput}
      />
      {!!input.value && (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={12} onPress={onClear}>
          <Ionicons name="close-circle" size={19} color={colors.textSecondary} />
        </Pressable>
      )}
    </View>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View accessibilityRole="alert" style={styles.error}>
      <Txt color="#fca5a5" style={{ flex: 1 }}>
        {message}
      </Txt>
      {onRetry && (
        <Pressable accessibilityRole="button" hitSlop={12} onPress={onRetry}>
          <Txt variant="strong">Retry</Txt>
        </Pressable>
      )}
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  children,
}: {
  icon: IconName;
  title: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={42} color={colors.textSecondary} />
      <Txt variant="title" style={{ textAlign: 'center' }}>
        {title}
      </Txt>
      <Txt color={colors.textSecondary} style={{ textAlign: 'center' }}>
        {body}
      </Txt>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    paddingHorizontal: 22,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  buttonPrimary: { backgroundColor: colors.text },
  pressed: { opacity: 0.6 },
  smallButton: {
    minWidth: 76,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 3,
    right: 1,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  chip: {
    height: 34,
    paddingHorizontal: 15,
    borderRadius: 17,
    justifyContent: 'center',
    backgroundColor: colors.elevated,
  },
  input: {
    minHeight: 50,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.elevated,
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: 16,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 46,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: colors.elevated,
  },
  searchInput: { flex: 1, minWidth: 0, height: '100%', padding: 0, color: colors.text, fontFamily: fonts.sans, fontSize: 15 },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 10,
    backgroundColor: 'rgba(224, 82, 82, 0.14)',
  },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 56, paddingHorizontal: 28 },
});
