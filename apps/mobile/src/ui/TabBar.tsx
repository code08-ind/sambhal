// Floating tab bar (06_DESIGN_DOC.md section 5.2): an ink pill with four tabs, the active one a white
// pill with icon and label, and a separate round brand-gradient Add button to its right. Simple Mode
// has three tabs (Home, My things, Help), always labelled, and adds from a big button on Home.
import { CalendarDays, House, Layers, type LucideIcon, Package, Phone, Plus, Users } from './icons';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useState } from 'react';
import { type LayoutRectangle, Pressable, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  withTiming,
} from 'react-native-reanimated';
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

const BAR = { height: 60, gap: 10 };

/** Room to leave under a tab's content, so its end is never behind the bar or the phone's buttons */
export function useTabBarSpace(): number {
  return useSafeAreaInsets().bottom + BAR.gap + BAR.height + 20;
}

export function TabBar({ state, emitter, navigateToTab, onAdd }: TabBarProps) {
  const { t, simple, language } = useUi();
  const tabs = simple ? simpleTabs : standardTabs;
  const { palette, name } = useTheme();
  const insets = useSafeAreaInsets();
  // Narrow phones: a tighter pill, or the last tab slides under Add. On the very smallest, no label.
  const { width: wide } = useWindowDimensions();
  const narrow = wide < 350 && !simple;
  const tight = wide < 390 && !simple;
  // The white pill slides to the tab that is picked, once the tabs' places are known
  const still = useReducedMotion();
  const [places, setPlaces] = useState<Record<string, LayoutRectangle>>({});
  const place = places[state.routes[state.index]?.key ?? ''];
  const [left, width] = [place?.x ?? 0, place?.width ?? 0];
  const pill = useAnimatedStyle(() => {
    const how = { duration: still ? 0 : 240, easing: Easing.out(Easing.cubic) };
    return { left: withTiming(left, how), width: withTiming(width, how) };
  }, [left, width, still]);
  const gradient = name !== 'highContrast'; // section 2.3: no gradients in high contrast

  return (
    <>
      {/* Behind the phone's own buttons, so the page doesn't show through them */}
      <View
        pointerEvents="none"
        className="absolute inset-x-0 bottom-0 bg-canvas"
        style={{ height: insets.bottom }}
      />
      <View
        pointerEvents="box-none"
        className="absolute inset-x-4 flex-row items-center gap-3"
        style={{ bottom: insets.bottom + BAR.gap }}
      >
        <View
          accessibilityRole="tablist"
          accessibilityLabel={t('tabs.label')}
          className="h-[60px] flex-1 flex-row items-center justify-between rounded-xl bg-tabbar px-2 shadow-2"
        >
          {place ? (
            <Animated.View
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  top: place.y,
                  height: place.height,
                  borderRadius: 999,
                  backgroundColor: palette.tabbarActive,
                },
                pill,
              ]}
            />
          ) : null}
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
                onLayout={(e) => {
                  const { layout } = e.nativeEvent;
                  setPlaces((p) => ({ ...p, [route.key]: layout }));
                }}
                className={`${simple ? 'h-12' : 'h-11'} min-w-11 flex-row items-center justify-center rounded-pill ${tight ? 'gap-1.5' : 'gap-2'} ${focused ? `${tight ? 'px-3' : 'px-4'} ${place ? '' : 'bg-tabbar-active'}` : tight ? '' : 'px-2'}`}
              >
                <Icon
                  size={22}
                  strokeWidth={1.75}
                  color={focused ? palette.onTabbarActive : palette.onTabbar}
                  opacity={focused ? 1 : 0.7}
                />
                {(focused && !narrow) || simple ? (
                  <Text
                    variant="label"
                    maxFontSizeMultiplier={tight ? 1 : 1.2}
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
            className="h-[52px] w-[52px] items-center justify-center rounded-pill shadow-2 active:scale-[0.97]"
            style={gradient ? null : { backgroundColor: palette.primary }}
          >
            {gradient ? (
              <Svg width={52} height={52} style={{ position: 'absolute' }}>
                <Defs>
                  <LinearGradient id="add" x1="0" y1="0" x2="1" y2="1">
                    <Stop offset="0" stopColor={brandGradient.start} />
                    <Stop offset="1" stopColor={brandGradient.end} />
                  </LinearGradient>
                </Defs>
                <Circle cx={26} cy={26} r={26} fill="url(#add)" />
              </Svg>
            ) : null}
            {/* Wrapped so it paints above the gradient on the web too (absolute elements paint on top there) */}
            <View>
              <Plus
                size={24}
                strokeWidth={2}
                color={gradient ? brandGradient.text : palette.onPrimary}
              />
            </View>
          </Pressable>
        )}
      </View>
    </>
  );
}
