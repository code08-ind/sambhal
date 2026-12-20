// The link, once it is made (Designs/Share link - Ready). It can't be shown again later.
import { formatDate, localToday } from '@sambhal/shared';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, Pressable, Share, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { BottomSheet, Button, Text, toast, useUi } from '@/ui';
import { Check, Copy, Ellipsis, type LucideIcon, MessageCircle } from '@/ui/icons';
import { linkUrl, type MadeLink, stopLink } from './server';

function Way({
  icon: Icon,
  label,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="min-h-20 flex-1 items-center gap-2 active:opacity-80"
    >
      <View className="h-14 w-14 items-center justify-center rounded-pill bg-surface-2">
        <Icon size={24} color={palette.ink900} strokeWidth={1.75} />
      </View>
      <Text variant="caption" className="text-center">
        {label}
      </Text>
    </Pressable>
  );
}

export function ReadySheet({
  link,
  name,
  onClose,
}: {
  link: MadeLink;
  name: string;
  onClose: () => void;
}) {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = linkUrl(link.token, language);
  const message = `${t('shareLink.message', { name })}\n${url}`;

  const copy = async () => {
    await Clipboard.setStringAsync(url);
    setCopied(true);
  };
  const share = async () => {
    try {
      await Share.share({ message });
    } catch {
      await copy(); // nothing to share with (the web preview)
    }
  };
  const stop = async () => {
    setBusy(true);
    setError(null);
    const res = await stopLink(link.id);
    setBusy(false);
    if (!res.ok) return setError(t(`shareLink.error.${res.reason}`));
    onClose();
    toast({ message: t('shareLink.stopped') });
  };

  return (
    <BottomSheet visible onClose={onClose} title={t('shareLink.readyTitle')}>
      <View className="gap-5">
        <View className="flex-row items-center gap-4">
          <View className="h-12 w-12 items-center justify-center rounded-pill bg-covered-50">
            <Check size={24} color={palette.covered600} />
          </View>
          <Text variant="body" tone="ink-600" className="flex-1">
            {t('shareLink.readyBody', {
              date: formatDate(localToday(new Date(link.expires_at)), language),
            })}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('shareLink.copy')}: ${url}`}
          onPress={() => void copy()}
          className="min-h-14 flex-row items-center gap-3 rounded-md bg-surface-2 px-4 py-3"
        >
          <Text variant="body" weight="600" className="flex-1">
            {url.replace(/^https?:\/\//, '')}
          </Text>
          {copied ? (
            <Check size={20} color={palette.covered600} />
          ) : (
            <Copy size={20} color={palette.ink600} />
          )}
        </Pressable>
        <View className="flex-row gap-2">
          <Way
            icon={MessageCircle}
            label="WhatsApp"
            onPress={() =>
              void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`).catch(() =>
                setError(t('claim.cantOpen')),
              )
            }
          />
          <Way
            icon={copied ? Check : Copy}
            label={t(copied ? 'shareLink.copied' : 'shareLink.copy')}
            onPress={() => void copy()}
          />
          <Way icon={Ellipsis} label={t('shareLink.more')} onPress={() => void share()} />
        </View>
        {error ? (
          <Text variant="body" tone="expired-700" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <View className="gap-2">
          <Button label={t('shareLink.share')} block onPress={() => void share()} />
          <Button
            label={t('shareLink.stopSharing')}
            variant="destructive"
            block
            loading={busy}
            onPress={() => void stop()}
          />
        </View>
      </View>
    </BottomSheet>
  );
}
