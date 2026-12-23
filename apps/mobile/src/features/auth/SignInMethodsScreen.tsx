// Settings - Ways to sign in (Stitch "Settings - Sign-in methods"; FR-AUTH-7): the account's email and
// phone, each with a tick, or Add. Each can be changed, and the phone removed while there is an email
// (a lost SIM). A phone can be added or changed only when the server has SMS. The design's Google row
// waits for Google sign-in (needs the Google Cloud account).
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatPhone, removePhone } from '@/auth/phoneCode';
import { checkPhoneSignIn, usePhoneSignIn } from '@/auth/phoneSignIn';
import { useSession } from '@/auth/session';
import { ConfirmDialog } from '@/features/family/ConfirmDialog';
import { goBack } from '@/lib/nav';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme/ThemeProvider';
import { Card, IconButton, Text, toast, useUi } from '@/ui';
import {
  ArrowLeft,
  Check,
  type LucideIcon,
  Mail,
  Smartphone,
  PhoneOff,
  TriangleAlert,
} from '@/ui/icons';

export function SignInMethodsScreen() {
  const { t } = useUi();
  const { palette } = useTheme();
  const user = useSession((s) => s.session?.user);
  const phoneOn = usePhoneSignIn((s) => s.on) === true;
  useEffect(() => void checkPhoneSignIn(), []);
  const email = user?.email || null;
  const phone = user?.phone ? formatPhone(user.phone) : null;
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const change = (kind: 'email' | 'phone', from: string) =>
    router.push({ pathname: '/settings/add-sign-in', params: { kind, from } });

  async function remove() {
    setBusy(true);
    setFailed(false);
    const ok = await removePhone(supabase).catch(() => false);
    setBusy(false);
    if (!ok) return setFailed(true);
    setRemoving(false);
    toast({ message: t('signIn.phoneRemoved') });
  }

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-12">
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
            onChange={email ? () => change('email', email) : undefined}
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
              onChange={phone && phoneOn ? () => change('phone', user!.phone!) : undefined}
              // Only while there is an email to sign in with
              onRemove={phone && email ? () => setRemoving(true) : undefined}
              last
            />
          ) : null}
        </Card>

        {phoneOn || phone ? (
          <View className="flex-row items-start gap-3 rounded-lg bg-expiring-50 p-4">
            <TriangleAlert size={22} color={palette.expiring700} />
            <Text variant="body" tone="expiring-700" className="flex-1">
              {t('signIn.simWarning')}
            </Text>
          </View>
        ) : null}
      </ScrollView>
      {removing && phone && email ? (
        <ConfirmDialog
          icon={PhoneOff}
          title={t('signIn.removePhoneTitle')}
          body={t('signIn.removePhoneBody', { phone, email })}
          action={t('signIn.remove')}
          onConfirm={() => void remove()}
          onClose={() => {
            setRemoving(false);
            setFailed(false);
          }}
          busy={busy}
          error={failed ? t('signIn.removeFailed') : null}
        />
      ) : null}
    </SafeAreaView>
  );
}

function MethodRow({
  icon: Icon,
  label,
  value,
  onAdd,
  onChange,
  onRemove,
  last,
}: {
  icon: LucideIcon;
  label: string;
  value: string | null;
  /** Missing: nothing to tap (adding isn't possible now) */
  onAdd?: () => void;
  onChange?: () => void;
  onRemove?: () => void;
  last?: boolean;
}) {
  const { t, simple } = useUi();
  const { palette } = useTheme();
  return (
    <View
      style={{ minHeight: simple ? 72 : 64 }}
      className={`flex-row flex-wrap items-center gap-x-4 py-2 ${last ? '' : 'border-b border-line'}`}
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
        <Text variant="body" tone="ink-600" numberOfLines={2} selectable={value !== null}>
          {value ?? t('signIn.notAdded')}
        </Text>
      </View>
      {value ? (
        // Under the address, which needs the whole width
        <View className="basis-full flex-row items-center justify-end gap-1">
          {onChange ? <RowLink label={t('signIn.change')} name={label} onPress={onChange} /> : null}
          {onRemove ? (
            <RowLink label={t('signIn.remove')} name={label} onPress={onRemove} danger />
          ) : null}
          <View accessible accessibilityLabel={t('signIn.added')} className="pl-1">
            <Check size={22} color={palette.covered600} />
          </View>
        </View>
      ) : onAdd ? (
        <RowLink label={t('signIn.add')} name={label} onPress={onAdd} />
      ) : null}
    </View>
  );
}

function RowLink({
  label,
  name,
  onPress,
  danger,
}: {
  label: string;
  /** The row's own name, so a screen reader says "Change: Email" */
  name: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${name}`}
      onPress={onPress}
      className="min-h-12 justify-center px-2"
    >
      <Text variant="body" weight="600" tone={danger ? 'expired-700' : 'brand-600'}>
        {label}
      </Text>
    </Pressable>
  );
}
