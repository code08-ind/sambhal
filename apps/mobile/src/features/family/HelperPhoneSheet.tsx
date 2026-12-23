// The number a helper shows the person they help (Designs/Family - Your number)
import { useState } from 'react';
import { View } from 'react-native';
import { formatPhone, mobileDigits } from '@/auth/phoneCode';
import { useTheme } from '@/theme/ThemeProvider';
import { BottomSheet, Button, Text, TextField, toast, useUi } from '@/ui';
import { Eye, Phone } from '@/ui/icons';
import { saveHelperPhone } from './helperPhone';
import { useAct } from './useAct';

export function HelperPhoneSheet({
  vaultId,
  member,
  me,
  saved,
  onClose,
}: {
  vaultId: string;
  /** Who is helped: first name */
  member: { id: string; name: string };
  /** The helper's first name, as on the button */
  me: string;
  saved: string | null;
  onClose: () => void;
}) {
  const { t } = useUi();
  const { palette } = useTheme();
  const [value, setValue] = useState(saved ? formatPhone(saved).replace('+91 ', '') : '');
  const { busy, error, setError, act } = useAct();

  function save() {
    if (!mobileDigits(value)) return setError(t('family.error.bad_phone'));
    void act(
      () => saveHelperPhone(vaultId, member.id, value),
      () => {
        onClose();
        toast({ message: t('family.phoneSaved', { name: member.name }) });
      },
    );
  }
  const remove = () =>
    void act(
      () => saveHelperPhone(vaultId, member.id, null),
      () => {
        onClose();
        toast({ message: t('family.phoneRemoved') });
      },
    );

  return (
    <BottomSheet
      visible
      onClose={onClose}
      title={t('family.phoneTitle', { name: member.name })}
      footer={
        <View className="gap-2">
          <Button label={t('common.save')} block loading={busy} onPress={save} />
          {saved ? (
            <Button
              label={t('family.phoneRemove')}
              variant="destructive"
              block
              disabled={busy}
              onPress={remove}
            />
          ) : null}
        </View>
      }
    >
      <View className="gap-5">
        <View className="flex-row items-center gap-4">
          <View className="h-14 w-14 items-center justify-center rounded-pill bg-brand-50">
            <Phone size={24} color={palette.brand700} strokeWidth={1.75} />
          </View>
          <Text variant="body" tone="ink-600" className="flex-1">
            {t('family.phoneBody', { name: member.name, me })}
          </Text>
        </View>
        <TextField
          label={t('family.phoneLabel')}
          prefix="+91"
          value={value}
          onChangeText={(v) => {
            setValue(v);
            if (error) setError(null);
          }}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          maxLength={20}
          error={error}
          onSubmitEditing={save}
        />
        <View className="flex-row gap-3 rounded-lg bg-surface-2 p-5">
          <Eye size={20} color={palette.ink600} strokeWidth={1.75} />
          <Text variant="body" tone="ink-600" className="flex-1">
            {t('family.phoneNote', { name: member.name })}
          </Text>
        </View>
      </View>
    </BottomSheet>
  );
}
