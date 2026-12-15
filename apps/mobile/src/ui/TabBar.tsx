// Floating tab bar (06_DESIGN_DOC.md section 5.2): an ink pill with four tabs, the active one a white
// pill with icon and label, and a separate round brand-gradient Add button to its right. Simple Mode
// has three tabs (Home, My things, Help), always labelled, and adds from a big button on Home.
import { CalendarDays, House, Layers, type LucideIcon, Package, Phone, Plus, Users } from './icons';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { brandGradient } from '@sambhal/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { Text } from './Text';
import { textStyle } from './typography';
import { useUi } from './useUi';

interface Tab {
  icon: LucideIcon;
  label:
    'tabs.home' | 'tabs.items' | 'tabs.calendar' | 'tabs.family' | 'simple.things' | 'simple.help';
}
const standardTabs: Record<string, Tab> = {
  home: { icon: House, label: 'tabs.home' },
  items: { icon: Package, label: 'tabs.items' },
  calendar: { icon: CalendarDays, label: 'tabs.calendar' },
  family: { icon: Users, label: 'tabs.family' },
};
const simpleTabs: Record<string, Tab> = {
  home: { icon: House, label: 'tabs.home' },
  items: { icon: Layers, label: 'simple.things' },
  help: { icon: Phone, label: 'simple.help' },
};

/** The parts of Expo Router's tab bar props this bar uses (its own types, so an upgrade that changes them fails the type check) */
export type TabBarProps = Pick<BottomTabBarProps, 'navigateToTab'> & {
  state: Pick<BottomTabBarProps['state'], 'index'> & { routes: { key: string; name: string }[] };
  emitter: Pick<BottomTabBarProps['emitter'], 'emit'>;
  onAdd?: () => void;
};

export function TabBar({ state, emitter, navigateToTab, onAdd }: TabBarProps) {
  const { t, simple, language } = useUi();
  const tabs = simple ? simpleTabs : standardTabs;
  const { palette, name } = useTheme();
  const insets = useSafeAreaInsets();
  // On very narrow phones the active tab shows only its icon, or the last one slides under Add
  const narrow = useWindowDimensions().width < 360 && !simple;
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
          const tab = tabs[route.name];
          if (!tab) return null; // not in this mode's bar
          const Icon = tab.icon;
          const focused = state.index === i;
          const label = t(tab.label);
          const onPress = () => {
            const event = emitter.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: focused }}
              onPress={onPress}
              className={`${simple ? 'h-14' : 'h-12'} min-w-12 flex-row items-center justify-center gap-2 rounded-pill ${focused ? 'bg-tabbar-active px-4' : 'px-2'}`}
            >
              <Icon
                size={24}
                strokeWidth={1.75}
                color={focused ? palette.onTabbarActive : palette.onTabbar}
                opacity={focused ? 1 : 0.7}
              />
              {(focused && !narrow) || simple ? (
                <Text
                  variant="label"
                  maxFontSizeMultiplier={1.2}
                  // Standard size in both modes: three labels must fit side by side
                  style={[
                    textStyle('label', language, 'standard', '600', 0),
                    { color: focused ? palette.onTabbarActive : palette.onTabbar },
                  ]}
                  numberOfLines={1}
                >
                  {label}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {simple ? null : (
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
      )}
    </View>
  );
}
