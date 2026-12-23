// Naming the family vault: when it is made, and later from "Rename vault"
import { isRealName } from '@sambhal/shared';
import { useState } from 'react';
import { BottomSheet, Button, TextField, useUi } from '@/ui';
import type { Result } from './server';
import { useAct } from './useAct';

export function NameSheet({
  title,
  action,
  start,
  save,
  onDone,
  onClose,
}: {
  title: string;
  action: string;
  start: string;
  save: (name: string) => Promise<Result<unknown>>;
  onDone: (name: string) => void;
  onClose: () => void;
}) {
  const { t } = useUi();
  const [name, setName] = useState(start);
  const { busy, error, setError, act } = useAct();
  const submit = () => {
    const clean = name.trim();
    if (!isRealName(clean)) return setError(t('family.error.bad_name'));
    void act(
      () => save(clean),
      () => onDone(clean),
    );
  };
  return (
    <BottomSheet
      visible
      onClose={onClose}
      title={title}
      footer={<Button label={action} block loading={busy} onPress={submit} />}
    >
      <TextField
        label={t('family.nameLabel')}
        value={name}
        onChangeText={setName}
        maxLength={60}
        error={error}
        onSubmitEditing={submit}
      />
    </BottomSheet>
  );
}
