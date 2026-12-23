// Save to Sambhal (Designs/Share to Sambhal; FR-CAP-3): a bill shared from another app becomes a new
// item (via Check details), or joins an item or a renewal, there already or new (via Add renewal). The
// vault is chosen on those screens.
import { countPdfPages } from '@sambhal/shared';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useToday } from '@/data/changes';
import { db } from '@/db/client';
import { listRenewals } from '@/features/renewals/model';
import { useFamily } from '@/features/family/useFamily';
import { useItems } from '@/features/items/useItems';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Chip, ChipRow, IconButton, Text, toast, useUi } from '@/ui';
import { FileText, ShieldCheck, X } from '@/ui/icons';
import { currentVault } from './actions';
import { useIncomingFile } from './CaptureHost';
import { attachToItem, attachToRenewal, captureFile, useCapture, FileTooLargeError } from './draft';
import { fileInfo, ownCopy } from './native';

function Choices({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { id: string | null; name: string }[];
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  return (
    <View className="gap-2" accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text variant="label" tone="ink-600">
        {label}
      </Text>
      {options.map(({ id, name }) => {
        const on = value === id;
        return (
          <Pressable
            key={id ?? 'new'}
            accessibilityRole="radio"
            accessibilityLabel={name}
            accessibilityState={{ checked: on }}
            onPress={() => onChange(id)}
            className={`min-h-14 flex-row items-center gap-3 rounded-md border-2 bg-surface px-4 ${on ? 'border-brand-600' : 'border-transparent'}`}
          >
            <Text variant="body" className="flex-1">
              {name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ShareScreen() {
  const { t } = useUi();
  const { palette } = useTheme();
  const { file, clear } = useIncomingFile();
  const { items } = useItems();
  const [mode, setMode] = useState<'new' | 'existing' | 'renewal'>('new');
  const today = useToday();
  const [renewalId, setRenewalId] = useState<string | null>(null);
  const [itemId, setItemId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { canEdit } = useFamily();
  const active = items.filter((i) => !i.inactive && canEdit(i.vault_id));
  const renewals = useMemo(
    () =>
      listRenewals(db, today).filter((r) => !r.locked && !r.itemInactive && canEdit(r.vault_id)),
    [today, canEdit],
  );
  const picked = file && file !== 'unsupported' ? file : null;
  const pages = useMemo(() => {
    if (picked?.mime !== 'application/pdf') return 0;
    try {
      return countPdfPages(fileInfo(picked.uri).data);
    } catch {
      return 0; // saving says what is wrong with it
    }
  }, [picked]);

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
    const renewal = mode === 'renewal' ? renewals.find((r) => r.id === renewalId) : undefined;
    const vault = target?.vault_id ?? renewal?.vault_id ?? currentVault();
    if (!vault) return setError(t('capture.notReady'));
    setBusy(true);
    try {
      // `done` deletes the shared file, and Check details still has to read it with AI and save it
      const draft = await captureFile(db, vault, ownCopy(file), 'share');
      if (target && !draft.duplicate) {
        attachToItem(db, draft, vault, target.id);
        done();
        toast({ message: t('toast.added', { name: target.name }) });
        router.replace({ pathname: '/items/[id]', params: { id: target.id } });
        return;
      }
      if (mode === 'renewal') {
        if (draft.duplicate) {
          setBusy(false);
          return setError(t('capture.alreadyKept'));
        }
        if (renewal) {
          attachToRenewal(db, draft, vault, renewal.id);
          done();
          toast({ message: t('toast.added', { name: renewal.title }) });
          router.replace({ pathname: '/renewals/[id]', params: { id: renewal.id } });
          return;
        }
      }
      useCapture.getState().set(draft);
      done();
      if (mode === 'renewal') router.replace({ pathname: '/renewals/new', params: { bill: '1' } });
      else router.replace('/capture/review');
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
              <View className="min-w-0 flex-1 gap-1">
                <Text
                  variant="headline"
                  numberOfLines={2}
                  ellipsizeMode="middle"
                  // A file's name is one long word
                  style={Platform.OS === 'web' ? ({ overflowWrap: 'anywhere' } as object) : null}
                >
                  {file.name}
                </Text>
                {pages ? (
                  <Text variant="body" tone="ink-600">
                    {`PDF · ${t('review.pages', { count: pages })}`}
                  </Text>
                ) : null}
              </View>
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
              <Chip
                role="radio"
                label={t('share.renewal')}
                selected={mode === 'renewal'}
                onPress={() => setMode('renewal')}
              />
            </ChipRow>

            {mode === 'existing' ? (
              <Choices
                label={t('share.pickItem')}
                options={active.map((i) => ({ id: i.id, name: i.name }))}
                value={itemId}
                onChange={setItemId}
              />
            ) : mode === 'renewal' ? (
              <Choices
                label={t('share.pickRenewal')}
                options={[
                  { id: null, name: t('share.newRenewal') },
                  ...renewals.map((r) => ({
                    id: r.id,
                    name: [r.title, r.itemName].filter(Boolean).join(' · '),
                  })),
                ]}
                value={renewalId}
                onChange={setRenewalId}
              />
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
              label={
                mode === 'existing'
                  ? t('share.add')
                  : mode === 'renewal' && renewalId
                    ? t('share.addRenewal')
                    : t('share.save')
              }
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
