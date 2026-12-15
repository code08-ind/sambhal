// Top of Check details: the scanned page or photo, or a card for a PDF; and, when a photo couldn't
// be read, the "too blurry" card (Designs/Upload error) with Retake and Type details instead.
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Text, useUi } from '@/ui';
import { FileText, ImageOff } from '@/ui/icons';
import type { CaptureDraft } from './draft';
import { openFile } from './native';

export function BillPreview({ draft, onRetake }: { draft: CaptureDraft; onRetake: () => void }) {
  const { t } = useUi();
  const { palette } = useTheme();
  const [typing, setTyping] = useState(false);

  const { fileUri } = draft;

  // A forwarded message with no file: show its words
  if (fileUri === null) {
    return (
      <View className="gap-2 rounded-lg bg-surface p-4">
        <Text variant="label" tone="ink-600">
          {t('forwarding.message')}
        </Text>
        <Text variant="body" selectable numberOfLines={12}>
          {draft.text}
        </Text>
      </View>
    );
  }

  if (draft.read === 'nothing' && !typing) {
    return (
      <View
        className="items-center gap-3 rounded-lg border-2 border-expired-dot bg-expired-50 p-5"
        accessibilityRole="alert"
      >
        <View className="h-14 w-14 items-center justify-center rounded-pill bg-surface">
          <ImageOff size={26} color={palette.expired700} />
        </View>
        <Text variant="headline" tone="expired-700" className="text-center">
          {t('review.blurryTitle')}
        </Text>
        <Text variant="body" tone="expired-700" className="text-center">
          {t('review.blurryBody')}
        </Text>
        <View className="mt-2 w-full flex-row flex-wrap gap-3">
          <View className="flex-1">
            <Button
              label={draft.source === 'scan' ? t('review.retake') : t('review.pickAgain')}
              size="M"
              block
              onPress={onRetake}
            />
          </View>
          <View className="flex-1">
            <Button
              label={t('review.typeInstead')}
              size="M"
              variant="secondary"
              block
              onPress={() => setTyping(true)}
            />
          </View>
        </View>
      </View>
    );
  }

  if (draft.previewUri) {
    return (
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={t('review.preview')}
        accessibilityHint={t('review.open')}
        onPress={() => void openFile(fileUri)}
        className="h-44 overflow-hidden rounded-lg bg-surface-2"
      >
        <Image
          accessibilityIgnoresInvertColors
          source={{ uri: draft.previewUri }}
          contentFit="cover"
          style={{ width: '100%', height: '100%' }}
        />
      </Pressable>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${draft.name}, ${t('review.pages', { count: draft.pages })}`}
      accessibilityHint={t('review.open')}
      onPress={() => void openFile(fileUri)}
      className="flex-row items-center gap-4 rounded-lg bg-surface p-4"
    >
      <View className="h-14 w-14 items-center justify-center rounded-md bg-expired-50">
        <FileText size={26} color={palette.expired700} />
      </View>
      <View className="flex-1">
        <Text variant="title" numberOfLines={1}>
          {draft.name}
        </Text>
        <Text variant="body" tone="ink-600">
          {`PDF · ${t('review.pages', { count: draft.pages })}`}
        </Text>
      </View>
      <Text variant="label" weight="600" tone="brand-600">
        {t('review.open')}
      </Text>
    </Pressable>
  );
}
