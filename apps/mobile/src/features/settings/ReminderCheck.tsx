// Do reminders reach this phone? Android's permission to be on time, a test, and where to look if it
// doesn't come: some phones stop apps in the background, and the app can't see or change that.
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { askOnTime, onTimeAllowed, sendTestReminder } from '@/notifications/native';
import { rearmReminders } from '@/reminders/ReminderHost';
import { Button, Card, Text, toast, useUi } from '@/ui';

export function ReminderCheck() {
  const { t } = useUi();
  const [onTime, setOnTime] = useState(true);
  const [sent, setSent] = useState(false);
  useEffect(() => void onTimeAllowed().then(setOnTime), []);

  const allow = async () => {
    const ok = await askOnTime();
    setOnTime(ok);
    if (ok) void rearmReminders();
  };
  const test = async () => {
    try {
      await sendTestReminder(t);
      setSent(true);
      toast({ message: t('reminders.testSent') });
    } catch {
      toast({ message: t('reminders.testFailed'), problem: true });
    }
  };

  return (
    <>
      {onTime ? null : (
        <Card className="gap-3 bg-expiring-50">
          <Text variant="body">{t('reminders.mayBeLate')}</Text>
          <Button
            label={t('reminders.allowOnTime')}
            variant="secondary"
            onPress={() => void allow()}
          />
        </Card>
      )}
      <Card className="gap-3">
        <Text variant="body">{t('reminders.testHint')}</Text>
        <Button label={t('reminders.test')} variant="secondary" onPress={() => void test()} />
        {sent ? (
          <>
            <Text variant="body" tone="ink-600">
              {t('reminders.testMissing')}
            </Text>
            <Button
              label={t('reminders.phoneSettings')}
              variant="ghost"
              onPress={() => void Linking.openSettings()}
            />
          </>
        ) : null}
      </Card>
    </>
  );
}
