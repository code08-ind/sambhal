// Settings - Reminders (Designs/Settings - Reminders; FR-REM-1, 2, 5): default timing for each kind
// of deadline, quiet hours, family reminders and the monthly digest (Plus, later).
import { goBack } from '@/lib/nav';
import { formatTime, type ReminderGroup, reminderGroups } from '@sambhal/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '@/auth/session';
import { db } from '@/db/client';
import { notificationsAllowed, notificationsSupported } from '@/notifications/native';
import { askForNotifications } from '@/notifications/permission';
import { ReminderChips } from '@/reminders/ReminderChips';
import { rescheduleReminders } from '@/reminders/ReminderHost';
import { ReminderTimingSheet } from '@/reminders/ReminderTimingSheet';
import { loadMessages, useMessages } from '@/features/messages/model';
import { saveReminderSettings, useReminderSettings } from '@/reminders/settings';
import { ReminderCheck } from './ReminderCheck';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, IconButton, Text, TimeField, toast, useUi } from '@/ui';
import { ArrowLeft, ChevronRight } from '@/ui/icons';

function LinkRow({
  label,
  value,
  divider,
  onPress,
}: {
  label: string;
  value: string;
  divider?: boolean;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
      onPress={onPress}
      className={`min-h-14 flex-row items-center gap-3 py-2 ${divider ? 'border-b border-line' : ''}`}
    >
      <Text variant="body" className="flex-1">
        {label}
      </Text>
      <Text variant="body" tone="ink-600">
        {value}
      </Text>
      <ChevronRight size={20} color={palette.ink600} />
    </Pressable>
  );
}

export function ReminderSettingsScreen() {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const settings = useReminderSettings();
  const userId = useSession((s) => s.session?.user.id ?? null);
  const [editing, setEditing] = useState<ReminderGroup | null>(null);
  const [allowed, setAllowed] = useState(true);

  const messages = useMessages((s) => s.status);
  useEffect(() => void loadMessages().catch(() => undefined), []);

  useEffect(() => {
    if (notificationsSupported) void notificationsAllowed().then(setAllowed);
  }, []);

  const save = (change: Parameters<typeof saveReminderSettings>[2]) => {
    if (!userId || !saveReminderSettings(db, userId, change)) {
      toast({ message: t('reminders.notReady'), problem: true });
    }
  };

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-10">
        <View className="flex-row items-center gap-3 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="headline" className="flex-1 text-center">
            {t('reminders.settingsTitle')}
          </Text>
          <View className="w-12" />
        </View>

        {!allowed ? (
          <Card className="gap-3 bg-expiring-50">
            <Text variant="body">{t('reminders.offOnPhone')}</Text>
            <Button
              label={t('reminders.turnOn')}
              variant="secondary"
              onPress={async () => {
                const ok = await askForNotifications(t('remind.channel'));
                setAllowed(ok);
                if (ok) void rescheduleReminders();
              }}
            />
          </Card>
        ) : notificationsSupported ? (
          <ReminderCheck />
        ) : null}

        <Text variant="headline" accessibilityRole="header" className="mt-2">
          {t('reminders.defaultTiming')}
        </Text>
        {reminderGroups.map((g) => (
          <ReminderChips
            key={g}
            title={t(`reminders.group.${g}`)}
            offsets={settings.offsets[g]}
            onEdit={() => setEditing(g)}
          />
        ))}
        <Text variant="caption" tone="ink-600">
          {t('reminders.defaultsNote')}
        </Text>

        <Text variant="headline" accessibilityRole="header" className="mt-4">
          {t('reminders.quietHours')}
        </Text>
        <Card>
          <View className="flex-row gap-3">
            <TimeField
              label={t('reminders.from')}
              value={settings.quietStart}
              onChange={(quietStart) => save({ quietStart })}
            />
            <TimeField
              label={t('reminders.to')}
              value={settings.quietEnd}
              onChange={(quietEnd) => save({ quietEnd })}
            />
          </View>
        </Card>

        <Card className="mt-2 py-2">
          <LinkRow
            label={t('reminders.family')}
            value={t('reminders.familyWhere')}
            divider
            onPress={() => router.push('/family')}
          />
          {messages?.email.available || messages?.email.paid_only ? (
            <LinkRow
              label={t('messages.digestTitle')}
              value={
                messages.email.paid_only
                  ? t('reminders.plus')
                  : t(messages.digest_on ? 'settings.on' : 'settings.off')
              }
              divider={messages.whatsapp.available || messages.whatsapp.paid_only}
              onPress={() => router.push('/settings/monthly-summary')}
            />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t('reminders.digest')}, ${t('reminders.plus')}`}
              onPress={() => toast({ message: t('reminders.comingSoon') })}
              className="min-h-14 flex-row items-center gap-3 py-2"
            >
              <Text variant="body" className="flex-1">
                {t('reminders.digest')}
              </Text>
              <View className="rounded-pill bg-highlight-400 px-3 py-1">
                <Text variant="label" weight="600" tone="on-highlight">
                  {t('reminders.plus')}
                </Text>
              </View>
              <ChevronRight size={20} color={palette.ink600} />
            </Pressable>
          )}
          {messages?.whatsapp.available || messages?.whatsapp.paid_only ? (
            <LinkRow
              label={t('messages.waTitle')}
              value={
                messages.whatsapp.paid_only
                  ? t('reminders.plus')
                  : t(messages.wa_on ? 'settings.on' : 'settings.off')
              }
              onPress={() => router.push('/settings/whatsapp-reminders')}
            />
          ) : null}
        </Card>
        <Text variant="caption" tone="ink-600">
          {`${t('reminders.timeOfDay')}: ${formatTime(settings.time, language)}`}
        </Text>
      </ScrollView>

      {editing ? (
        <ReminderTimingSheet
          visible
          defaultsMode
          onClose={() => setEditing(null)}
          group={editing}
          subtitle={t(`reminders.group.${editing}`)}
          value={settings.offsets[editing]}
          onSave={(o) => save({ offsets: { ...settings.offsets, [editing]: o } })}
        />
      ) : null}
    </SafeAreaView>
  );
}
