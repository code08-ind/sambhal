// Add coverage / Edit coverage (Designs/Add coverage, Add coverage - Return window; FR-ITEM-2, 3).
// Warranty, extended warranty, part warranty (with the part's name) or return window. Length is a
// preset (years, or days for a return window) or a custom last day, and its reminders (FR-REM-2).
import { doneTap } from '@/lib/haptics';
import { goBack } from '@/lib/nav';
import {
  coverageEnd,
  coverageGroup,
  coverageStatus,
  daysBetween,
  formatDate,
  localToday,
  windowEnd,
} from '@sambhal/shared';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useToday } from '@/data/changes';
import { db } from '@/db/client';
import {
  Button,
  Card,
  Chip,
  ChipRow,
  DateField,
  IconButton,
  StatusChip,
  Text,
  TextField,
  useUi,
} from '@/ui';
import { ArrowLeft } from '@/ui/icons';
import { ReminderChips } from '@/reminders/ReminderChips';
import { ReminderTimingSheet } from '@/reminders/ReminderTimingSheet';
import { useReminderSettings } from '@/reminders/settings';
import { type CoverageKind, deleteCoverage, getItem, saveCoverage, updateItem } from './model';

type FormKind = Extract<
  CoverageKind,
  'warranty' | 'extended_warranty' | 'part_warranty' | 'return_window'
>;
const kinds: FormKind[] = ['warranty', 'extended_warranty', 'part_warranty', 'return_window'];
const yearPresets = [1, 2, 5, 10] as const;
const dayPresets = [7, 10, 30] as const;
type Length = number | 'custom';
type From = 'purchase' | 'delivery' | 'other';

/** The preset that gives exactly this start and end, else 'custom' */
function presetFor(kind: FormKind, start: string, end: string): Length {
  if (kind === 'return_window') {
    return dayPresets.find((d) => windowEnd(start, d) === end) ?? 'custom';
  }
  return yearPresets.find((y) => coverageEnd(start, y * 12) === end) ?? 'custom';
}

