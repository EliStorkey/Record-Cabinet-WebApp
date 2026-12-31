import { useEffect, useState, type PropsWithChildren } from 'react';
import { Keyboard, Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * The space to leave for the phone's navigation bar. On Android the safe area can also grow by the
 * keyboard's height, which KeyboardView already makes room for, so this keeps the smallest seen.
 */
export function useBottomInset() {
  const { bottom } = useSafeAreaInsets();
  const [resting, setResting] = useState(bottom);
  if (bottom < resting) setResting(bottom);
  return Math.min(bottom, resting);
}

/**
 * Keeps its content above the keyboard. Android sometimes shrinks the window for the keyboard and
 * sometimes doesn't, and React Native's KeyboardAvoidingView can then make room twice. This adds
 * only the space the window hasn't already given up.
 */
export function KeyboardView({ style, children }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const [fullHeight, setFullHeight] = useState(0);
  const [height, setHeight] = useState(0);
  const [keyboard, setKeyboard] = useState(0);

  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) =>
      setKeyboard(e.endCoordinates.height),
    );
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const alreadyShrunk = fullHeight - height;

  return (
    <View
      onLayout={(e) => {
        const next = e.nativeEvent.layout.height;
        setHeight(next);
        setFullHeight((current) => Math.max(current, next));
      }}
      style={[{ flex: 1 }, style, { paddingBottom: Math.max(0, keyboard - alreadyShrunk) }]}
    >
      {children}
    </View>
  );
}
