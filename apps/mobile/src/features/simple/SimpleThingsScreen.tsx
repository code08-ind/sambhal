// My things in Simple Mode (Designs/Simple Mode - My things), and the same list to pick from after
// "Something broke" (opens the claim for that thing).
import { goBack } from '@/lib/nav';
import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAddSheet } from '@/features/capture/actions';
import { applyFilters, noFilters } from '@/features/items/model';
import { useFamily } from '@/features/family/useFamily';
import { useItems } from '@/features/items/useItems';
import { IconButton, Text, useTabBarSpace, useUi } from '@/ui';
import { ArrowLeft, Camera } from '@/ui/icons';
import { BigButton } from './BigButton';
import { ThingRow } from './ThingRow';

function Things({ onPick, editable }: { onPick: (id: string) => void; editable?: boolean }) {
  const { t } = useUi();
  const { items } = useItems();
  const { canEdit } = useFamily();
  const list = applyFilters(
    items.filter((i) => !i.inactive && (!editable || canEdit(i.vault_id))),
    noFilters,
  );
  return (
    <>
      {list.length ? (
        list.map((i) => <ThingRow key={i.id} item={i} onPress={() => onPick(i.id)} />)
      ) : (
        <Text variant="bodyL" tone="ink-600">
          {t('simple.empty')}
        </Text>
      )}
      <BigButton
        brand
        centred
        icon={Camera}
        label={t('simple.addBill')}
        onPress={() => useAddSheet.getState().show()}
      />
    </>
  );
}

export function SimpleThingsScreen() {
  const space = useTabBarSpace();
  const { t } = useUi();
  return (
    <SafeAreaView edges={['top']} className="flex-1">
      <ScrollView
        contentContainerClassName="gap-3 px-4"
        contentContainerStyle={{ paddingBottom: space }}
      >
        <Text accessibilityRole="header" variant="display" className="pb-2 pt-4">
          {t('simple.things')}
        </Text>
        <Things onPick={(id) => router.push({ pathname: '/items/[id]', params: { id } })} />
      </ScrollView>
    </SafeAreaView>
  );
}

export function WhatBrokeScreen() {
  const { t } = useUi();
  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-3 px-4 pb-10">
        <View className="flex-row items-center gap-4 pb-2 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="title" className="flex-1">
            {t('help.brokeTitle')}
          </Text>
        </View>
        <Things
          editable
          onPick={(id) => router.push({ pathname: '/items/[id]/claim', params: { id } })}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
