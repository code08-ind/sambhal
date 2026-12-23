// Your name: it starts as the first part of the email, and the family sees it. Saved on the phone
// and synced, so it works offline.
import { isRealName } from '@sambhal/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { db } from '@/db/client';
import { dataChanged } from '@/data/changes';
import { saveRow } from '@/sync/local';
import { syncNow } from '@/sync/runner';
import { BottomSheet, Button, Text, TextField, toast, useUi } from '@/ui';

export function YourNameSheet({
  userId,
  start,
  onClose,
}: {
  userId: string;
  start: string;
  onClose: () => void;
}) {
  const { t } = useUi();
  const [name, setName] = useState(start);
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    const clean = name.trim().replace(/\s+/g, ' ');
    if (!isRealName(clean)) return setError(t('settings.nameError'));
    if (clean !== start) {
      saveRow(db, 'profiles', { id: userId, display_name: clean });
      dataChanged();
      void syncNow();
      toast({ message: t('settings.nameSaved') });
    }
    onClose();
  };
  return (
    <BottomSheet
      visible
      onClose={onClose}
      title={t('settings.yourName')}
      footer={<Button label={t('common.save')} block onPress={save} />}
    >
      <View className="gap-3">
        <TextField
          label={t('settings.yourName')}
          value={name}
          onChangeText={setName}
          maxLength={80}
          autoComplete="name"
          autoCapitalize="words"
          autoFocus
          error={error}
          onSubmitEditing={save}
        />
        <Text variant="body" tone="ink-600">
          {t('settings.nameHint')}
        </Text>
      </View>
    </BottomSheet>
  );
}
