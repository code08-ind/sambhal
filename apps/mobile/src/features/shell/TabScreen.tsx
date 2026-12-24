import { router } from 'expo-router';
import { Settings } from '@/ui/icons';
import type { ReactElement, ReactNode } from 'react';
import { Animated, type FlatList, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { IconButton, ShrinkHeader, Text, useShrinkHeader, useTabBarSpace, useUi } from '@/ui';

/** Rows drawn at once. A longer list draws the rest while it scrolls. */
const AT_ONCE = 12;

/** Its own types want every row to hold animated values */
const List = Animated.FlatList as unknown as typeof FlatList;

type Shrink = ReturnType<typeof useShrinkHeader>;

function Header({
  title,
  actions,
  header,
}: {
  title: string;
  actions?: ReactNode;
  header: Shrink;
}) {
  const { t } = useUi();
  return (
    <ShrinkHeader
      header={header}
      title={
        <Text accessibilityRole="header" variant="display">
          {title}
        </Text>
      }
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
  const header = useShrinkHeader();
  return (
    <SafeAreaView edges={['top']} className="flex-1">
      <View className="flex-1">
        <Header title={title} actions={actions} header={header} />
        <Animated.ScrollView
          onScroll={header.onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: header.height,
            paddingBottom: space,
          }}
        >
          {children}
        </Animated.ScrollView>
      </View>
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
  const header = useShrinkHeader();
  return (
    <SafeAreaView edges={['top']} className="flex-1">
      <View className="flex-1">
        <Header title={title} actions={actions} header={header} />
        <List
          data={rows}
          keyExtractor={keyOf}
          renderItem={({ item }) => renderRow(item)}
          initialNumToRender={AT_ONCE}
          onScroll={header.onScroll}
          scrollEventThrottle={16}
          // Android's default takes rows off the screen and puts them back while it scrolls, and their
          // drawings (icons) are made again each time: that is a jerk for each row
          removeClippedSubviews={false}
          // A few rows at a time, well before they are needed, so drawing never holds up the finger
          maxToRenderPerBatch={5}
          updateCellsBatchingPeriod={30}
          windowSize={13}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: header.height,
            paddingBottom: space,
          }}
          ListHeaderComponent={<>{above}</>}
          ListFooterComponent={<>{below}</>}
        />
      </View>
    </SafeAreaView>
  );
}
