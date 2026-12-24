// Join with an invite (Designs/Family - No vault): scan the QR code, or type or paste the code
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { BottomSheet, Button, Text, TextField, useUi } from '@/ui';
import { QrCode as QrIcon } from '@/ui/icons';
import { canScan, Scanner } from './Scanner';
import { readInviteCode } from './server';

/** `replace`: after a wrong code, in place of the screen that said so */
export function JoinSheet({
  onClose,
  replace = false,
}: {
  onClose: () => void;
  replace?: boolean;
}) {
  const { t } = useUi();
  const { palette } = useTheme();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [scan, setScan] = useState(false);
  const open = (code: string) => {
    onClose();
    router[replace ? 'replace' : 'push']({ pathname: '/j/[code]', params: { code } });
  };
  const submit = () => {
    const code = readInviteCode(text);
    if (code) open(code);
    else setError(t('family.codeError'));
  };
  return (
    <BottomSheet
      visible
      onClose={onClose}
      title={t('family.join')}
      footer={<Button label={t('family.continue')} block onPress={submit} />}
    >
      <View className="gap-4">
        {scan ? (
          <Scanner onCode={open} />
        ) : (
          <Text variant="body" tone="ink-600">
            {t('family.joinHint')}
          </Text>
        )}
        {canScan && !scan ? (
          <Button
            label={t('family.scanQr')}
            variant="tonal"
            block
            icon={<QrIcon size={20} color={palette.brand700} />}
            onPress={() => setScan(true)}
          />
        ) : null}
        <TextField
          label={t('family.code')}
          value={text}
          onChangeText={setText}
          placeholder={t('family.codePlaceholder')}
          autoCapitalize="characters"
          autoCorrect={false}
          error={error}
          onSubmitEditing={submit}
        />
      </View>
    </BottomSheet>
  );
}
