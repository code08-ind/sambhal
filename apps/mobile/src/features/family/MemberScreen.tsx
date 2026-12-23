// One member (Designs/Family - Member; FR-FAM-2, 4, 5): their role, reminders, help with settings,
// what they added, and removing them. Opening yourself shows your own choices.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatPhone } from '@/auth/phoneCode';
import { ItemCard } from '@/features/items/ItemCard';
import { useItems } from '@/features/items/useItems';
import { goBack } from '@/lib/nav';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, IconButton, SegmentedControl, SwitchRow, Text, toast, useUi } from '@/ui';
import { ArrowLeft, ChevronRight, UserCheck, UserMinus } from '@/ui/icons';
import { Avatar } from './Avatar';
import { ConfirmDialog } from './ConfirmDialog';
import { useMemberLine } from './FamilyScreen';
import { useHelperPhone } from './helperPhone';
import { HelperPhoneSheet } from './HelperPhoneSheet';
import { firstName, type Role } from './model';
import { removeMember, setHelpedSettings, updateMember } from './server';
import { useAct } from './useAct';
import { useFamily } from './useFamily';

const roles: Role[] = ['owner', 'admin', 'member', 'viewer'];

function Header({ title }: { title: string }) {
  const { t } = useUi();
  return (
    <View className="flex-row items-center gap-4 pt-4">
      <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
      <Text accessibilityRole="header" variant="title" className="flex-1" numberOfLines={2}>
        {title}
      </Text>
    </View>
  );
}

