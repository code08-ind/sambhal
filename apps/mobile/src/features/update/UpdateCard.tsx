// "Update available" card at the top of Settings, and its What's new sheet (FR-SET-7)
import { useState } from 'react';
import { View } from 'react-native';
import { BottomSheet, Button, GradientCard, Text, toast, useUi, useLarge } from '@/ui';
import { Download } from '@/ui/icons';
import { currentVersion, openStore, updateState, useUpdate } from './update';

export function UpdateCard() {
  const { t, language } = useUi();
  const large = useLarge();
  const release = useUpdate((s) => s.release);
  const [open, setOpen] = useState(false);
  if (!release || updateState(release) === 'none') return null;
  const notes = (language === 'hi' ? release.notesHi : release.notesEn) || release.notesEn;
  const update = async () => {
    setOpen(false);
    if (!(await openStore(release))) toast({ message: t('update.cantOpen'), problem: true });
  };
  return (
    <>
      <GradientCard className={large ? 'gap-4' : 'flex-row items-center gap-4'}>
        <Download size={26} color="#FFFFFF" strokeWidth={1.75} />
        <View className={large ? '' : 'flex-1'}>
          <Text variant="headline" tone="on-brand">
            {t('update.available')}
          </Text>
          <Text variant="body" tone="on-brand">
            {t('update.versions', { latest: release.latest, current: currentVersion() })}
          </Text>
        </View>
        <Button label={t('update.update')} variant="secondary" onPress={() => setOpen(true)} />
      </GradientCard>
      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={t('update.whatsNew', { version: release.latest })}
        footer={
          <View className="gap-2">
            <Button label={t('update.now')} block onPress={() => void update()} />
            <Button
              label={t('update.later')}
              variant="ghost"
              block
              onPress={() => setOpen(false)}
            />
          </View>
        }
      >
        {notes
          .split('\n')
          .filter((l) => l.trim())
          .map((l, i) => (
            <Text key={i} variant="body" className="py-1">
              {`• ${l.replace(/^[-•*]\s*/, '')}`}
            </Text>
          ))}
      </BottomSheet>
    </>
  );
}
