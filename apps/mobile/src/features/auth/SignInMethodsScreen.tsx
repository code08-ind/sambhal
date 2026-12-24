// Settings - Ways to sign in (Stitch "Settings - Sign-in methods"; FR-AUTH-7): the account's email and
// phone, each with a tick, or Add. Each can be changed, and the phone removed while there is an email
// (a lost SIM). A phone can be added or changed only when the server has SMS, and Google linked only when
// it has Google sign-in.
import { router } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatPhone, removePhone } from '@/auth/phoneCode';
import type { AuthErrorKey } from '@/auth/emailCode';
import { googleOf, linkGoogle, removeGoogle } from '@/auth/google';
import { checkPhoneSignIn, useGoogleSignIn, usePhoneSignIn } from '@/auth/phoneSignIn';
import { refreshAccount, useSession } from '@/auth/session';
import { ConfirmDialog } from '@/features/family/ConfirmDialog';
import { goBack } from '@/lib/nav';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme/ThemeProvider';
import { Card, GoogleLogo, IconButton, Text, toast, useUi } from '@/ui';
import { ArrowLeft, Check, Mail, Smartphone, PhoneOff, TriangleAlert, Unlink } from '@/ui/icons';

export function SignInMethodsScreen() {
  const { t } = useUi();
  const { palette } = useTheme();
  const user = useSession((s) => s.session?.user);
  const phoneOn = usePhoneSignIn((s) => s.on) === true;
  useEffect(() => {
    void checkPhoneSignIn();
    void refreshAccount();
  }, []);
  const email = user?.email || null;
  const phone = user?.phone ? formatPhone(user.phone) : null;
  const googleOn = useGoogleSignIn((s) => s.on) === true;
  const google = googleOf(user);
  const [linkError, setLinkError] = useState<AuthErrorKey | null>(null);
  const [removing, setRemoving] = useState<'phone' | 'google' | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const change = (kind: 'email' | 'phone', from: string) =>
    router.push({ pathname: '/settings/add-sign-in', params: { kind, from } });

  async function remove() {
    setBusy(true);
    setFailed(false);
    const away = removing === 'google' ? removeGoogle : removePhone;
    const ok = await away(supabase).catch(() => false);
    setBusy(false);
    if (!ok) return setFailed(true);
    setRemoving(null);
    toast({ message: t(removing === 'google' ? 'signIn.googleRemoved' : 'signIn.phoneRemoved') });
  }
  async function link() {
    if (busy) return;
    setBusy(true);
    setLinkError(null);
    const result = await linkGoogle(supabase).catch(
      () => ({ ok: false, error: 'errorGoogle' }) as const,
    );
    setBusy(false);
    if (result.ok) toast({ message: t('signIn.googleLinked') });
    else setLinkError(result.error);
  }
  const icon = (Icon: typeof Mail) => <Icon size={22} color={palette.ink900} strokeWidth={1.75} />;
  const showPhone = phoneOn || !!phone;
  const showGoogle = googleOn || !!google;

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
            icon={icon(Mail)}
            label={t('signIn.email')}
            value={email}
            onAdd={() =>
              router.push({ pathname: '/settings/add-sign-in', params: { kind: 'email' } })
            }
            onChange={email ? () => change('email', email) : undefined}
            last={!showPhone && !showGoogle}
          />
          {showPhone ? (
            <MethodRow
              icon={icon(Smartphone)}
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
              onRemove={phone && email ? () => setRemoving('phone') : undefined}
              last={!showGoogle}
            />
          ) : null}
          {showGoogle ? (
            <MethodRow
              icon={<GoogleLogo size={22} />}
              label="Google"
              value={google?.email ?? null}
              none={t('signIn.notLinked')}
              addLabel={t('signIn.link')}
              onAdd={googleOn && !busy ? () => void link() : undefined}
              onRemove={google?.removable ? () => setRemoving('google') : undefined}
              last
            />
          ) : null}
        </Card>
        {linkError ? (
          <Text variant="body" tone="expired-700" accessibilityRole="alert">
            {t(`auth.${linkError}`)}
          </Text>
        ) : null}

        {showPhone ? (
          <View className="flex-row items-start gap-3 rounded-lg bg-expiring-50 p-4">
            <TriangleAlert size={22} color={palette.expiring700} />
            <Text variant="body" tone="expiring-700" className="flex-1">
              {t('signIn.simWarning')}
            </Text>
          </View>
        ) : null}
      </ScrollView>
      {removing && email && (removing === 'google' ? google : phone) ? (
        <ConfirmDialog
          icon={removing === 'google' ? Unlink : PhoneOff}
          title={t(removing === 'google' ? 'signIn.removeGoogleTitle' : 'signIn.removePhoneTitle')}
          body={
            removing === 'google'
              ? t('signIn.removeGoogleBody', { google: google?.email, email })
              : t('signIn.removePhoneBody', { phone, email })
          }
          action={t('signIn.remove')}
          onConfirm={() => void remove()}
          onClose={() => {
            setRemoving(null);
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
  icon,
  label,
  value,
  none,
  addLabel,
  onAdd,
  onChange,
  onRemove,
  last,
}: {
  icon: ReactNode;
  label: string;
  value: string | null;
  /** For "Not added" and "Add", when they are the wrong words */
  none?: string;
  addLabel?: string;
  /** Missing: nothing to tap (adding isn't possible now) */
  onAdd?: () => void;
  onChange?: () => void;
  onRemove?: () => void;
  last?: boolean;
}) {
  const { t, simple } = useUi();
  const { palette } = useTheme();
  const shown = value ?? none ?? t('signIn.notAdded');
  return (
    <View
      style={{ minHeight: simple ? 72 : 64 }}
      className={`flex-row flex-wrap items-center gap-x-4 py-2 ${last ? '' : 'border-b border-line'}`}
    >
      <View className="h-11 w-11 items-center justify-center rounded-pill bg-surface-2">
        {icon}
      </View>
      <View className="flex-1" accessible accessibilityLabel={`${label}, ${shown}`}>
        <Text variant="bodyL">{label}</Text>
        <Text variant="body" tone="ink-600" numberOfLines={2} selectable={value !== null}>
          {shown}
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
        <RowLink label={addLabel ?? t('signIn.add')} name={label} onPress={onAdd} />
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