export function MemberScreen({ id }: { id: string }) {
  const { t } = useUi();
  const { family } = useFamily();
  const { items } = useItems();
  const line = useMemberLine();
  const quick = useAct({ toastErrors: true });
  const confirm = useAct();
  const [asking, setAsking] = useState<'remove' | 'owner' | 'phone' | null>(null);
  const index = family?.members.findIndex((m) => m.id === id) ?? -1;
  const member = family?.members[index];
  const phone = useHelperPhone(family, member);

  if (!family || !member) {
    return (
      <SafeAreaView className="flex-1 px-4">
        <Header title={t('family.title')} />
      </SafeAreaView>
    );
  }

  const mine = member.id === family.me.id;
  const manage = family.canManage && !mine && member.role !== 'owner';
  const added = items.filter((i) => i.vault_id === family.id && i.created_by === id).length;
  const set = (change: Parameters<typeof updateMember>[2]) =>
    void quick.act(() => updateMember(family.id, id, change));
  const helpedByMe = member.helper?.id === family.me.id;
  const helper = mine ? member.helper : (member.helper ?? family.me);
  // Shown to the person being helped (to end it), and to admins for someone in Simple Mode
  const showHelp = mine ? member.helper !== null : manage && (member.simple || member.helper);
  const close = () => {
    setAsking(null);
    confirm.setError(null);
  };

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-10">
        <Header title={member.name} />
        <Card className="flex-row items-center gap-4">
          <Avatar name={member.name} index={index} size={56} />
          <View className="flex-1">
            <Text variant="headline">
              {mine ? `${member.name} (${t('family.you')})` : member.name}
            </Text>
            <Text variant="body" tone="ink-600">
              {line(member)}
            </Text>
          </View>
        </Card>

        <Text variant="headline" accessibilityRole="header" className="px-1 pt-2">
          {t('family.roleLabel')}
        </Text>
        <Card className="py-1" accessibilityRole="radiogroup">
          {(manage ? roles : [member.role]).map((r, i, shown) => {
            const on = member.role === r;
            const disabled = !manage || (r === 'owner' && family.me.role !== 'owner');
            return (
              <Pressable
                key={r}
                accessibilityRole="radio"
                accessibilityLabel={`${t(`family.role.${r}`)}. ${t(`family.roleAbout.${r}`)}`}
                accessibilityState={{ checked: on, disabled }}
                disabled={disabled || quick.busy}
                onPress={() =>
                  r === 'owner' ? setAsking('owner') : on ? undefined : set({ new_role: r })
                }
                className={`min-h-14 flex-row items-center gap-4 py-3 ${i < shown.length - 1 ? 'border-b border-line' : ''} ${manage && disabled ? 'opacity-40' : ''}`}
              >
                <View className="flex-1">
                  <Text variant="headline">{t(`family.role.${r}`)}</Text>
                  <Text variant="body" tone="ink-600">
                    {t(`family.roleAbout.${r}`)}
                  </Text>
                </View>
                <RadioDot on={on} />
              </Pressable>
            );
          })}
        </Card>

        {mine || manage || showHelp ? (
          <Card className="py-1">
            {mine || manage ? (
              <SwitchRow
                label={t('family.getsFamilyReminders')}
                value={member.getsReminders}
                onChange={(reminders) => set({ reminders })}
                divider={!!showHelp}
              />
            ) : null}
            {showHelp && helper ? (
              <SwitchRow
                label={t(mine ? 'family.stopHelp' : 'family.helpSettings', {
                  name: firstName(helper.name),
                })}
                hint={t('family.helpSettingsHint')}
                value={member.helper !== null}
                onChange={(helped) => set({ helped })}
              />
            ) : null}
          </Card>
        ) : null}

        {helpedByMe && !mine ? (
          <Card className="gap-3">
            <Text variant="label">{t('family.theirLanguage')}</Text>
            <SegmentedControl
              label={t('family.theirLanguage')}
              value={member.language}
              onChange={(new_language) =>
                new_language === member.language
                  ? undefined
                  : void quick.act(() => setHelpedSettings(family.id, id, { new_language }))
              }
              options={[
                { value: 'en', label: 'English' },
                { value: 'hi', label: 'हिन्दी' },
              ]}
            />
            <SwitchRow
              label={t('family.theirSimple')}
              value={member.simple}
              onChange={(on) =>
                void quick.act(() =>
                  setHelpedSettings(family.id, id, { new_mode: on ? 'simple' : 'standard' }),
                )
              }
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => setAsking('phone')}
              className="min-h-14 flex-row items-center gap-3 border-t border-line pt-3"
            >
              <View className="flex-1 gap-1">
                <Text variant="body">
                  {t('family.phoneTitle', { name: firstName(member.name) })}
                </Text>
                <Text variant="label" tone="ink-600" tabular>
                  {phone ? formatPhone(phone) : t('family.phoneAdd')}
                </Text>
              </View>
              <Chevron />
            </Pressable>
          </Card>
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/family/items', params: { by: id } })}
        >
          <Card className="flex-row items-center gap-3">
            <Text variant="headline" className="flex-1">
              {t(mine ? 'family.itemsYouAdded' : 'family.itemsAdded', { count: added })}
            </Text>
            <Chevron />
          </Card>
        </Pressable>

        {manage ? (
          <Button
            label={t('family.remove')}
            variant="destructive"
            block
            icon={<RemoveIcon />}
            onPress={() => setAsking('remove')}
          />
        ) : null}
      </ScrollView>

      {asking === 'phone' ? (
        <HelperPhoneSheet
          vaultId={family.id}
          member={{ id, name: firstName(member.name) }}
          me={firstName(family.me.name)}
          saved={phone}
          onClose={() => setAsking(null)}
        />
      ) : null}
      {asking === 'remove' ? (
        <ConfirmDialog
          icon={UserMinus}
          title={t('family.removeTitle', { name: member.name })}
          body={t('family.removeBody')}
          action={t('family.removeAction')}
          busy={confirm.busy}
          error={confirm.error}
          onClose={close}
          onConfirm={() =>
            void confirm.act(
              () => removeMember(family.id, id),
              () => {
                close();
                toast({ message: t('family.removed', { name: member.name }) });
                goBack();
              },
            )
          }
        />
      ) : null}
      {asking === 'owner' ? (
        <ConfirmDialog
          calm
          icon={UserCheck}
          title={t('family.ownerTitle', { name: member.name })}
          body={t('family.ownerBody', { vault: family.name })}
          action={t('family.ownerAction')}
          busy={confirm.busy}
          error={confirm.error}
          onClose={close}
          onConfirm={() =>
            void confirm.act(() => updateMember(family.id, id, { new_role: 'owner' }), close)
          }
        />
      ) : null}
    </SafeAreaView>
  );
}

export function RadioDot({ on }: { on: boolean }) {
  return (
    <View
      className={`h-6 w-6 items-center justify-center rounded-pill border-2 ${on ? 'border-brand-600' : 'border-line-strong'}`}
    >
      {on ? <View className="h-3 w-3 rounded-pill bg-brand-600" /> : null}
    </View>
  );
}
const Chevron = () => <ChevronRight size={20} color={useTheme().palette.ink600} />;
const RemoveIcon = () => <UserMinus size={20} color={useTheme().palette.expired700} />;

/** The family things one member added */
export function MemberItemsScreen({ by }: { by: string }) {
  const { t } = useUi();
  const { family } = useFamily();
  const { items } = useItems();
  const member = family?.members.find((m) => m.id === by);
  const list = items.filter((i) => i.vault_id === family?.id && i.created_by === by);
  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-3 px-4 pb-10">
        <Header title={member?.name ?? t('family.title')} />
        {list.length ? (
          list.map((i) => (
            <ItemCard
              key={i.id}
              item={i}
              onPress={() => router.push({ pathname: '/items/[id]', params: { id: i.id } })}
            />
          ))
        ) : (
          <Text variant="body" tone="ink-600">
            {t('family.noItemsAdded')}
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
