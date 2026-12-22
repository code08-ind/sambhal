// Settings (Designs/Settings): account, display (language, mode, theme), reminders, app lock,
// privacy, export, insights, plan, help, feedback, sign out and delete account. Update available on top.
import { track } from '@/lib/track';
import { goBack } from '@/lib/nav';
import { formatDate, formatTime, localToday } from '@sambhal/shared';
import { eq } from 'drizzle-orm';
import { useBackedUp } from '@/sync/offline';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatPhone } from '@/auth/phoneCode';
import { checkPhoneSignIn, usePhoneSignIn } from '@/auth/phoneSignIn';
import { useSession } from '@/auth/session';
import { useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { profiles } from '@/db/schema';
import { formatBytes } from '@/features/backup/model';
import { useBackup } from '@/features/backup/store';
import {
  canForward,
  forwardingOn,
  loadForwardingStatus,
  useForwarding,
} from '@/features/forwarding/model';
import { UpdateCard } from '@/features/update/UpdateCard';
import { config } from '@/lib/config';
import { setLanguage } from '@/lib/i18n';
import { requestProfilePush } from '@/prefs/profile';
import { type ThemeChoice, type UiMode, usePrefs } from '@/prefs/store';
import { useReminderSettings } from '@/reminders/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { BottomSheet, Card, IconButton, SegmentedControl, Text, toast, useUi } from '@/ui';
import {
  ArrowLeft,
  Bell,
  ChartColumn,
  CircleHelp,
  CloudCheck,
  Download,
  KeyRound,
  Languages,
  Link2,
  Lock,
  MessageCircle,
  MessageSquare,
  Pencil,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  SunMoon,
  Trash2,
} from '@/ui/icons';
import { DeleteAccountDialog } from './DeleteAccountDialog';
import { NotBackedUpCard } from './NotBackedUpCard';
import { RowGroup, SettingsRow } from './SettingsRow';
import { SignOutSection } from './SignOutSection';
import { YourNameSheet } from './YourNameSheet';

type Sheet = 'language' | 'mode' | 'theme' | null;

function Choice<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; hint?: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View accessibilityRole="radiogroup" className="gap-2">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ checked: on }}
            onPress={() => onChange(o.value)}
            className={`min-h-16 flex-row items-center gap-4 rounded-md px-4 py-3 ${on ? 'border-2 border-ink-900 bg-surface' : 'bg-surface-2'}`}
          >
            <View className="flex-1">
              <Text variant="bodyL">{o.label}</Text>
              {o.hint ? (
                <Text variant="body" tone="ink-600">
                  {o.hint}
                </Text>
              ) : null}
            </View>
            <View
              className={`h-6 w-6 items-center justify-center rounded-pill border-2 ${on ? 'border-brand-600' : 'border-line-strong'}`}
            >
              {on ? <View className="h-3 w-3 rounded-pill bg-brand-600" /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SettingsScreen() {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const session = useSession((s) => s.session);
  const signedIn = session !== null;
  const userId = session?.user.id ?? null;
  const version = useDataVersion((s) => s.version);
  const { last } = useBackedUp();
  const { theme, uiMode, setTheme, setUiMode, appLock } = usePrefs();
  const reminders = useReminderSettings();
  const forwarding = useForwarding((s) => s.status);
  useEffect(() => {
    if (signedIn) void loadForwardingStatus().catch(() => false);
  }, [signedIn]);
  const backup = useBackup((s) => s.status);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [deleting, setDeleting] = useState(false);
  const [naming, setNaming] = useState(false);
  const name = useMemo(
    () =>
      userId
        ? db
            .select({ n: profiles.display_name })
            .from(profiles)
            .where(eq(profiles.id, userId))
            .get()?.n
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
    [userId, version],
  );
  const phoneOn = usePhoneSignIn((s) => s.on) === true;
  useEffect(() => {
    if (signedIn) void checkPhoneSignIn();
  }, [signedIn]);
  // An account made with a phone number may have no email
  const email = session?.user.email ?? '';
  const phone = session?.user.phone ? formatPhone(session.user.phone) : '';
  const contact = email || phone;
  const showMethods = phoneOn || !email || phone !== '';
  const shown = name ?? email.split('@')[0] ?? '';
  const initials = shown
    .split(/[\s._-]+/)
    .filter((w) => /^\p{L}/u.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

  // Signed in: also save to the profile, so the choice follows the account to other phones
  const andSave =
    <T,>(change: (value: T) => void) =>
    (value: T) => {
      change(value);
      if (signedIn) requestProfilePush();
    };
  const themeLabel: Record<ThemeChoice, string> = {
    system: t('settings.themeSystem'),
    light: t('settings.themeLight'),
    dark: t('settings.themeDark'),
    highContrast: t('settings.themeHighContrast'),
  };

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-5 pb-12">
        <View className="flex-row items-center gap-4 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="display">
            {t('settings.title')}
          </Text>
        </View>

        <UpdateCard />
        {signedIn ? <NotBackedUpCard /> : null}

        {signedIn ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('settings.profile')}: ${shown}, ${contact}`}
            accessibilityHint={t('settings.changeName')}
            // The profile arrives with the first sync
            disabled={!name}
            onPress={() => setNaming(true)}
          >
            <Card className="flex-row items-center gap-4">
              <View className="h-16 w-16 items-center justify-center rounded-pill bg-brand-50">
                <Text variant="headline" tone="brand-700">
                  {initials || '•'}
                </Text>
              </View>
              <View className="flex-1">
                <Text variant="headline" numberOfLines={1}>
                  {shown}
                </Text>
                <Text variant="body" tone="ink-600" numberOfLines={1}>
                  {contact}
                </Text>
              </View>
              {name ? <Pencil size={20} color={palette.ink600} /> : null}
            </Card>
          </Pressable>
        ) : null}

        <RowGroup>
          <SettingsRow
            icon={Languages}
            label={t('settings.language')}
            value={language === 'hi' ? 'हिंदी' : 'English'}
            onPress={() => setSheet('language')}
          />
          <SettingsRow
            icon={SlidersHorizontal}
            label={t('settings.mode')}
            value={uiMode === 'simple' ? t('settings.modeSimple') : t('settings.modeStandard')}
            onPress={() => setSheet('mode')}
          />
          <SettingsRow
            icon={SunMoon}
            label={t('settings.theme')}
            value={themeLabel[theme]}
            onPress={() => setSheet('theme')}
            last={!signedIn}
          />
          {signedIn ? (
            <SettingsRow
              icon={Bell}
              label={t('settings.remindersRow')}
              value={`${formatTime(reminders.quietStart, language)} - ${formatTime(reminders.quietEnd, language)}`}
              onPress={() => router.push('/settings/reminders')}
              last
            />
          ) : null}
        </RowGroup>

        {signedIn ? (
          <>
            <RowGroup>
              <SettingsRow
                icon={Lock}
                label={t('settings.appLock')}
                value={appLock.enabled ? t('settings.on') : t('settings.off')}
                onPress={() => router.push('/settings/app-lock')}
              />
              {backup?.available ? (
                <SettingsRow
                  icon={CloudCheck}
                  label={t('backup.title')}
                  value={formatBytes(backup.used ?? 0)}
                  onPress={() => router.push('/settings/backup')}
                />
              ) : null}
              {canForward(forwarding) ? (
                <SettingsRow
                  icon={MessageCircle}
                  label={t('forwarding.settingsTitle')}
                  value={forwardingOn(forwarding) ? t('settings.on') : t('settings.off')}
                  onPress={() => router.push('/settings/forwarding')}
                />
              ) : null}
              {showMethods ? (
                <SettingsRow
                  icon={KeyRound}
                  label={t('signIn.title')}
                  onPress={() => router.push('/settings/sign-in')}
                />
              ) : null}
              <SettingsRow
                icon={ShieldCheck}
                label={t('settings.privacy')}
                onPress={() => router.push('/settings/privacy')}
              />
              {config.siteUrl ? (
                <SettingsRow
                  icon={Link2}
                  label={t('shareLink.listTitle')}
                  onPress={() => router.push('/settings/shared-links')}
                />
              ) : null}
              <SettingsRow
                icon={Download}
                label={t('settings.export')}
                onPress={() => router.push('/settings/export')}
                last
              />
            </RowGroup>
            <RowGroup>
              <SettingsRow
                icon={ChartColumn}
                label={t('insights.title')}
                onPress={() => router.push('/settings/insights')}
              />
              <SettingsRow
                icon={Sparkles}
                label={t('settings.plan')}
                value={t('settings.planFree')}
                onPress={() => toast({ message: t('settings.planHint') })}
              />
              <SettingsRow
                icon={CircleHelp}
                label={t('settings.help')}
                onPress={() => router.push('/settings/help')}
              />
              <SettingsRow
                icon={MessageSquare}
                label={t('settings.feedback')}
                onPress={() => router.push('/settings/feedback')}
                last
              />
            </RowGroup>
            <SignOutSection />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('settings.deleteAccount')}
              onPress={() => setDeleting(true)}
              className="min-h-16 flex-row items-center gap-4 rounded-lg bg-expired-50 px-5"
            >
              <View className="h-11 w-11 items-center justify-center rounded-pill bg-surface">
                <Trash2 size={22} color={palette.expired700} strokeWidth={1.75} />
              </View>
              <Text variant="bodyL" weight="600" tone="expired-700">
                {t('settings.deleteAccount')}
              </Text>
            </Pressable>
          </>
        ) : null}
        {signedIn ? (
          <Text variant="caption" tone="ink-600" className="text-center">
            {last
              ? t('offline.lastOn', { date: formatDate(localToday(new Date(last)), language) })
              : t('offline.never')}
          </Text>
        ) : null}
        <Text variant="caption" tone="ink-600" className="text-center">
          {t('settings.version', { version: config.appVersion })}
        </Text>
      </ScrollView>

      <BottomSheet
        visible={sheet === 'language'}
        onClose={() => setSheet(null)}
        title={t('settings.chooseLanguage')}
      >
        <Choice
          value={language}
          onChange={(l) => {
            andSave(setLanguage)(l);
            setSheet(null);
          }}
          options={[
            { value: 'en', label: 'English' },
            { value: 'hi', label: 'हिंदी' },
          ]}
        />
      </BottomSheet>
      <BottomSheet
        visible={sheet === 'mode'}
        onClose={() => setSheet(null)}
        title={t('settings.chooseMode')}
      >
        <Choice<UiMode>
          value={uiMode}
          onChange={(m) => {
            andSave(setUiMode)(m);
            track('simple_mode_toggled', { on: m === 'simple' });
            setSheet(null);
          }}
          options={[
            {
              value: 'standard',
              label: t('settings.modeStandard'),
              hint: t('settings.modeStandardHint'),
            },
            {
              value: 'simple',
              label: t('settings.modeSimple'),
              hint: t('settings.modeSimpleHint'),
            },
          ]}
        />
      </BottomSheet>
      <BottomSheet
        visible={sheet === 'theme'}
        onClose={() => setSheet(null)}
        title={t('settings.chooseTheme')}
      >
        <View className="gap-3">
          <SegmentedControl<ThemeChoice>
            label={t('settings.theme')}
            value={theme}
            onChange={andSave(setTheme)}
            options={(['system', 'light', 'dark', 'highContrast'] as const).map((v) => ({
              value: v,
              label: themeLabel[v],
            }))}
          />
          <Text variant="caption" tone="ink-600">
            {t('settings.highContrastHint')}
          </Text>
        </View>
      </BottomSheet>
      {naming && userId && name ? (
        <YourNameSheet userId={userId} start={name} onClose={() => setNaming(false)} />
      ) : null}
      {deleting ? <DeleteAccountDialog onClose={() => setDeleting(false)} /> : null}
    </SafeAreaView>
  );
}
