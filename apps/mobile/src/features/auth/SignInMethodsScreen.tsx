// Settings - Ways to sign in (Stitch "Settings - Sign-in methods"; FR-AUTH-7): the account's email and
// phone, each with a tick, or Add. A phone can be added only when the server has SMS. The design's
// Google row waits for Google sign-in (needs the Google Cloud account).
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatPhone } from '@/auth/phoneCode';
import { checkPhoneSignIn, usePhoneSignIn } from '@/auth/phoneSignIn';
import { useSession } from '@/auth/session';
import { goBack } from '@/lib/nav';
import { useTheme } from '@/theme/ThemeProvider';
import { Card, IconButton, Text, useUi } from '@/ui';
import { ArrowLeft, Check, type LucideIcon, Mail, Smartphone, TriangleAlert } from '@/ui/icons';

export function SignInMethodsScreen() {
  const { t } = useUi();
  const { palette } = useTheme();
  const user = useSession((s) => s.session?.user);
  const phoneOn = usePhoneSignIn((s) => s.on) === true;
  useEffect(() => void checkPhoneSignIn(), []);
  const email = user?.email || null;
  const phone = user?.phone ? formatPhone(user.phone) : null;

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-5 pb-12">
        <View className="flex-row items-center gap-4 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="display" className="flex-1">
            {t('signIn.title')}
          </Text>
        </View>
        <Text variant="body" tone="ink-600">
          {t('signIn.intro')}
        </Text>

        <Card className="py-1">
          <MethodRow
            icon={Mail}
            label={t('signIn.email')}
            value={email}
            onAdd={() =>
              router.push({ pathname: '/settings/add-sign-in', params: { kind: 'email' } })
            }
            last={!phoneOn && !phone}
          />
          {phoneOn || phone ? (
            <MethodRow
              icon={Smartphone}
              label={t('signIn.phone')}
              value={phone}
              onAdd={
                phoneOn
                  ? () =>
                      router.push({ pathname: '/settings/add-sign-in', params: { kind: 'phone' } })
                  : undefined
              }
              last
            />
          ) : null}
        </Card>

        {phoneOn || phone ? (
          <View className="flex-row items-start gap-3 rounded-lg bg-expiring-50 p-5">
            <TriangleAlert size={22} color={palette.expiring700} />
            <Text variant="body" tone="expiring-700" className="flex-1">
              {t('signIn.simWarning')}
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function MethodRow({
  icon: Icon,
  label,
  value,
  onAdd,
  last,
}: {
  icon: LucideIcon;
  label: string;
  value: string | null;
  /** Missing: nothing to tap (adding isn't possible now) */
  onAdd?: () => void;
  last?: boolean;
}) {
  const { t, simple } = useUi();
  const { palette } = useTheme();
  return (
    <View
      style={{ minHeight: simple ? 72 : 64 }}
      className={`flex-row items-center gap-4 py-2 ${last ? '' : 'border-b border-line'}`}
    >
      <View className="h-11 w-11 items-center justify-center rounded-pill bg-surface-2">
        <Icon size={22} color={palette.ink900} strokeWidth={1.75} />
      </View>
      <View
        className="flex-1"
        accessible
        accessibilityLabel={`${label}, ${value ?? t('signIn.notAdded')}`}
      >
        <Text variant="bodyL">{label}</Text>
        <Text variant="body" tone="ink-600" numberOfLines={1} selectable={value !== null}>
          {value ?? t('signIn.notAdded')}
        </Text>
      </View>
      {value ? (
        <View accessible accessibilityLabel={t('signIn.added')}>
          <Check size={22} color={palette.covered600} />
        </View>
      ) : onAdd ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('signIn.add')}: ${label}`}
          onPress={onAdd}
          className="min-h-12 justify-center px-2"
        >
          <Text variant="body" weight="600" tone="brand-600">
            {t('signIn.add')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
