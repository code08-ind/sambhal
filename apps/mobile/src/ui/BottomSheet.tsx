import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, View } from 'react-native';
import Animated, { Easing, SlideInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { OnCardProvider } from './onCard';
import { IconButton } from './IconButton';
import { X } from './icons';
import { Text } from './Text';
import { useUi } from './useUi';

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** Right of the title, e.g. "Reset" (otherwise a close button) */
  headerAction?: ReactNode;
  /** Pinned under the scrolling content, e.g. "Show 6 items" */
  footer?: ReactNode;
  /** A round picture above the title */
  badge?: ReactNode;
  children: ReactNode;
}

/**
 * Bottom sheet (06_DESIGN_DOC.md section 5.9): dimmed backdrop, 32 dp top corners, grab handle,
 * title, scrolling content. Closes on the backdrop, the close button or the system Back.
 */
export function BottomSheet({
  visible,
  onClose,
  title,
  headerAction,
  footer,
  badge,
  children,
}: BottomSheetProps) {
  const { t } = useUi();
  const { name, vars } = useTheme();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {/* A modal is drawn outside the app's tree on the web, so it needs the theme's colours itself */}
      {/* and the keyboard would cover its foot */}
      <KeyboardAvoidingView
        behavior="padding"
        style={[vars, { flex: 1, justifyContent: 'flex-end' }]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          className="absolute inset-0 bg-black/40"
        />
        <Animated.View
          entering={still ? undefined : SlideInDown.duration(280).easing(Easing.out(Easing.cubic))}
          style={{ maxHeight: '90%' }}
        >
          <View
            accessibilityViewIsModal
            className={`max-h-full rounded-t-xl bg-surface ${name === 'highContrast' ? 'border-x border-t border-ink-900' : ''}`}
            style={{ paddingBottom: Math.max(insets.bottom, 16) }}
          >
            <View className="items-center pt-3">
              <View className="h-1 w-10 rounded-pill bg-line" />
            </View>
            {title || !headerAction ? (
              <View
                className={`flex-row justify-between gap-3 px-4 pb-2 pt-3 ${badge ? 'items-start' : 'items-center'}`}
              >
                <View className="flex-1 gap-3">
                  {badge}
                  <Text accessibilityRole="header" variant="headline">
                    {title}
                  </Text>
                </View>
                {headerAction ?? (
                  <IconButton icon={X} label={t('common.close')} onPress={onClose} />
                )}
              </View>
            ) : (
              <View className="h-4" />
            )}
            <ScrollView contentContainerClassName="px-4 pb-4" keyboardShouldPersistTaps="handled">
              <OnCardProvider value={true}>{children}</OnCardProvider>
            </ScrollView>
            {footer ? <View className="px-4 pt-2">{footer}</View> : null}
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
