// Warranty terms (Designs/Add warranty terms): a scan or PDF of the card, kept with the thing's papers,
// or the text, kept with its warranty.
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDataVersion, useToday } from '@/data/changes';
import { db } from '@/db/client';
import { useBackup } from '@/features/backup/store';
import {
  attachToItem,
  captureFile,
  captureScan,
  FileTooLargeError,
} from '@/features/capture/draft';
import { pickBillFile } from '@/features/capture/native';
import { getItem, setTerms } from '@/features/items/model';
import { goBack } from '@/lib/nav';
import { newId } from '@/sync/ids';
import { syncNow } from '@/sync/runner';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, IconButton, Text, TextField, toast, useUi } from '@/ui';
import { ArrowLeft, Camera, FileText, type LucideIcon } from '@/ui/icons';
import { termsCoverage } from './model';

/** coverages.terms_text on the server */
const MAX = 8000;

function Tile({
  icon: Icon,
  title,
  hint,
  disabled,
  onPress,
}: {
  icon: LucideIcon;
  title: string;
  hint: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${hint}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-32 flex-1 gap-3 rounded-lg bg-surface p-4 active:opacity-80 ${disabled ? 'opacity-50' : ''}`}
    >
      <Icon size={26} color={palette.brand600} strokeWidth={1.75} />
      <View>
        <Text variant="headline">{title}</Text>
        <Text variant="body" tone="ink-600">
          {hint}
        </Text>
      </View>
    </Pressable>
  );
}

export function TermsScreen({ itemId }: { itemId: string }) {
  const { t } = useUi();
  const today = useToday();
  const version = useDataVersion((s) => s.version);
  const backup = useBackup((s) => s.status?.available === true);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  const detail = useMemo(() => getItem(db, itemId, today), [itemId, today, version]);
  const cover = detail && termsCoverage(detail);
  const [text, setText] = useState(cover?.terms_text ?? '');
  const [busy, setBusy] = useState(false);

  async function add(kind: 'scan' | 'pdf') {
    if (!detail) return;
    const { vault_id } = detail.item;
    setBusy(true);
    try {
      const file = kind === 'pdf' ? await pickBillFile() : null;
      const draft =
        kind === 'scan'
          ? await captureScan(db, vault_id)
          : file && (await captureFile(db, vault_id, file, 'upload'));
      if (!draft) return; // cancelled
      if (draft.duplicate) toast({ message: t('capture.alreadyKept') });
      else {
        attachToItem(db, draft, vault_id, itemId, newId, 'warranty_card');
        void syncNow();
        toast({ message: t('ask.terms.added') });
        goBack();
      }
    } catch (e) {
      toast({
        message: t(e instanceof FileTooLargeError ? 'capture.tooLarge' : 'ask.terms.failed'),
        problem: true,
      });
    } finally {
      setBusy(false);
    }
  }
  function save() {
    if (!cover) return;
    setTerms(db, cover.id, text);
    void syncNow();
    toast({ message: t('ask.terms.saved') });
    goBack();
  }

  return (
    <SafeAreaView className="flex-1">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView contentContainerClassName="gap-4 px-4 pb-6" keyboardShouldPersistTaps="handled">
          <View className="flex-row items-center gap-4 pt-4">
            <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
            <View className="flex-1">
              <Text accessibilityRole="header" variant="title">
                {t('ask.terms.title')}
              </Text>
              <Text variant="body" tone="ink-600" numberOfLines={2}>
                {detail?.item.name ?? t('itemDetail.notFound')}
              </Text>
            </View>
          </View>
          <Text variant="body" tone="ink-600">
            {t('ask.terms.intro')}
          </Text>
          {detail ? (
            <>
              <View className="flex-row gap-3">
                <Tile
                  icon={Camera}
                  title={t('ask.terms.scan')}
                  hint={t('ask.terms.scanHint')}
                  disabled={busy}
                  onPress={() => void add('scan')}
                />
                <Tile
                  icon={FileText}
                  title={t('ask.terms.pdf')}
                  hint={t('ask.terms.pdfHint')}
                  disabled={busy}
                  onPress={() => void add('pdf')}
                />
              </View>
              {backup ? null : (
                <Text variant="caption" tone="ink-600">
                  {t('ask.terms.noBackup')}
                </Text>
              )}
              <Card className="gap-2">
                {cover ? (
                  <>
                    <TextField
                      label={t('ask.terms.paste')}
                      value={text}
                      onChangeText={setText}
                      multiline
                      maxLength={MAX}
                      textAlignVertical="top"
                      numberOfLines={10}
                    />
                    <Text variant="caption" tone="ink-600" tabular className="text-right">
                      {t('ask.terms.count', { count: text.length, max: MAX })}
                    </Text>
                  </>
                ) : (
                  <>
                    <Text variant="body">{t('ask.terms.needsCoverage')}</Text>
                    <Button
                      label={t('itemActions.addCoverage')}
                      variant="tonal"
                      onPress={() =>
                        router.push({ pathname: '/items/[id]/coverage', params: { id: itemId } })
                      }
                    />
                  </>
                )}
              </Card>
            </>
          ) : null}
        </ScrollView>
        <View className="flex-row gap-3 px-4 pb-2 pt-3">
          <View className="flex-1">
            <Button label={t('common.cancel')} variant="secondary" block onPress={() => goBack()} />
          </View>
          <View className="flex-1">
            <Button
              label={t('common.save')}
              block
              disabled={!cover || text.trim() === (cover.terms_text ?? '').trim()}
              onPress={save}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
