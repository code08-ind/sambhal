// Add renewal / Edit renewal (Designs/Add renewal; FR-REN-1, 2, 4; FR-REM-2): what it is, name,
// the item it's for, provider, policy or reference number, amount, next due date, how it repeats,
// and its reminders. Documents are attached on the renewal once it's saved.
import { FREE } from '@sambhal/shared';
import { PaidOnly } from '@/features/plans/PaidOnly';
import { useLeft } from '@/features/plans/tries';
import { doneTap } from '@/lib/haptics';
import { bringHere } from '@/features/backup/engine';
import { ConfirmDialog } from '@/features/family/ConfirmDialog';
import { allHere, leavesPrivate, paperIds } from '@/features/private/model';
import { goBack } from '@/lib/nav';
import {
  defaultRepeat,
  formatDate,
  formatMoney,
  addDays,
  isJunk,
  isRealName,
  parseRupees,
  type Repeat,
  type RenewalKind,
  type RepeatUnit,
  renewalGroup,
} from '@sambhal/shared';
import { router } from 'expo-router';
import { createElement, useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useToday } from '@/data/changes';
import { db } from '@/db/client';
import { DocumentsSection } from '@/features/capture/DocumentsSection';
import { currentVault } from '@/features/capture/actions';
import { findDocumentBySha } from '@/features/capture/documents';
import { attachToRenewal, useCapture } from '@/features/capture/draft';
import { useFamily } from '@/features/family/useFamily';
import { listItems } from '@/features/items/model';
import { ReminderChips } from '@/reminders/ReminderChips';
import { ReminderTimingSheet } from '@/reminders/ReminderTimingSheet';
import { useReminderSettings } from '@/reminders/settings';
import { useTheme } from '@/theme/ThemeProvider';
import {
  BottomSheet,
  Button,
  Card,
  Chip,
  ChipRow,
  DateField,
  IconButton,
  SegmentedControl,
  Stepper,
  Text,
  TextField,
  toast,
  useUi,
} from '@/ui';
import { ArrowLeft, Check, ChevronRight, LockOpen } from '@/ui/icons';
import { kindIcon } from './look';
import { createRenewal, getRenewal, renewalKinds, updateRenewal } from './model';

const asKind = (k?: string): RenewalKind | null =>
  k && (renewalKinds as readonly string[]).includes(k) ? (k as RenewalKind) : null;
const isInsurance = (k: RenewalKind) => k === 'vehicle_insurance' || k === 'health_insurance';

