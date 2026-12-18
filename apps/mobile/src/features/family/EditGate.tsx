// In front of every form that changes an item or a renewal: a family viewer who gets here by a link or
// a notification sees why they can't, instead of a form whose Save the server would refuse.
import { eq } from 'drizzle-orm';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { db } from '@/db/client';
import { items, renewals } from '@/db/schema';
import { goBack } from '@/lib/nav';
import { IconButton, Text, useUi } from '@/ui';
import { ArrowLeft } from '@/ui/icons';
import { useFamily } from './useFamily';

export function EditGate({
  kind,
  id,
  children,
}: {
  kind: 'item' | 'renewal';
  id: string;
  children: ReactNode;
}) {
  const { t } = useUi();
  const { canEdit } = useFamily();
  const [vault] = useState(() => {
    const table = kind === 'item' ? items : renewals;
    return db.select({ v: table.vault_id }).from(table).where(eq(table.id, id)).get()?.v;
  });
  if (!vault || canEdit(vault)) return children; // the form says when there is no such thing
  return (
    <SafeAreaView className="flex-1 px-5">
      <View className="pt-4">
        <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
      </View>
      <Text variant="bodyL" className="mt-8">
        {t('family.viewOnly')}
      </Text>
    </SafeAreaView>
  );
}
