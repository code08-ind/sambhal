// Add Sheet (Designs/Add Sheet; Design Doc 6.4): Scan bill, Upload, Type it in. Voice (Plus, v1)
// and Forward bills by email and WhatsApp (beta, FR-CAP-6 and FR-CAP-10) come later.
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { BottomSheet, Text, useUi } from '@/ui';
import { Camera, FileUp, type LucideIcon, Pencil } from '@/ui/icons';
import { runCapture, useAddSheet } from './actions';

function Tile({
  icon: Icon,
  title,
  hint,
  onPress,
  disabled,
}: {
  icon: LucideIcon;
  title: string;
  hint: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${hint}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="min-h-36 flex-1 basis-[45%] gap-3 rounded-lg bg-surface-2 p-5 active:opacity-80"
    >
      <View className="h-12 w-12 items-center justify-center rounded-pill bg-surface">
        <Icon size={24} color={palette.ink900} strokeWidth={1.75} />
      </View>
      <View className="gap-1">
        <Text variant="headline">{title}</Text>
        <Text variant="body" tone="ink-600">
          {hint}
        </Text>
      </View>
    </Pressable>
  );
}

export function AddSheet() {
  const { t } = useUi();
  const { open, attachTo, busy, error, close } = useAddSheet();

  return (
    <BottomSheet
      visible={open}
      onClose={close}
      title={attachTo ? t('capture.attachTitle') : t('capture.addTitle')}
    >
      <View className="flex-row flex-wrap gap-3 pt-2">
        <Tile
          icon={Camera}
          title={t('capture.scan')}
          hint={t('capture.scanHint')}
          disabled={busy}
          onPress={() => void runCapture('scan', t)}
        />
        <Tile
          icon={FileUp}
          title={t('capture.upload')}
          hint={t('capture.uploadHint')}
          disabled={busy}
          onPress={() => void runCapture('upload', t)}
        />
        {!attachTo ? (
          <Tile
            icon={Pencil}
            title={t('capture.type')}
            hint={t('capture.typeHint')}
            disabled={busy}
            onPress={() => {
              close();
              router.push('/items/new');
            }}
          />
        ) : null}
      </View>
      {busy ? (
        <View className="mt-5 flex-row items-center gap-3" accessibilityLiveRegion="polite">
          <ActivityIndicator />
          <Text variant="body">{t('capture.reading')}</Text>
        </View>
      ) : null}
      {error ? (
        <Text variant="body" tone="expired-700" accessibilityRole="alert" className="mt-5">
          {error}
        </Text>
      ) : null}
    </BottomSheet>
  );
}