export function CoverageFormScreen({
  itemId,
  coverageId,
  kind: startKind,
}: {
  itemId: string;
  coverageId?: string;
  /** Kind to start on when adding (the Saved toast opens Return window) */
  kind?: string;
}) {
  const { t, language } = useUi();
  const today = useToday();
  const [detail] = useState(() => getItem(db, itemId, localToday()));
  const existing = detail?.coverages.find((c) => c.id === coverageId);
  const item = detail?.item;

  const asKind = (k: string | undefined): FormKind | null =>
    k && (kinds as string[]).includes(k) ? (k as FormKind) : null;
  const initialKind: FormKind = asKind(existing?.kind) ?? asKind(startKind) ?? 'warranty';
  const initialFrom: From = existing
    ? existing.starts_on === item?.purchase_date
      ? 'purchase'
      : existing.starts_on === item?.delivery_date
        ? 'delivery'
        : 'other'
    : item?.purchase_date
      ? 'purchase'
      : 'other';

  const [kind, setKind] = useState<FormKind>(initialKind);
  const [part, setPart] = useState(existing?.part_name ?? '');
  const [provider, setProvider] = useState(existing?.provider ?? '');
  const [from, setFrom] = useState<From>(initialFrom);
  const [delivery, setDelivery] = useState<string | null>(item?.delivery_date ?? null);
  const [other, setOther] = useState<string | null>(
    initialFrom === 'other' ? (existing?.starts_on ?? null) : null,
  );
  const [length, setLength] = useState<Length>(
    existing
      ? presetFor(initialKind, existing.starts_on, existing.ends_on)
      : initialKind === 'return_window'
        ? 7
        : 1, // years
  );
  const [customEnd, setCustomEnd] = useState<string | null>(existing?.ends_on ?? null);
  const [errors, setErrors] = useState<{ part?: string; start?: string }>({});
  const [offsets, setOffsets] = useState<number[] | null>(existing?.reminder_offsets ?? null);
  const [timing, setTiming] = useState(false);
  const settings = useReminderSettings();

  if (!detail || !item) {
    return (
      <SafeAreaView className="flex-1 px-4">
        <View className="pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
        </View>
        <Text variant="bodyL" className="mt-8">
          {t('itemDetail.notFound')}
        </Text>
      </SafeAreaView>
    );
  }

  const isReturn = kind === 'return_window';
  const start = from === 'purchase' ? item.purchase_date : from === 'delivery' ? delivery : other;
  const end = !start
    ? null
    : length === 'custom'
      ? customEnd && customEnd >= start
        ? customEnd
        : null
      : isReturn
        ? windowEnd(start, length)
        : coverageEnd(start, length * 12);
  const daysLeft = end ? daysBetween(today, end) : null;

  const changeKind = (k: FormKind) => {
    setKind(k);
    if ((k === 'return_window') !== isReturn) setLength(k === 'return_window' ? 7 : 1);
  };

  function save() {
    const next: typeof errors = {};
    if (kind === 'part_warranty' && !part.trim()) next.part = t('coverageForm.partError');
    if (!start) next.start = t('coverageForm.startError');
    else if (!end)
      next.start = t(customEnd ? 'coverageForm.endBeforeStart' : 'coverageForm.endError');
    setErrors(next);
    if (Object.keys(next).length || !start || !end || !item) return;
    if (from === 'delivery' && delivery !== item.delivery_date) {
      updateItem(db, item.id, { ...item, delivery_date: delivery }); // remember the delivery date on the item
    }
    doneTap();
    saveCoverage(
      db,
      item,
      {
        kind,
        part_name: part,
        provider,
        starts_on: start,
        ends_on: end,
        reminder_offsets: offsets,
      },
      existing?.id,
    );
    goBack();
  }

  const summary =
    end && daysLeft !== null
      ? daysLeft < 0
        ? t('coverageForm.alreadyEnded', { date: formatDate(end, language) })
        : daysLeft === 0
          ? t(isReturn ? 'coverageForm.returnClosesToday' : 'coverageForm.coveredUntilToday', {
              date: formatDate(end, language),
            })
          : isReturn
            ? t('coverageForm.returnCloses', { date: formatDate(end, language), count: daysLeft })
            : t('coverageForm.coveredUntil', { date: formatDate(end, language), count: daysLeft })
      : null;

  const radio = (value: From, label: string) => {
    const on = from === value;
    return (
      <Pressable
        key={value}
        accessibilityRole="radio"
        accessibilityLabel={label}
        accessibilityState={{ checked: on }}
        onPress={() => setFrom(value)}
        className="min-h-14 flex-row items-center gap-3 rounded-md bg-surface-2 px-4"
      >
        <View
          className={`h-6 w-6 items-center justify-center rounded-pill border-2 ${on ? 'border-brand-600' : 'border-line-strong'}`}
        >
          {on ? <View className="h-3 w-3 rounded-pill bg-brand-600" /> : null}
        </View>
        <Text variant="body" tone={on ? 'ink-900' : 'ink-600'} className="flex-1">
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <SafeAreaView className="flex-1">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerClassName="gap-4 px-4 pb-6" keyboardShouldPersistTaps="handled">
          <View className="flex-row items-center gap-4 pt-4">
            <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
            <Text accessibilityRole="header" variant="headline" className="flex-1">
              {existing ? t('coverageForm.editTitle') : t('coverageForm.addTitle')}
            </Text>
          </View>

          <Card className="p-2">
            <View accessibilityRole="radiogroup" className="flex-row flex-wrap">
              {kinds.map((k) => (
                <Pressable
                  key={k}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: kind === k }}
                  onPress={() => changeKind(k)}
                  className={`min-h-12 w-1/2 items-center justify-center rounded-pill px-2 ${kind === k ? 'bg-primary' : ''}`}
                >
                  <Text
                    variant="label"
                    weight="600"
                    tone={kind === k ? 'on-primary' : 'ink-600'}
                    className="text-center"
                  >
                    {t(`coverageKind.${k}`)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Card>

          <Card className="gap-4">
            {kind === 'part_warranty' ? (
              <TextField
                label={t('coverageForm.partName')}
                value={part}
                onChangeText={setPart}
                placeholder={t('coverageForm.partPlaceholder')}
                error={errors.part}
              />
            ) : null}
            {kind === 'extended_warranty' ? (
              <TextField
                label={t('coverageForm.provider')}
                value={provider}
                onChangeText={setProvider}
              />
            ) : null}

            <View className="gap-2">
              <Text variant="label">
                {isReturn ? t('coverageForm.returnWithin') : t('coverageForm.length')}
              </Text>
              <ChipRow>
                {(isReturn ? dayPresets : yearPresets).map((n) => (
                  <Chip
                    key={n}
                    role="radio"
                    label={
                      isReturn
                        ? t('coverageForm.days', { count: n })
                        : t('coverageForm.yr', { count: n })
                    }
                    selected={length === n}
                    onPress={() => setLength(n)}
                  />
                ))}
                <Chip
                  role="radio"
                  label={t('itemForm.custom')}
                  selected={length === 'custom'}
                  onPress={() => setLength('custom')}
                />
              </ChipRow>
            </View>

            <View accessibilityRole="radiogroup" className="gap-2">
              <Text variant="label">{t('coverageForm.startsFrom')}</Text>
              {item.purchase_date
                ? radio(
                    'purchase',
                    t('coverageForm.fromPurchase', {
                      date: formatDate(item.purchase_date, language),
                    }),
                  )
                : null}
              {radio('delivery', t('coverageForm.fromDelivery'))}
              {from === 'delivery' ? (
                <DateField
                  label={t('coverageForm.fromDelivery')}
                  value={delivery}
                  onChange={setDelivery}
                  max={today}
                  placeholder={t('itemForm.pickDate')}
                />
              ) : null}
              {radio('other', t('coverageForm.fromOther'))}
              {from === 'other' ? (
                <DateField
                  label={t('coverageForm.fromOther')}
                  value={other}
                  onChange={setOther}
                  placeholder={t('itemForm.pickDate')}
                />
              ) : null}
            </View>

            {length === 'custom' ? (
              <DateField
                label={isReturn ? t('coverageForm.returnEndsOn') : t('coverageForm.endsOn')}
                value={customEnd}
                onChange={setCustomEnd}
                placeholder={t('itemForm.pickDate')}
              />
            ) : null}
            {errors.start ? (
              <Text variant="caption" tone="expired-700" accessibilityRole="alert">
                {errors.start}
              </Text>
            ) : null}
          </Card>

          {summary && end ? (
            <Card className="gap-3" accessibilityLiveRegion="polite">
              <StatusChip
                status={coverageStatus(end, today)}
                label={t(`status.${coverageStatus(end, today)}`)}
              />
              <Text variant="bodyL" weight="600" tabular>
                {summary}
              </Text>
            </Card>
          ) : null}

          <ReminderChips
            title={t('itemDetail.reminders')}
            offsets={offsets ?? settings.offsets[coverageGroup(kind)]}
            onEdit={() => setTiming(true)}
          />

          {existing ? (
            <Button
              label={t('coverageForm.delete')}
              variant="destructive"
              block
              onPress={() => {
                deleteCoverage(db, existing.id);
                goBack();
              }}
            />
          ) : null}
        </ScrollView>

        <View className="flex-row gap-3 border-t border-line px-4 pb-2 pt-3">
          <View className="flex-1">
            <Button label={t('common.cancel')} variant="secondary" block onPress={() => goBack()} />
          </View>
          <View className="flex-1">
            <Button label={t('coverageForm.save')} block onPress={save} />
          </View>
        </View>
      </KeyboardAvoidingView>
      <ReminderTimingSheet
        visible={timing}
        onClose={() => setTiming(false)}
        group={coverageGroup(kind)}
        value={offsets ?? settings.offsets[coverageGroup(kind)]}
        subtitle={
          end
            ? t(isReturn ? 'reminders.subtitleReturn' : 'reminders.subtitleWarranty', {
                name: item.name,
                date: formatDate(end, language),
              })
            : item.name
        }
        onSave={(o, forAll) => setOffsets(forAll ? null : o)}
      />
    </SafeAreaView>
  );
}
