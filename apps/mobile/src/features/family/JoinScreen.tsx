// You've been invited (Designs/Family - Accept invite): who invited you, to what, as what; then join
import { track } from '@/lib/track';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { resetTo } from '@/lib/nav';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, GradientCard, Text, toast, useUi, Loader } from '@/ui';
import { Bell, Lock, ReceiptIndianRupee, ShieldCheck, UserCheck } from '@/ui/icons';
import { AvatarStack } from './Avatar';
import { JoinSheet } from './JoinSheet';
import { firstName } from './model';
import { type InvitePreview, joinFamily, previewInvite } from './server';
import { useAct } from './useAct';

export function JoinScreen({ code }: { code: string }) {
  const { t } = useUi();
  const { palette } = useTheme();
  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const { busy, error, reason, act } = useAct();
  const [again, setAgain] = useState(false);

  const load = () => act(() => previewInvite(code), setInvite);
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each code
  }, [code]);

  const home = () => resetTo('/home');
  const openFamily = () => {
    resetTo('/home');
    router.navigate('/family');
  };

  if (!invite) {
    return (
      <SafeAreaView className="flex-1">
        <View className="flex-1 justify-center gap-4 px-4">
          {error ? (
            <>
              <Text variant="title" accessibilityRole="alert" className="text-center">
                {error}
              </Text>
              {reason === 'invite_not_found' ? (
                <Button label={t('family.otherCode')} block onPress={() => setAgain(true)} />
              ) : (
                <Button label={t('family.tryAgain')} block onPress={() => void load()} />
              )}
              <Button label={t('family.notNow')} variant="ghost" block onPress={home} />
            </>
          ) : (
            <Loader label={t('messages.loading')} size={48} />
          )}
        </View>
        {again ? <JoinSheet replace onClose={() => setAgain(false)} /> : null}
      </SafeAreaView>
    );
  }

  const points = [
    {
      icon: ReceiptIndianRupee,
      title: t('family.sharedBills', { count: invite.items }),
      hint: t('family.sharedBillsHint'),
    },
    { icon: Bell, title: t('family.remindersPoint'), hint: t('family.remindersPointHint') },
    { icon: Lock, title: t('family.privatePoint'), hint: t('family.privatePointHint') },
  ];
  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="items-center gap-4 px-4 pb-6 pt-10">
        <GradientCard flush className="h-11 w-11 items-center justify-center rounded-pill">
          {/* In a View, so the web draws it over the gradient */}
          <View>
            <ShieldCheck size={28} color="#FFFFFF" strokeWidth={1.75} />
          </View>
        </GradientCard>
        <AvatarStack names={invite.members} size={52} />
        <Text variant="display" accessibilityRole="header" className="text-center">
          {t('family.invitedYou', {
            name: firstName(invite.invited_by),
            vault: invite.vault_name,
          })}
        </Text>
        <View className="flex-row items-center gap-2 rounded-pill bg-brand-50 px-4 py-2">
          <UserCheck size={18} color={palette.brand700} />
          <Text variant="label" weight="600" tone="brand-700">
            {t('family.yourRole', { role: t(`family.role.${invite.role}`) })}
          </Text>
        </View>
        <Card className="gap-4 self-stretch">
          {points.map(({ icon: Icon, title, hint }) => (
            <View key={title} className="flex-row items-start gap-4">
              <View className="h-10 w-10 items-center justify-center rounded-pill bg-surface-2">
                <Icon size={20} color={palette.ink900} strokeWidth={1.75} />
              </View>
              <View className="flex-1 gap-1">
                <Text variant="headline">{title}</Text>
                <Text variant="body" tone="ink-600">
                  {hint}
                </Text>
              </View>
            </View>
          ))}
        </Card>
      </ScrollView>
      <View className="gap-2 px-4 pb-2 pt-3">
        {error || invite.state !== 'open' ? (
          <Text
            variant="body"
            tone={error ? 'expired-700' : 'ink-600'}
            accessibilityRole="alert"
            className="text-center"
          >
            {error ?? (invite.state === 'member' ? t('family.alreadyIn') : t('family.otherFamily'))}
          </Text>
        ) : null}
        {invite.state === 'open' ? (
          <Button
            label={t('family.joinAction')}
            block
            loading={busy}
            onPress={() =>
              void act(
                () => joinFamily(code),
                () => {
                  track('family_joined', { role: invite.role });
                  toast({ message: t('family.joined', { name: invite.vault_name }) });
                  openFamily();
                },
              )
            }
          />
        ) : (
          <Button label={t('family.openFamily')} block onPress={openFamily} />
        )}
        <Button label={t('family.notNow')} variant="ghost" block onPress={home} />
      </View>
    </SafeAreaView>
  );
}
