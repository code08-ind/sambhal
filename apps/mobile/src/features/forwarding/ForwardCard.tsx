// "Forward bills to Sambhal" on the Add sheet (prompts 1 and 2 in Designs/README.md), and the
// "bills to review" card on Home.
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { Linking, Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Text, toast, useUi } from '@/ui';
import { ChevronRight, Mail, MessageCircle } from '@/ui/icons';
import { canForward, showPhone, useForwarding } from './model';

export function ForwardCard({
  onConnect,
  onSetUpEmail,
}: {
  onConnect: () => void;
  onSetUpEmail: () => void;
}) {
  const { t } = useUi();
  const { palette } = useTheme();
  const status = useForwarding((s) => s.status);
  if (!canForward(status) || !status) return null;
  const address = status.email?.address ?? null;
  return (
    <View className="mt-3 gap-3">
      <View className="gap-3 rounded-lg bg-surface-2 p-5">
        <Text variant="headline">{t('forwarding.cardTitle')}</Text>
        {status.email?.available ? (
          <View className="flex-row items-center gap-3">
            <Mail size={22} color={palette.ink600} />
            <View className="flex-1">
              <Text variant="body" weight="600">
                {t('forwarding.email')}
              </Text>
              <Text variant="body" tone="ink-600" selectable={address !== null}>
                {address ?? t('forwarding.emailOff')}
              </Text>
            </View>
            <Button
              label={address ? t('forwarding.copy') : t('forwarding.turnOn')}
              accessibilityHint={t('forwarding.email')}
              variant={address ? 'tonal' : 'primary'}
              size="M"
              onPress={() => {
                if (!address) return onSetUpEmail();
                void Clipboard.setStringAsync(address);
                toast({ message: t('forwarding.copied') });
              }}
            />
          </View>
        ) : null}
        {status.available && status.number ? (
          <View className="flex-row items-center gap-3">
            <MessageCircle size={22} color={palette.ink600} />
            <View className="flex-1">
              <Text variant="body" weight="600">
                {t('forwarding.whatsapp')}
              </Text>
              <Text variant="body" tone="ink-600" tabular>
                {status.linked ? showPhone(status.number) : t('forwarding.linkOnce')}
              </Text>
            </View>
            {status.linked ? (
              <Button
                label={t('forwarding.open')}
                accessibilityHint={t('forwarding.whatsapp')}
                variant="tonal"
                size="M"
                onPress={() => {
                  Linking.openURL(`https://wa.me/${status.number}`).catch(() =>
                    toast({ message: t('forwarding.connectFailed'), problem: true }),
                  );
                }}
              />
            ) : (
              <Button
                label={t('forwarding.connect')}
                accessibilityHint={t('forwarding.whatsapp')}
                size="M"
                onPress={onConnect}
              />
            )}
          </View>
        ) : null}
      </View>
      <Text variant="caption" tone="ink-600">
        {t('forwarding.cardHint')}
      </Text>
    </View>
  );
}

export function ToReviewCard() {
  const { t } = useUi();
  const { palette } = useTheme();
  const count = useForwarding((s) => s.bills.length);
  if (!count) return null;
  const label = t('forwarding.toReview', { count });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push('/forwarded')}
      className="min-h-16 flex-row items-center gap-4 rounded-lg bg-covered-50 px-5 py-3 active:opacity-90"
    >
      <MessageCircle size={22} color={palette.covered600} />
      <Text variant="bodyL" weight="600" tone="covered-600" className="flex-1">
        {label}
      </Text>
      <ChevronRight size={20} color={palette.covered600} />
    </Pressable>
  );
}
