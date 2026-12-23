// Who gets reminders for a family item or renewal (Designs/Item - Reminder recipients; FR-FAM-4)
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { BottomSheet, Button, Card, Text, useUi } from '@/ui';
import { Check, ChevronRight, Users } from '@/ui/icons';
import { Avatar } from './Avatar';
import { useMemberLine } from './FamilyScreen';
import { type Family, firstName, recipientsToSave, remindedIds } from './model';

export function RecipientsCard({
  family,
  name,
  picked,
  onSave,
  readOnly,
}: {
  family: Family;
  /** The item or renewal */
  name: string;
  picked: string[] | null;
  onSave: (ids: string[] | null) => void;
  readOnly?: boolean;
}) {
  const { t } = useUi();
  const { palette } = useTheme();
  const [open, setOpen] = useState(false);
  const ids = remindedIds(family, picked);
  const people =
    family.members
      .filter((m) => ids.includes(m.id))
      .map((m) => (m.id === family.me.id ? t('family.you') : firstName(m.name)))
      .join(', ') || t('family.nobody');
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('family.who')}: ${people}`}
        accessibilityHint={readOnly ? undefined : t('family.whoChange')}
        accessibilityState={{ disabled: readOnly }}
        disabled={readOnly}
        onPress={() => setOpen(true)}
      >
        <Card className="flex-row items-center gap-3">
          <Users size={20} color={palette.ink900} strokeWidth={1.75} />
          <View className="flex-1">
            <Text variant="label" tone="ink-600">
              {t('family.who')}
            </Text>
            <Text variant="body">{people}</Text>
          </View>
          {readOnly ? null : <ChevronRight size={20} color={palette.ink600} />}
        </Card>
      </Pressable>
      {open ? (
        <Sheet
          family={family}
          name={name}
          start={ids}
          onClose={() => setOpen(false)}
          onSave={(next) => {
            onSave(recipientsToSave(family, next));
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

function Sheet({
  family,
  name,
  start,
  onSave,
  onClose,
}: {
  family: Family;
  name: string;
  start: string[];
  onSave: (ids: string[]) => void;
  onClose: () => void;
}) {
  const { t } = useUi();
  const { palette } = useTheme();
  const line = useMemberLine();
  const [ids, setIds] = useState(start);
  return (
    <BottomSheet
      visible
      onClose={onClose}
      title={t('family.whoTitle')}
      footer={<Button label={t('common.save')} block onPress={() => onSave(ids)} />}
    >
      <Text variant="body" tone="ink-600" className="-mt-1 mb-3">
        {`${name} · ${family.name}`}
      </Text>
      <View className="rounded-lg bg-surface-2 px-4">
        {family.members.map((m, i) => {
          const on = ids.includes(m.id);
          return (
            <Pressable
              key={m.id}
              accessibilityRole="checkbox"
              accessibilityLabel={`${m.name}, ${line(m)}`}
              accessibilityState={{ checked: on }}
              onPress={() => setIds(on ? ids.filter((x) => x !== m.id) : [...ids, m.id])}
              className={`min-h-14 flex-row items-center gap-3 py-3 ${i < family.members.length - 1 ? 'border-b border-line' : ''}`}
            >
              <Avatar name={m.name} index={i} />
              <View className="flex-1">
                <Text variant="headline">{firstName(m.name)}</Text>
                <Text variant="body" tone="ink-600">
                  {line(m)}
                </Text>
              </View>
              <View
                className={`h-7 w-7 items-center justify-center rounded-sm border-2 ${on ? 'border-brand-600 bg-brand-600' : 'border-line-strong'}`}
              >
                {on ? <Check size={16} color={palette.surface} strokeWidth={3} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </BottomSheet>
  );
}
