// Move an item, or a renewal on its own, between "Me" and the family vault
// (Designs/Item - Move vault; FR-FAM-3)
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { db } from '@/db/client';
import { useTheme } from '@/theme/ThemeProvider';
import { BottomSheet, Button, Text, toast, useUi } from '@/ui';
import { Info, User, Users } from '@/ui/icons';
import { RadioDot } from './MemberScreen';
import { moveToVault } from './server';
import { useAct } from './useAct';
import { useFamily } from './useFamily';

export function MoveSheet({
  kind,
  row,
  name,
  onClose,
}: {
  kind: 'item' | 'renewal';
  row: { id: string; vault_id: string };
  name: string;
  onClose: () => void;
}) {
  const { t } = useUi();
  const { palette } = useTheme();
  const { family, personal } = useFamily();
  const { busy, error, act } = useAct();
  // Starts on the other vault: that is why the sheet was opened
  const [to, setTo] = useState(() => (row.vault_id === family?.id ? personal : family?.id));
  if (!family || !personal) return null;
  const options = [
    { id: personal, icon: User, title: t('family.personal'), hint: t('family.personalHint') },
    {
      id: family.id,
      icon: Users,
      title: family.name,
      hint: t('family.allSee', { count: family.members.length }),
    },
  ];
  const move = () => {
    if (!to) return;
    if (to === row.vault_id) return onClose();
    void act(
      () => moveToVault(db, kind, row.id, to),
      () => {
        onClose();
        toast({
          message: t('family.moved', {
            name: to === personal ? t('family.personal') : family.name,
          }),
        });
      },
    );
  };
  return (
    <BottomSheet
      visible
      onClose={onClose}
      title={t('family.moveTitle', { name })}
      footer={<Button label={t('family.move')} block loading={busy} onPress={move} />}
    >
      <View className="gap-3" accessibilityRole="radiogroup">
        {options.map(({ id, icon: Icon, title, hint }) => {
          const on = to === id;
          return (
            <Pressable
              key={id}
              accessibilityRole="radio"
              accessibilityLabel={`${title}. ${hint}`}
              accessibilityState={{ checked: on }}
              onPress={() => setTo(id)}
              className={`flex-row items-center gap-4 rounded-lg border-2 p-5 ${on ? 'border-brand-600 bg-brand-50' : 'border-line bg-surface-2'}`}
            >
              <View className="h-11 w-11 items-center justify-center rounded-pill bg-surface">
                <Icon size={22} color={on ? palette.brand700 : palette.ink900} strokeWidth={1.75} />
              </View>
              <View className="flex-1 gap-1">
                <Text variant="headline">{title}</Text>
                <Text variant="body" tone="ink-600">
                  {hint}
                </Text>
              </View>
              <RadioDot on={on} />
            </Pressable>
          );
        })}
        <View className="flex-row items-center gap-2 py-1">
          <Info size={18} color={palette.ink600} />
          <Text variant="body" tone="ink-600" className="flex-1">
            {t(kind === 'item' ? 'family.moveNote' : 'family.moveNoteRenewal')}
          </Text>
        </View>
        {error ? (
          <Text variant="body" tone="expired-700" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
      </View>
    </BottomSheet>
  );
}
