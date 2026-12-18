// Delete account dialog (Designs/Delete account dialog; FR-SET-2): tick, type DELETE, confirm.
import { and, eq, isNull } from 'drizzle-orm';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Modal, Pressable, TextInput, View } from 'react-native';
import { signOut } from '@/auth/signOut';
import { db } from '@/db/client';
import { deleteKeptFiles } from '@/features/capture/native';
import { items } from '@/db/schema';
import { useFamily } from '@/features/family/useFamily';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Checkbox, Text, toast, useUi } from '@/ui';
import { textStyle } from '@/ui/typography';
import { TriangleAlert } from '@/ui/icons';
import { requestAccountDeletion } from './account';

export function DeleteAccountDialog({ onClose }: { onClose: () => void }) {
  const { t, language, mode } = useUi();
  const { palette, vars } = useTheme();
  const [ok, setOk] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { family } = useFamily();
  // Family things stay with the family
  const count = useMemo(
    () =>
      db
        .select({ id: items.id, vault: items.vault_id })
        .from(items)
        .where(and(isNull(items.deleted_at), eq(items.status, 'active')))
        .all()
        .filter((i) => i.vault !== family?.id).length,
    [family?.id],
  );
  const ready = ok && typed.trim() === 'DELETE' && !busy;

  const confirm = async () => {
    setBusy(true);
    setError(null);
    if (!(await requestAccountDeletion())) {
      setBusy(false);
      setError(t('deleteAccount.failed'));
      return;
    }
    await signOut(db).catch(() => undefined);
    deleteKeptFiles();
    toast({ message: t('deleteAccount.done') });
    router.replace('/welcome');
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={vars} className="flex-1 items-center justify-center px-5">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.cancel')}
          onPress={onClose}
          className="absolute inset-0 bg-black/40"
        />
        <View accessibilityViewIsModal className="w-full gap-4 rounded-xl bg-surface p-6">
          <View className="h-14 w-14 items-center justify-center rounded-pill bg-expired-50">
            <TriangleAlert size={26} color={palette.expired700} strokeWidth={1.75} />
          </View>
          <Text accessibilityRole="header" variant="title">
            {t('deleteAccount.title')}
          </Text>
          <Text variant="body" tone="ink-600">
            {t('deleteAccount.body', { count })}
          </Text>
          {family ? (
            <Text variant="body" tone="ink-600">
              {t('deleteAccount.familyNote')}
            </Text>
          ) : null}
          <Checkbox label={t('deleteAccount.understand')} checked={ok} onChange={setOk} />
          <View className="gap-2">
            <Text variant="label" tone="ink-600">
              {t('deleteAccount.type')}
            </Text>
            <TextInput
              accessibilityLabel={t('deleteAccount.type')}
              value={typed}
              onChangeText={setTyped}
              autoCapitalize="characters"
              autoCorrect={false}
              className="min-h-14 rounded-pill border border-line bg-surface-2 px-5 text-ink-900"
              style={textStyle('body', language, mode)}
            />
          </View>
          {error ? (
            <Text variant="caption" tone="expired-700" accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <View className="flex-row gap-3">
            <View className="flex-1">
              <Button label={t('common.cancel')} variant="secondary" block onPress={onClose} />
            </View>
            <View className="flex-1">
              <Button
                label={t('deleteAccount.confirm')}
                variant="destructive"
                block
                disabled={!ready}
                onPress={() => void confirm()}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
