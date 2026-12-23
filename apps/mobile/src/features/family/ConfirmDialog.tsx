// A question before something that is hard to undo (Designs/Family - Leave vault)
import type { ReactNode } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Text, useUi, useLarge } from '@/ui';
import type { LucideIcon } from '@/ui/icons';

export function ConfirmDialog({
  icon: Icon,
  title,
  body,
  action,
  onConfirm,
  onClose,
  busy,
  error,
  calm,
  cancel,
  children,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  /** Left out: there is nothing to confirm, only Close */
  action?: string;
  onConfirm?: () => void;
  onClose: () => void;
  busy?: boolean;
  error?: string | null;
  /** Not a removal: green instead of red */
  calm?: boolean;
  /** The other button's words, when "Cancel" isn't right */
  cancel?: string;
  /** Under the text: something to look at before answering */
  children?: ReactNode;
}) {
  const { t } = useUi();
  const large = useLarge();
  const { palette, vars } = useTheme();
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={vars} className="flex-1 items-center justify-center px-4">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          className="absolute inset-0 bg-black/40"
        />
        <View accessibilityViewIsModal className="w-full gap-4 rounded-xl bg-surface p-6">
          <View
            className={`h-12 w-12 items-center justify-center rounded-pill ${calm ? 'bg-brand-50' : 'bg-expired-50'}`}
          >
            <Icon
              size={24}
              color={calm ? palette.brand700 : palette.expired700}
              strokeWidth={1.75}
            />
          </View>
          <Text accessibilityRole="header" variant="title">
            {title}
          </Text>
          <Text variant="body" tone="ink-600">
            {body}
          </Text>
          {children}
          {error ? (
            <Text variant="body" tone="expired-700" accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          {/* Longer words side by side would wrap, and the two would differ in height */}
          <View className={large ? 'flex-col-reverse gap-3' : 'flex-row gap-3'}>
            <View className={large ? '' : 'flex-1'}>
              <Button
                label={cancel ?? (action ? t('common.cancel') : t('common.close'))}
                variant="secondary"
                block
                onPress={onClose}
              />
            </View>
            {action ? (
              <View className={large ? '' : 'flex-1'}>
                <Button
                  label={action}
                  variant={calm ? 'primary' : 'remove'}
                  block
                  loading={busy}
                  onPress={onConfirm}
                />
              </View>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}
