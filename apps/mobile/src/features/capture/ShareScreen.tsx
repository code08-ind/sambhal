// Save to Sambhal (Designs/Share to Sambhal; FR-CAP-3): a bill shared from another app becomes a new
// item (via Check details) or joins an item that exists. "Renewal document" comes with renewals
// (step 4); the vault is chosen on Check details.
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { db } from '@/db/client';
import { useFamily } from '@/features/family/useFamily';
import { useItems } from '@/features/items/useItems';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Chip, ChipRow, IconButton, Text, toast, useUi } from '@/ui';
import { FileText, ShieldCheck, X } from '@/ui/icons';
import { currentVault } from './actions';
import { useIncomingFile } from './CaptureHost';
import { attachToItem, captureFile, useCapture, FileTooLargeError } from './draft';

export function ShareScreen() {
  const { t } = useUi();
  const { palette } = useTheme();
  const { file, clear } = useIncomingFile();
  const { items } = useItems();
  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [itemId, setItemId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { canEdit } = useFamily();
  const active = items.filter((i) => !i.inactive && canEdit(i.vault_id));

  const done = () => {
    clear?.();
    useIncomingFile.setState({ file: null, clear: null });
  };
  const close = () => {
    done();
    if (router.canGoBack()) router.back();
    else router.replace('/items');
  };

  async function save() {
    if (!file || file === 'unsupported') return;
    const target = mode === 'existing' ? active.find((i) => i.id === itemId) : undefined;
    const vault = target?.vault_id ?? currentVault();
    if (!vault) return setError(t('capture.notReady'));
    setBusy(true);
    try {
      const draft = await captureFile(db, vault, file, 'share');
      if (target && !draft.duplicate) {
        attachToItem(db, draft, vault, target.id);
        done();
        toast({ message: t('toast.added', { name: target.name }) });
        router.replace({ pathname: '/items/[id]', params: { id: target.id } });
        return;
      }
      useCapture.getState().set(draft);
      done();
      router.replace('/capture/review');
    } catch (e) {
      setBusy(false);
      setError(t(e instanceof FileTooLargeError ? 'capture.tooLarge' : 'capture.fileFailed'));
    }
  }

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-6">
        <View className="flex-row items-center gap-3 pt-4">
          <View className="h-12 w-12 items-center justify-center rounded-md bg-brand-end">
            <ShieldCheck size={24} color="#FFFFFF" />
          </View>
          <Text accessibilityRole="header" variant="title" className="flex-1">
            {t('share.title')}
          </Text>
          <IconButton icon={X} label={t('common.close')} onPress={close} />
        </View>

        {!file || file === 'unsupported' ? (
          <Text variant="bodyL">{t('share.nothing')}</Text>
        ) : (
          <>
            <View className="flex-row items-center gap-4 rounded-lg bg-surface p-4">
              <View className="h-11 w-11 items-center justify-center rounded-md bg-expired-50">
                <FileText size={26} color={palette.expired700} />
              </View>
              <Text
                variant="headline"
                className="min-w-0 flex-1"
                numberOfLines={2}
                ellipsizeMode="middle"
                // A file's name is one long word
                style={Platform.OS === 'web' ? ({ overflowWrap: 'anywhere' } as object) : null}
              >
                {file.name}
              </Text>
            </View>

            <ChipRow>
              <Chip
                role="radio"
                label={t('share.newItem')}
                selected={mode === 'new'}
                onPress={() => setMode('new')}
              />
              {active.length ? (
                <Chip
                  role="radio"
                  label={t('share.existing')}
                  selected={mode === 'existing'}
                  onPress={() => setMode('existing')}
                />
              ) : null}
            </ChipRow>

            {mode === 'existing' ? (
              <View
                className="gap-2"
                accessibilityRole="radiogroup"
                accessibilityLabel={t('share.pickItem')}
              >
                <Text variant="label" tone="ink-600">
                  {t('share.pickItem')}
                </Text>
                {active.map((i) => {
                  const on = itemId === i.id;
                  return (
                    <Pressable
                      key={i.id}
                      accessibilityRole="radio"
                      accessibilityLabel={i.name}
                      accessibilityState={{ checked: on }}
                      onPress={() => setItemId(i.id)}
                      className={`min-h-14 flex-row items-center gap-3 rounded-md border-2 bg-surface px-4 ${on ? 'border-brand-600' : 'border-transparent'}`}
                    >
                      <Text variant="body" className="flex-1">
                        {i.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {error ? (
              <Text variant="body" tone="expired-700" accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
          </>
        )}
      </ScrollView>
      {file && file !== 'unsupported' ? (
        <View className="px-4 pb-2 pt-3">
          {busy ? (
            <View
              className="min-h-14 flex-row items-center justify-center gap-3"
              accessibilityLiveRegion="polite"
            >
              <ActivityIndicator />
              <Text variant="body">{t('capture.reading')}</Text>
            </View>
          ) : (
            <Button
              label={mode === 'existing' ? t('share.add') : t('share.save')}
              block
              disabled={mode === 'existing' && !itemId}
              onPress={() => void save()}
            />
          )}
        </View>
      ) : null}
    </SafeAreaView>
  );
}
