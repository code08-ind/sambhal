// Settings - WhatsApp reminders (Designs/Settings - WhatsApp reminders; FR-REM-7)
import { addDays, formatDate, formatTime, localToday } from '@sambhal/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { ConnectWhatsApp } from '@/features/forwarding/ConnectWhatsApp';
import { maskPhone, useForwarding } from '@/features/forwarding/model';
import { PaidOnly } from '@/features/plans/PaidOnly';
import { useReminderSettings } from '@/reminders/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { BottomSheet, Button, Card, Checkbox, SwitchRow, Text, toast, useUi } from '@/ui';
import { ChevronRight, Lock, MessageCircle } from '@/ui/icons';
import { loadMessages, type WaKind } from './model';
import { MessagePage } from './parts';

const kinds: readonly WaKind[] = ['warranty', 'return_window', 'renewal'];

export function WhatsAppRemindersScreen() {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const reminders = useReminderSettings();
  const [linking, setLinking] = useState(false);
  // Linked in WhatsApp meanwhile (ForwardingHost looks when the app comes back)
  const linked = useForwarding((s) => s.status?.linked === true);
  useEffect(() => {
    if (linked) void loadMessages().catch(() => false);
  }, [linked]);

  return (
    <MessagePage title={t('messages.waTitle')}>
      {(s, save) =>
        s.whatsapp.paid_only ? (
          <PaidOnly title={t('tries.whatsappOver')} body={t('messages.paidWa')} />
        ) : (
          <>
            {s.whatsapp.left != null ? (
              <Text variant="body" weight="600">
                {t('tries.whatsappLeft', { count: s.whatsapp.left })}
              </Text>
            ) : null}
            {s.linked ? (
              <Card className="flex-row items-center gap-4">
                <View className="h-11 w-11 items-center justify-center rounded-pill bg-surface-2">
                  <MessageCircle size={22} color={palette.ink900} strokeWidth={1.75} />
                </View>
                <Text variant="bodyL" tabular className="flex-1">
                  {s.phone ? maskPhone(s.phone) : 'WhatsApp'}
                </Text>
                <View className="rounded-pill bg-covered-50 px-3 py-1">
                  <Text variant="caption" weight="600" tone="covered-600">
                    {t('messages.linked')}
                  </Text>
                </View>
              </Card>
            ) : (
              <Card className="gap-3">
                <Text variant="headline">{t('messages.notLinked')}</Text>
                <Text variant="body" tone="ink-600">
                  {t('messages.notLinkedBody')}
                </Text>
                <Button label={t('messages.link')} block onPress={() => setLinking(true)} />
              </Card>
            )}
            {s.linked ? (
              <>
                <Card className="py-1">
                  <SwitchRow
                    label={t('messages.waOn')}
                    hint={t('messages.waOnHint')}
                    value={s.wa_on}
                    onChange={(wa_on) => save({ wa_on })}
                  />
                </Card>
                {s.wa_on ? (
                  <Card className="gap-1">
                    <Text accessibilityRole="header" variant="headline">
                      {t('messages.about')}
                    </Text>
                    {kinds.map((k) => (
                      <Checkbox
                        key={k}
                        label={t(`messages.kind.${k}`)}
                        checked={s.wa_kinds.includes(k)}
                        onChange={(on) => {
                          const next = kinds.filter((x) => (x === k ? on : s.wa_kinds.includes(x)));
                          if (next.length) save({ wa_kinds: next });
                          else toast({ message: t('messages.oneKind'), problem: true });
                        }}
                      />
                    ))}
                  </Card>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push('/settings/reminders')}
                >
                  <Card className="flex-row items-center gap-3">
                    <View className="flex-1">
                      <Text variant="label" tone="ink-600">
                        {t('messages.quiet')}
                      </Text>
                      <Text variant="body">
                        {t('messages.quietValue', {
                          from: formatTime(reminders.quietStart, language),
                          to: formatTime(reminders.quietEnd, language),
                        })}
                      </Text>
                    </View>
                    <ChevronRight size={20} color={palette.ink600} />
                  </Card>
                </Pressable>
              </>
            ) : null}
            <View className="gap-2">
              <Text variant="label" tone="ink-600">
                {t('messages.example')}
              </Text>
              <View
                accessible
                className="max-w-[90%] gap-3 self-start rounded-lg border border-line bg-surface p-4"
              >
                <Text variant="body">
                  {t('messages.exampleText', {
                    date: formatDate(addDays(localToday(), 20), language),
                  })}
                </Text>
                {(['openItem', 'stop'] as const).map((key) => (
                  <View key={key} className="items-center border-t border-line pt-3">
                    <Text variant="label" weight="600" tone="brand-700">
                      {t(`messages.${key}`)}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
            <View className="flex-row items-start gap-3 rounded-lg bg-surface-2 p-4">
              <Lock size={20} color={palette.ink600} />
              <Text variant="body" tone="ink-600" className="flex-1">
                {t('messages.meta')}
              </Text>
            </View>
            <BottomSheet
              visible={linking}
              onClose={() => setLinking(false)}
              title={t('forwarding.connectHeading')}
            >
              <ConnectWhatsApp
                onDone={() => {
                  setLinking(false);
                  void loadMessages().catch(() => false);
                }}
              />
            </BottomSheet>
          </>
        )
      }
    </MessagePage>
  );
}
