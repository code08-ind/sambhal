// Add Sheet (Designs/Add Sheet; Design Doc 6.4): Scan bill, Upload, Type it in, Voice (on phones that
// understand speech; Plus once there are paid plans). Forwarding by email (FR-CAP-6) is set up in Settings. Connect WhatsApp (FR-CAP-10) shows in the
// same sheet, because iOS can't open one sheet while another closes.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { ConnectWhatsApp } from '@/features/forwarding/ConnectWhatsApp';
import { ForwardCard } from '@/features/forwarding/ForwardCard';
import { loadForwardingStatus } from '@/features/forwarding/model';
import { voiceAvailable } from '@/features/voice/native';
import { useTheme } from '@/theme/ThemeProvider';
import { BottomSheet, Text, useUi } from '@/ui';
import { Camera, FileUp, type LucideIcon, Mic, Pencil } from '@/ui/icons';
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
  const { open, attachTo, busy, error, close: closeSheet } = useAddSheet();
  const [connecting, setConnecting] = useState(false);
  const close = () => {
    setConnecting(false);
    closeSheet();
  };
  useEffect(() => {
    if (open && !attachTo) void loadForwardingStatus().catch(() => false);
  }, [open, attachTo]);

  if (connecting) {
    return (
      <BottomSheet visible={open} onClose={close} title={t('forwarding.connectHeading')}>
        <ConnectWhatsApp onDone={close} />
      </BottomSheet>
    );
  }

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
        {!attachTo && open && voiceAvailable() ? (
          <Tile
            icon={Mic}
            title={t('voice.tile')}
            hint={t('voice.tileHint')}
            disabled={busy}
            onPress={() => {
              close();
              router.push('/capture/voice');
            }}
          />
        ) : null}
      </View>
      {!attachTo ? (
        <ForwardCard
          onConnect={() => setConnecting(true)}
          onSetUpEmail={() => {
            close();
            router.push('/settings/forwarding');
          }}
        />
      ) : null}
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
