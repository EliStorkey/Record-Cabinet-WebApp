import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, EmptyState, IconButton, Txt } from '@/components/ui';

/** Reads the barcode on a sleeve and hands it to the Add screen, which looks it up. */
export default function Scan() {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  // The camera keeps reporting the barcode until this screen has closed
  const done = useRef(false);

  function found(barcode: string) {
    if (done.current || !/^\d{8,14}$/.test(barcode)) return;
    done.current = true;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    router.dismissTo({ pathname: '/add', params: { barcode, at: String(Date.now()) } });
  }

  return (
    <View style={{ flex: 1 }}>
      {permission?.granted && (
        <CameraView
          style={StyleSheet.absoluteFill}
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: ['ean13', 'upc_a', 'ean8'] }}
          onBarcodeScanned={({ data }) => found(data)}
        />
      )}
      <View style={[styles.bar, { paddingTop: insets.top }]}>
        <IconButton icon="close" label="Close the scanner" onPress={() => router.back()} />
        <Txt variant="strong">Scan barcode</Txt>
        {permission?.granted ? (
          <IconButton
            icon={torch ? 'flash' : 'flash-off'}
            label={torch ? 'Turn the light off' : 'Turn the light on'}
            onPress={() => setTorch(!torch)}
          />
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>

      {permission?.granted && (
        <View pointerEvents="none" style={styles.aim}>
          <View style={styles.frame} />
          <Txt variant="strong" style={styles.hint}>
            Point at the barcode on the back of the sleeve
          </Txt>
        </View>
      )}
      {permission && !permission.granted && (
        <EmptyState
          icon="camera-outline"
          title="Camera access needed"
          body="Record Cabinet uses the camera only to read barcodes. Nothing is saved."
        >
          <Button
            label={permission.canAskAgain ? 'Allow camera' : 'Open settings'}
            onPress={() => (permission.canAskAgain ? requestPermission() : Linking.openSettings())}
            style={{ marginTop: 10 }}
          />
        </EmptyState>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingBottom: 6,
    backgroundColor: 'rgba(11, 12, 14, 0.7)',
  },
  aim: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 },
  frame: { width: '78%', height: 150, borderRadius: 14, borderWidth: 3, borderColor: '#fff' },
  hint: { textAlign: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, overflow: 'hidden', backgroundColor: 'rgba(11, 12, 14, 0.7)' },
});
