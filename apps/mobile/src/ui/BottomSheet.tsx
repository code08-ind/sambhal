import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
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
  children,
}: BottomSheetProps) {
  const { t } = useUi();
  const { name, vars } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {/* A modal is drawn outside the app's tree on the web, so it needs the theme's colours itself */}
      <View style={vars} className="flex-1 justify-end">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          className="absolute inset-0 bg-black/40"
        />
        <View
          accessibilityViewIsModal
          className={`max-h-[90%] rounded-t-xl bg-surface ${name === 'highContrast' ? 'border-x border-t border-ink-900' : ''}`}
          style={{ paddingBottom: Math.max(insets.bottom, 16) }}
        >
          <View className="items-center pt-3">
            <View className="h-1 w-10 rounded-pill bg-line" />
          </View>
          <View className="flex-row items-center justify-between gap-3 px-5 pb-2 pt-4">
            <Text accessibilityRole="header" variant="headline" className="flex-1">
              {title}
            </Text>
            {headerAction ?? <IconButton icon={X} label={t('common.close')} onPress={onClose} />}
          </View>
          <ScrollView contentContainerClassName="px-5 pb-4" keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ? <View className="px-5 pt-2">{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}
