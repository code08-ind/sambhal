// Reads the QR code of an invite with the camera
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { Text, useUi } from '@/ui';
import { readInviteCode } from './server';

export const canScan = true;

export function Scanner({ onCode }: { onCode: (code: string) => void }) {
  const { t } = useUi();
  const [permission, request] = useCameraPermissions();
  const found = useRef(false); // the camera reports the same code many times a second
  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void request();
  }, [permission, request]);

  if (!permission) return null;
  if (!permission.granted) {
    return (
      <Text variant="body" tone="ink-600">
        {t('family.cameraOff')}
      </Text>
    );
  }
  return (
    <View className="gap-2">
      <View className="h-64 overflow-hidden rounded-lg bg-surface-2">
        <CameraView
          style={{ flex: 1 }}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => {
            const code = readInviteCode(data);
            if (!code || found.current) return;
            found.current = true;
            onCode(code);
          }}
        />
      </View>
      <Text variant="body" tone="ink-600" className="text-center">
        {t('family.scanning')}
      </Text>
    </View>
  );
}
