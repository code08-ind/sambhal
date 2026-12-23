import { router } from 'expo-router';
import { Settings } from '@/ui/icons';
import type { ReactElement, ReactNode } from 'react';
import { FlatList, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { IconButton, ScreenHeader, useTabBarSpace, useUi } from '@/ui';

function Header({ title, actions }: { title: string; actions?: ReactNode }) {
  const { t } = useUi();
  return (
    <ScreenHeader
      title={title}
      actions={
        actions ?? (
          <IconButton
            icon={Settings}
            label={t('settings.open')}
            onPress={() => router.push('/settings')}
          />
        )
      }
    />
  );
}

/** Layout shared by the four tabs: 16 dp sides, room for the floating tab bar (section 4.1) */
export function TabScreen({
  title,
  actions,
  children,
}: {
  title: string;
  /** Header buttons; Settings when not given */
  actions?: ReactNode;
  children: ReactNode;
}) {
  const space = useTabBarSpace();
  return (
    <SafeAreaView edges={['top']} className="flex-1">
      <ScrollView contentContainerClassName="px-4" contentContainerStyle={{ paddingBottom: space }}>
        <Header title={title} actions={actions} />
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

/** The same with a long list: only the rows near the screen are drawn (NFR-1, 500 things) */
export function TabList<T>({
  title,
  actions,
  above,
  below,
  rows,
  keyOf,
  renderRow,
}: {
  title: string;
  actions?: ReactNode;
  above: ReactNode;
  below: ReactNode;
  rows: readonly T[];
  keyOf: (row: T) => string;
  renderRow: (row: T) => ReactElement;
}) {
  const space = useTabBarSpace();
  return (
    <SafeAreaView edges={['top']} className="flex-1">
      <FlatList
        data={rows}
        keyExtractor={keyOf}
        renderItem={({ item }) => renderRow(item)}
        initialNumToRender={12}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: space }}
        ListHeaderComponent={
          <>
            <Header title={title} actions={actions} />
            {above}
          </>
        }
        ListFooterComponent={<>{below}</>}
      />
    </SafeAreaView>
  );
}
