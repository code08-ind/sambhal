// Settings - Bill forwarding (prompt 5 in Designs/README.md): the email address, the linked
// WhatsApp, Unlink, and this month's use.
import { goBack } from '@/lib/nav';
import { formatDate, localDay } from '@sambhal/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { BottomSheet, Button, Card, IconButton, Text, toast, useUi } from '@/ui';
import { ArrowLeft, MessageCircle } from '@/ui/icons';
import { ConnectWhatsApp } from './ConnectWhatsApp';
import { EmailCard } from './EmailCard';
import { loadForwardingStatus, maskPhone, unlinkWhatsApp, useForwarding } from './model';

export function ForwardingSettingsScreen() {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const status = useForwarding((s) => s.status);
  const [connecting, setConnecting] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  useEffect(() => {
    void loadForwardingStatus().catch(() => false);
  }, []);

  async function unlink() {
    setUnlinking(true);
    const ok = await unlinkWhatsApp().catch(() => false);
    setUnlinking(false);
    toast({ message: ok ? t('forwarding.unlinked') : t('privacy.offline'), problem: !ok });
  }

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-10">
        <View className="flex-row items-center gap-4 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="title" className="flex-1">
            {t('forwarding.settingsTitle')}
          </Text>
        </View>
        {status?.email?.available ? <EmailCard address={status.email.address} /> : null}
        {status?.available ? (
          <Card className="gap-4">
            <View className="flex-row items-center gap-4">
              <View className="h-11 w-11 items-center justify-center rounded-pill bg-surface-2">
                <MessageCircle size={22} color={palette.ink900} strokeWidth={1.75} />
              </View>
              <View className="flex-1">
                <Text variant="title">{t('forwarding.whatsapp')}</Text>
                <Text variant="body" tone="ink-600" tabular>
                  {status.linked && status.linked_at
                    ? [
                        status.phone ? maskPhone(status.phone) : null,
                        t('forwarding.linkedOn', {
                          date: formatDate(localDay(status.linked_at), language),
                        }),
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    : t('forwarding.linkOnce')}
                </Text>
              </View>
            </View>
            {status.linked ? (
              <Button
                label={t('forwarding.unlink')}
                variant="destructive"
                size="M"
                loading={unlinking}
                onPress={() => void unlink()}
              />
            ) : (
              <Button
                label={t('forwarding.connect')}
                size="M"
                onPress={() => setConnecting(true)}
              />
            )}
          </Card>
        ) : null}
        {status && status.limit !== null ? (
          <Text variant="body" tone="ink-600" tabular>
            {t('forwarding.used', { used: status.used, limit: status.limit })}
          </Text>
        ) : null}
        <Button
          label={t('forwarding.seeBills')}
          variant="tonal"
          block
          onPress={() => router.push('/forwarded')}
        />
      </ScrollView>
      <BottomSheet
        visible={connecting}
        onClose={() => setConnecting(false)}
        title={t('forwarding.connectHeading')}
      >
        <ConnectWhatsApp onDone={() => setConnecting(false)} />
      </BottomSheet>
    </SafeAreaView>
  );
}
