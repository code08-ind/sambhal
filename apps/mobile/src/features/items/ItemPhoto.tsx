// The photo tile, the sheet to take or choose one, and the card on Add item and Edit item
// (Designs/Manual entry "Add photo", Designs/Edit item "Change photo").
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { BottomSheet, Button, Card, PhotoViewer, Text, useUi } from '@/ui';
import { Camera, Image as ImageIcon, Trash2 } from '@/ui/icons';
import { ActionRow } from './ItemActionsSheet';
import { ItemIcon } from './ItemIcon';
import type { Category } from './model';
import { type NewPhoto, pickItemPhoto } from './photo';

/** Fills its box. Says nothing to a screen reader: the item's name is always beside it. */
export function Photo({ uri }: { uri: string }) {
  return (
    <Image
      source={{ uri }}
      contentFit="cover"
      accessibilityIgnoresInvertColors
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: '100%', height: '100%' }}
    />
  );
}

export function PhotoSheet({
  visible,
  onClose,
  onPick,
  onRemove,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (photo: NewPhoto) => void;
  /** Left out when there is no photo */
  onRemove?: () => void;
}) {
  const { t } = useUi();
  const [failed, setFailed] = useState(false);
  const close = () => {
    setFailed(false);
    onClose();
  };
  const pick = async (from: 'camera' | 'library') => {
    setFailed(false);
    try {
      const photo = await pickItemPhoto(from);
      if (!photo) return; // cancelled
      onPick(photo);
      close();
    } catch {
      setFailed(true);
    }
  };
  return (
    <BottomSheet visible={visible} onClose={close} title={t('photo.title')}>
      <View className="gap-1">
        <ActionRow icon={Camera} label={t('photo.take')} onPress={() => void pick('camera')} />
        <ActionRow
          icon={ImageIcon}
          label={t('photo.choose')}
          onPress={() => void pick('library')}
        />
        {onRemove ? (
          <ActionRow
            icon={Trash2}
            label={t('photo.remove')}
            destructive
            onPress={() => {
              onRemove();
              close();
            }}
          />
        ) : null}
        {failed ? (
          <Text variant="body" tone="expired-700" accessibilityRole="alert" className="mt-2">
            {t('photo.failed')}
          </Text>
        ) : null}
      </View>
    </BottomSheet>
  );
}

export function PhotoField({
  uri,
  coming,
  name,
  category,
  onChange,
}: {
  uri: string | null;
  /** There is one, but it isn't on this phone yet */
  coming?: boolean;
  name: string;
  category: Category;
  /** Null: the photo was taken away */
  onChange: (photo: NewPhoto | null) => void;
}) {
  const { t } = useUi();
  const { name: theme, palette } = useTheme();
  const [open, setOpen] = useState(false);
  const [viewing, setViewing] = useState(false);
  const label = t(uri || coming ? 'photo.change' : 'photo.add');
  return (
    <>
      <Card className="flex-row items-center gap-4">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={uri ? t('photo.open') : t('photo.hint')}
          onPress={() => (uri ? setViewing(true) : setOpen(true))}
          className={`h-20 w-20 items-center justify-center overflow-hidden rounded-lg bg-surface-2 ${uri ? '' : 'border-2 border-dashed border-line-strong'}`}
        >
          {uri ? (
            <Photo uri={uri} />
          ) : (
            <ItemIcon
              name={name}
              category={category}
              size={30}
              color={theme === 'dark' ? palette.brand600 : palette.brand700}
            />
          )}
        </Pressable>
        <View className="flex-1 items-start gap-2">
          {uri || coming ? null : (
            <Text variant="body" tone="ink-600">
              {t('photo.hint')}
            </Text>
          )}
          <Button
            label={label}
            size="M"
            variant="secondary"
            icon={<Camera size={18} color={palette.brand700} strokeWidth={1.75} />}
            onPress={() => setOpen(true)}
          />
        </View>
      </Card>
      {uri ? (
        <PhotoViewer uri={uri} label={name} visible={viewing} onClose={() => setViewing(false)} />
      ) : null}
      <PhotoSheet
        visible={open}
        onClose={() => setOpen(false)}
        onPick={onChange}
        onRemove={uri || coming ? () => onChange(null) : undefined}
      />
    </>
  );
}
