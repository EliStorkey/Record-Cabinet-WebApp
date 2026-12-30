import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { hexToHsv, hsvToHex, type Hsv } from '@/lib/color';
import { colors, gutter } from '@/lib/theme';
import { KeyboardView } from './keyboard-view';
import { Button, Field, Txt } from './ui';

const RAINBOW = ['#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff', '#ff0000'] as const;
const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** Picks any colour. Changes show straight away, so the sheet leaves the top of the screen visible. */
export function ColorSheet({
  title,
  value,
  onChange,
  onClose,
}: {
  title: string;
  value: string;
  onChange: (hex: string) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  // Kept as hue, saturation and value, because greys and black would lose the hue as a hex code
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value));
  const [code, setCode] = useState(value);

  function pick(part: Partial<Hsv>) {
    const next = { ...hsv, ...part };
    setHsv(next);
    setCode(hsvToHex(next));
    onChange(hsvToHex(next));
  }

  function type(text: string) {
    const digits = text.replace(/[^0-9a-f]/gi, '').slice(0, 6).toLowerCase();
    setCode(`#${digits}`);
    if (digits.length !== 6) return;
    setHsv(hexToHsv(`#${digits}`));
    onChange(`#${digits}`);
  }

  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent animationType="slide" onRequestClose={onClose}>
      <KeyboardView style={{ backgroundColor: 'transparent', justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Close the colour picker" style={{ flex: 1 }} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]}>
          <Txt variant="strong">{title}</Txt>

          <Drag label="Shade" style={styles.shade} onMove={(x, y) => pick({ s: x, v: 1 - y })}>
            <View style={[StyleSheet.absoluteFill, { backgroundColor: hsvToHex({ h: hsv.h, s: 1, v: 1 }) }]} />
            <LinearGradient
              colors={['#ffffff', 'rgba(255, 255, 255, 0)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
            <LinearGradient colors={['rgba(0, 0, 0, 0)', '#000000']} style={StyleSheet.absoluteFill} />
            <Thumb x={hsv.s} y={1 - hsv.v} color={hsvToHex(hsv)} />
          </Drag>
          <Drag label="Hue" style={styles.hue} onMove={(x) => pick({ h: x * 359.9 })}>
            <LinearGradient
              colors={RAINBOW}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
            <Thumb x={hsv.h / 359.9} y={0.5} color={hsvToHex({ h: hsv.h, s: 1, v: 1 })} />
          </Drag>

          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Field
                label="Colour code"
                value={code}
                onChangeText={type}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={7}
              />
            </View>
            <Button label="Done" onPress={onClose} />
          </View>
        </View>
      </KeyboardView>
    </Modal>
  );
}

/** An area that reports where it is touched, from 0 to 1 each way. */
function Drag({
  label,
  style,
  onMove,
  children,
}: {
  label: string;
  style: object;
  onMove: (x: number, y: number) => void;
  children: React.ReactNode;
}) {
  const [box, setBox] = useState({ width: 1, height: 1 });
  const move = ({ nativeEvent }: GestureResponderEvent) =>
    onMove(clamp(nativeEvent.locationX / box.width), clamp(nativeEvent.locationY / box.height));

  return (
    <View
      accessible
      accessibilityLabel={label}
      onLayout={({ nativeEvent }) => setBox(nativeEvent.layout)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={move}
      onResponderMove={move}
      style={style}
    >
      {/* The touch position is measured from whatever is touched, so only the area itself may be */}
      <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>{children}</View>
    </View>
  );
}

function Thumb({ x, y, color }: { x: number; y: number; color: string }) {
  return <View style={[styles.thumb, { left: `${x * 100}%`, top: `${y * 100}%`, backgroundColor: color }]} />;
}

const styles = StyleSheet.create({
  sheet: {
    gap: 16,
    paddingHorizontal: gutter,
    paddingTop: 18,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  // Clear of the screen's edges, where a sideways drag would mean "go back"
  shade: { height: 170, marginHorizontal: 24, borderRadius: 12 },
  hue: { height: 30, marginHorizontal: 24, borderRadius: 15 },
  thumb: {
    position: 'absolute',
    width: 28,
    height: 28,
    marginLeft: -14,
    marginTop: -14,
    borderRadius: 14,
    borderWidth: 3,
    borderColor: '#fff',
    boxShadow: '0 1px 5px rgba(0, 0, 0, 0.5)',
  },
});
