import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { useTheme } from '@/theme/ThemeProvider';
import { CircleCheck, TriangleAlert, X } from './icons';
import { Text } from './Text';
import { useUi } from './useUi';

export interface ToastMessage {
  message: string;
  /** Something didn't work: a warning sign, not the green check */
  problem?: boolean;
  action?: { label: string; onPress: () => void };
}

export const useToast = create<{
  toast: ToastMessage | null;
  show: (t: ToastMessage) => void;
  hide: () => void;
}>((set) => ({ toast: null, show: (toast) => set({ toast }), hide: () => set({ toast: null }) }));

/** Shows a toast from anywhere: `toast({ message: 'Saved.' })` */
export const toast = (t: ToastMessage) => useToast.getState().show(t);

const SHOW_MS = 4000; // it lies over the top of the screen, so not for long

/** Toast at the top (06_DESIGN_DOC.md section 5.10): ink, check, message, optional action, close. Announced to screen readers. */
export function ToastHost() {
  const { t } = useUi();
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const { toast: current, hide } = useToast();

  useEffect(() => {
    if (!current) return;
    const id = setTimeout(hide, current.action ? SHOW_MS * 2 : SHOW_MS);
    return () => clearTimeout(id);
  }, [current, hide]);

  const still = useReducedMotion();
  if (!current) return null;
  return (
    <Animated.View
      entering={still ? undefined : FadeInUp.duration(220)}
      exiting={still ? undefined : FadeOutUp.duration(160)}
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        paddingHorizontal: 16,
        top: insets.top + 8,
      }}
    >
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        className="flex-row items-center gap-3 rounded-lg bg-tabbar py-3 pl-4 pr-2"
        style={{ boxShadow: '0 8px 24px rgba(17,18,20,0.18)' }}
      >
        {current.problem ? (
          <TriangleAlert size={22} color={palette.expiringDot} />
        ) : (
          <CircleCheck size={22} color={palette.coveredDot} />
        )}
        <View className="flex-1">
          <Text variant="body" style={{ color: palette.onTabbar }}>
            {current.message}
          </Text>
          {current.action ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                hide();
                current.action?.onPress();
              }}
              className="min-h-9 justify-center self-start"
            >
              <Text
                variant="label"
                weight="600"
                style={{ color: palette.onTabbar, textDecorationLine: 'underline' }}
              >
                {current.action.label}
              </Text>
            </Pressable>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={hide}
          className="h-11 w-11 items-center justify-center"
        >
          <X size={20} color={palette.onTabbar} />
        </Pressable>
      </View>
    </Animated.View>
  );
}
