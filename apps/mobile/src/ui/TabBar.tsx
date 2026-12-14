// Floating tab bar (06_DESIGN_DOC.md section 5.2): an ink pill with four tabs, the active one a white
// pill with icon and label, and a separate round brand-gradient Add button to its right.
// Simple Mode's three-tab bar comes with the Simple Mode screens (MVP step 6).
import { CalendarDays, House, type LucideIcon, Package, Plus, Users } from './icons';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { brandGradient } from '@sambhal/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { Text } from './Text';
import { useUi } from './useUi';

export const TAB_ROUTES = ['home', 'items', 'calendar', 'family'] as const;
export type TabRoute = (typeof TAB_ROUTES)[number];

const icons: Record<TabRoute, LucideIcon> = {
  home: House,
  items: Package,
  calendar: CalendarDays,
  family: Users,
};

/** The parts of React Navigation's tab bar props this bar uses */
export interface TabBarProps {
  state: { index: number; routes: { key: string; name: string }[] };
  navigation: {
    navigate: (name: string) => void;
    emit: (event: { type: 'tabPress'; target: string; canPreventDefault: true }) => {
      defaultPrevented: boolean;
    };
  };
  onAdd?: () => void;
}

export function TabBar({ state, navigation, onAdd }: TabBarProps) {
  const { t } = useUi();
  const { palette, name } = useTheme();
  const insets = useSafeAreaInsets();
  const gradient = name !== 'highContrast'; // section 2.3: no gradients in high contrast

  return (
    <View
      pointerEvents="box-none"
      className="absolute inset-x-4 flex-row items-center gap-3"
      style={{ bottom: insets.bottom + 16 }}
    >
      <View
        accessibilityRole="tablist"
        accessibilityLabel={t('tabs.label')}
        className="h-[72px] flex-1 flex-row items-center justify-between rounded-xl bg-tabbar px-3 shadow-2"
      >
        {state.routes.map((route, i) => {
          if (!(TAB_ROUTES as readonly string[]).includes(route.name)) return null;
          const tab = route.name as TabRoute;
          const Icon = icons[tab];
          const focused = state.index === i;
          const label = t(`tabs.${tab}`);
          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
          };
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: focused }}
              onPress={onPress}
              className={`h-12 min-w-12 flex-row items-center justify-center gap-2 rounded-pill ${focused ? 'bg-tabbar-active px-4' : 'px-2'}`}
            >
              <Icon
                size={24}
                strokeWidth={1.75}
                color={focused ? palette.onTabbarActive : palette.onTabbar}
                opacity={focused ? 1 : 0.7}
              />
              {focused ? (
                <Text
                  variant="label"
                  tone="ink-900"
                  style={{ color: palette.onTabbarActive }}
                  numberOfLines={1}
                >
                  {label}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('tabs.add')}
        onPress={onAdd}
        className="h-14 w-14 items-center justify-center rounded-pill shadow-2 active:scale-[0.97]"
        style={gradient ? null : { backgroundColor: palette.primary }}
      >
        {gradient ? (
          <Svg width={56} height={56} style={{ position: 'absolute' }}>
            <Defs>
              <LinearGradient id="add" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={brandGradient.start} />
                <Stop offset="1" stopColor={brandGradient.end} />
              </LinearGradient>
            </Defs>
            <Circle cx={28} cy={28} r={28} fill="url(#add)" />
          </Svg>
        ) : null}
        {/* Wrapped so it paints above the gradient on the web too (absolute elements paint on top there) */}
        <View>
          <Plus
            size={28}
            strokeWidth={2}
            color={gradient ? brandGradient.text : palette.onPrimary}
          />
        </View>
      </Pressable>
    </View>
  );
}