/** The free plan's renewals are all in use: said before anything is typed */
function RenewalsFull() {
  const { t } = useUi();
  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-6">
        <View className="flex-row items-center gap-4 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="headline" className="flex-1 text-center">
            {t('renewalForm.titleNew')}
          </Text>
          <View className="w-12" />
        </View>
        <PaidOnly
          title={t('tries.renewalsOver', { count: FREE.renewals })}
          body={t('tries.renewalsBody')}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

export function RenewalFormScreen({
  id,
  kind: startKind,
  itemId: startItem,
  withPaper = false,
}: {
  id?: string;
  /** Kind to start on (suggestions on the empty list) */
  kind?: string;
  /** Item to link (Add a renewal from Item Detail) */
  itemId?: string;
  /** With the paper shared into the app (Save to Sambhal), waiting in useCapture */
  withPaper?: boolean;
}) {
  const [paper] = useState(() => (withPaper ? useCapture.getState().draft : null));
  // It is this form's now: leaving without saving leaves nothing behind
  useEffect(() => {
    if (withPaper) useCapture.getState().set(null);
  }, [withPaper]);
  const { t, language } = useUi();
  const { palette, name: theme } = useTheme();
  const today = useToday();
  const settings = useReminderSettings();
  const [existing] = useState(() => (id ? getRenewal(db, id, today) : null));
  const { writable, canEdit } = useFamily();
  const full = useLeft('renewals') === 0;
  // Somebody else's family vault: what is added there is on its owner's plan
  const theirs = writable && writable.me.role !== 'owner' ? writable.id : null;
  const [toFamily, setToFamily] = useState(false);
  // A renewal is in the same vault as its item: one that is saved can only be linked within its vault
  const items = useMemo(
    () =>
      listItems(db, today).filter(
        (i) => !i.inactive && (existing ? i.vault_id === existing.vault_id : canEdit(i.vault_id)),
      ),
    [today, existing, canEdit],
  );

  const firstKind = existing?.kind ?? asKind(startKind) ?? 'vehicle_insurance';
  const [kind, setKind] = useState<RenewalKind>(firstKind);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [itemId, setItemId] = useState<string | null>(existing?.item_id ?? startItem ?? null);
  const [provider, setProvider] = useState(existing?.provider ?? paper?.fields.store?.value ?? '');
  const [reference, setReference] = useState(existing?.reference_no ?? '');
  const startAmount = existing?.amount_paise ?? (paper?.fields.total ?? paper?.fields.price)?.value;
  const [amount, setAmount] = useState(
    startAmount != null ? formatMoney(startAmount).replace('₹', '') : '',
  );
  const [due, setDue] = useState<string | null>(existing?.due_on ?? null);
  const [repeat, setRepeat] = useState<Repeat | null>(
    existing ? existing.repeat : defaultRepeat[firstKind],
  );
  const [lastRepeat, setLastRepeat] = useState<Repeat>(
    existing?.repeat ?? defaultRepeat[firstKind] ?? { unit: 'year', every: 1 },
  );
  const [offsets, setOffsets] = useState<number[] | null>(existing?.reminder_offsets ?? null);
  const [timing, setTiming] = useState(false);
  const [picker, setPicker] = useState(false);
  const [unlinking, setUnlinking] = useState<'ask' | 'busy' | null>(null);
  const [errors, setErrors] = useState<{
    title?: string;
    provider?: string;
    amount?: string;
    due?: string;
  }>({});

  if (id && !existing) {
    return (
      <SafeAreaView className="flex-1 px-4">
        <View className="pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
        </View>
        <Text variant="bodyL" className="mt-8">
          {t('renewal.notFound')}
        </Text>
      </SafeAreaView>
    );
  }

  const group = renewalGroup(kind);
  const shownOffsets = offsets ?? settings.offsets[group];
  const item = items.find((i) => i.id === itemId) ?? null;
  const itemLine = item
    ? [item.name, item.serial_no ?? item.model].filter(Boolean).join(' · ')
    : null;

  const changeKind = (k: RenewalKind) => {
    setKind(k);
    if (!existing) {
      setRepeat(defaultRepeat[k]);
      if (defaultRepeat[k]) setLastRepeat(defaultRepeat[k]);
    }
  };

  /** Off an extra-private thing: its papers first come here, as the backup has only locked ones */
  async function unlink() {
    if (!existing) return;
    setUnlinking('busy');
    const here = await allHere(db, paperIds(db, existing.id), bringHere);
    setUnlinking(null);
    if (here) save(true);
    else toast({ message: t('private.turnOffMissing'), problem: true });
  }

  function save(sure = false) {
    const next: typeof errors = {};
    const name = title.trim() || t(`renewalTitle.${kind}`);
    const paise = amount.trim() ? parseRupees(amount) : null;
    if (amount.trim() && paise === null) next.amount = t('renewalForm.amountError');
    if (title.trim() && !isRealName(title) && title !== existing?.title)
      next.title = t('common.notReal');
    if (provider.trim() && isJunk(provider) && provider !== existing?.provider)
      next.provider = t('common.notReal');
    if (!due) next.due = t('renewalForm.dueError');
    setErrors(next);
    if (Object.keys(next).length || !due) {
      toast({ message: t('itemForm.checkMarked'), problem: true });
      return;
    }
    const fields = {
      kind,
      title: name,
      item_id: itemId,
      provider,
      reference_no: reference,
      amount_paise: paise,
      due_on: due,
      repeat,
      reminder_offsets: offsets,
    };
    if (existing) {
      if (!sure && leavesPrivate(db, existing.id, itemId)) return setUnlinking('ask');
      updateRenewal(db, existing.id, fields);
      doneTap();
      goBack();
      return;
    }
    const vault = item?.vault_id ?? (toFamily && writable ? writable.id : currentVault());
    if (!vault) {
      toast({ message: t('capture.notReady'), problem: true });
      return;
    }
    if (full && vault !== theirs) {
      toast({ message: t('tries.renewalsOver', { count: FREE.renewals }), problem: true });
      return;
    }
    const newId = createRenewal(db, vault, fields);
    const kept = paper && !!findDocumentBySha(db, vault, paper.sha);
    if (paper && !kept) attachToRenewal(db, paper, vault, newId);
    doneTap();
    toast({ message: kept ? t('capture.alreadyKept') : t('renewalForm.saved', { name }) });
    router.replace({ pathname: '/renewals/[id]', params: { id: newId } });
  }

  const unitLabel: Record<RepeatUnit, string> = {
    day: t('repeat.day'),
    month: t('repeat.month'),
    year: t('repeat.year'),
  };

  if (!existing && full && !theirs) return <RenewalsFull />;
  return (
    <SafeAreaView className="flex-1">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerClassName="gap-4 px-4 pb-6" keyboardShouldPersistTaps="handled">
          <View className="flex-row items-center gap-4 pt-4">
            <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
            <Text accessibilityRole="header" variant="headline" className="flex-1 text-center">
              {existing ? t('renewalForm.titleEdit') : t('renewalForm.titleNew')}
            </Text>
            <View className="w-12" />
          </View>

          <Text variant="headline">{t('renewalForm.whatIsIt')}</Text>
          <View
            accessibilityRole="radiogroup"
            className="flex-row flex-wrap justify-between gap-y-3"
          >
            {renewalKinds.map((k) => {
              const on = kind === k;
              return (
                <Pressable
                  key={k}
                  accessibilityRole="radio"
                  accessibilityLabel={t(`renewalKind.${k}`)}
                  accessibilityState={{ checked: on }}
                  onPress={() => changeKind(k)}
                  className={`min-h-12 w-[48.5%] flex-row items-center gap-1.5 rounded-pill px-2.5 ${on ? 'bg-primary' : 'bg-surface'} ${theme === 'highContrast' && !on ? 'border border-ink-900' : ''}`}
                >
                  {createElement(kindIcon[k], {
                    size: 16,
                    color: on ? palette.onPrimary : palette.ink900,
                    strokeWidth: 1.75,
                  })}
                  <Text
                    variant="label"
                    weight="600"
                    tone={on ? 'on-primary' : 'ink-900'}
                    className="flex-1"
                    numberOfLines={2}
                  >
                    {t(`renewalKind.${k}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Card className="gap-4">
            <TextField
              label={t('renewalForm.name')}
              value={title}
              onChangeText={setTitle}
              placeholder={t(`renewalTitle.${kind}`)}
              maxLength={120}
              error={errors.title}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t('renewalForm.for')}, ${itemLine ?? t('renewalForm.forNone')}`}
              onPress={() => setPicker(true)}
              className="min-h-14 flex-row items-center gap-3"
            >
              <View className="flex-1 gap-1">
                <Text variant="label">{t('renewalForm.for')}</Text>
                <Text variant="body" tone={itemLine ? 'ink-900' : 'ink-600'}>
                  {itemLine ?? t('renewalForm.forNone')}
                </Text>
              </View>
              <ChevronRight size={20} color={palette.ink600} />
            </Pressable>
            <TextField
              label={t('renewalForm.provider')}
              value={provider}
              onChangeText={setProvider}
              maxLength={80}
              error={errors.provider}
            />
            <TextField
              label={isInsurance(kind) ? t('renewalForm.policyNo') : t('renewalForm.referenceNo')}
              value={reference}
              onChangeText={setReference}
              autoCapitalize="characters"
            />
            <View className="flex-row gap-3">
              <View className="flex-1">
                <TextField
                  label={isInsurance(kind) ? t('renewal.premium') : t('renewalForm.amount')}
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="decimal-pad"
                  placeholder="₹"
                  error={errors.amount}
                />
              </View>
              <View className="flex-1">
                <DateField
                  label={t('renewalForm.dueDate')}
                  value={due}
                  onChange={setDue}
                  required
                  error={errors.due}
                  // A renewal from years ago is a slip: what is already late by a year is over
                  min={existing ? undefined : addDays(today, -365)}
                  placeholder={t('itemForm.pickDate')}
                />
              </View>
            </View>
          </Card>

          {!existing && !item && writable ? (
            <Card className="gap-3">
              <Text variant="label">{t('family.vault')}</Text>
              <SegmentedControl<'me' | 'family'>
                label={t('family.vault')}
                value={toFamily ? 'family' : 'me'}
                onChange={(v) => setToFamily(v === 'family')}
                options={[
                  { value: 'me', label: t('family.me') },
                  { value: 'family', label: writable.name },
                ]}
              />
            </Card>
          ) : null}

          <Card className="gap-4">
            <Text variant="headline" accessibilityRole="header">
              {t('renewalForm.repeats')}
            </Text>
            <SegmentedControl<'once' | 'every'>
              label={t('renewalForm.repeats')}
              layout="fill"
              value={repeat ? 'every' : 'once'}
              onChange={(v) => setRepeat(v === 'once' ? null : lastRepeat)}
              options={[
                { value: 'once', label: t('repeat.once') },
                { value: 'every', label: t('repeat.everyN') },
              ]}
            />
            {repeat ? (
              <View className="flex-row flex-wrap items-center gap-3">
                <Stepper
                  label={t('renewalForm.repeatEvery', { count: repeat.every })}
                  value={repeat.every}
                  onChange={(every) => {
                    setRepeat({ ...repeat, every });
                    setLastRepeat({ ...repeat, every });
                  }}
                  decreaseLabel={t('renewalForm.fewer')}
                  increaseLabel={t('renewalForm.more')}
                />
                <ChipRow>
                  {(['day', 'month', 'year'] as const).map((u) => (
                    <Chip
                      key={u}
                      role="radio"
                      label={unitLabel[u]}
                      selected={repeat.unit === u}
                      onPress={() => {
                        setRepeat({ ...repeat, unit: u });
                        setLastRepeat({ ...repeat, unit: u });
                      }}
                    />
                  ))}
                </ChipRow>
              </View>
            ) : null}
          </Card>

          <ReminderChips offsets={shownOffsets} onEdit={() => setTiming(true)} />

          {existing ? (
            <DocumentsSection owner={{ kind: 'renewal', id: existing.id, name: existing.title }} />
          ) : (
            <Card className="gap-1">
              <Text variant="label" tone="ink-600">
                {t('renewalForm.attach')}
              </Text>
              <Text variant="body" tone={paper ? 'ink-900' : 'ink-600'} numberOfLines={2}>
                {paper ? paper.name : t('renewalForm.attachAfter')}
              </Text>
            </Card>
          )}
        </ScrollView>

        <View className="flex-row gap-3 border-t border-line px-4 pb-2 pt-3">
          <View className="flex-1">
            <Button label={t('common.cancel')} variant="secondary" block onPress={() => goBack()} />
          </View>
          <View className="flex-1">
            <Button label={t('renewalForm.save')} block onPress={() => save()} />
          </View>
        </View>
      </KeyboardAvoidingView>

      <ReminderTimingSheet
        visible={timing}
        onClose={() => setTiming(false)}
        group={group}
        value={shownOffsets}
        subtitle={
          due
            ? t('reminders.subtitleDue', {
                name: title.trim() || t(`renewalTitle.${kind}`),
                date: formatDate(due, language),
              })
            : undefined
        }
        onSave={(o, forAll) => setOffsets(forAll ? null : o)}
      />

      <BottomSheet
        visible={picker}
        onClose={() => setPicker(false)}
        title={t('renewalForm.pickItem')}
      >
        <View className="gap-2">
          {[null, ...items].map((i) => {
            const on = (i?.id ?? null) === itemId;
            const label = i
              ? [i.name, i.serial_no ?? i.model].filter(Boolean).join(' · ')
              : t('renewalForm.noItem');
            return (
              <Pressable
                key={i?.id ?? 'none'}
                accessibilityRole="radio"
                accessibilityLabel={label}
                accessibilityState={{ checked: on }}
                onPress={() => {
                  setItemId(i?.id ?? null);
                  setPicker(false);
                }}
                className="min-h-14 flex-row items-center gap-3 rounded-md bg-surface-2 px-4"
              >
                <Text variant="body" className="flex-1" numberOfLines={1}>
                  {label}
                </Text>
                {on ? <Check size={20} color={palette.brand700} strokeWidth={2.5} /> : null}
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>
      {unlinking ? (
        <ConfirmDialog
          icon={LockOpen}
          title={t('private.unlinkTitle', { name: existing?.itemName ?? '' })}
          body={t('private.unlinkBody', { name: existing?.itemName ?? '' })}
          action={t('private.unlinkYes')}
          busy={unlinking === 'busy'}
          onConfirm={() => void unlink()}
          onClose={() => setUnlinking(null)}
        />
      ) : null}
    </SafeAreaView>
  );
}
